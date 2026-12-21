import type { CurrencyCode, Subscription, SubscriptionCategory } from "../domain";
import { formatMoneyMinor } from "../notifications/renewal-plan";

export type SpendInsightKind =
  | "category_over_budget"
  | "duplicate_category"
  | "annual_savings"
  | "unused_review"
  | "spend_twin";

export type SpendInsight = {
  kind: SpendInsightKind;
  severity: "info" | "warning" | "opportunity";
  title: string;
  body: string;
  subscriptionIds: string[];
  estimatedMonthlyImpactMinor?: number;
};

export type SpendSummary = {
  totalMonthlyMinor: number;
  byCategory: Array<{
    category: SubscriptionCategory;
    monthlyMinor: number;
    count: number;
  }>;
  insights: SpendInsight[];
  // Only meaningful when `fx` was passed to createSpendSummary — count of
  // active subscriptions excluded from totalMonthlyMinor/byCategory because no
  // usable exchange rate existed for their currency. Mirrors the existing
  // excluded-with-notice pattern in
  // apps/mobile/src/discovery/discovery-helpers.ts's summarizeFoundMoney —
  // never silently folded into the total.
  excludedCurrencyCount?: number;
};

// A fixed-base rate table (units of each currency per 1 USD — e.g. from
// open.er-api.com/v6/latest/USD). The same table converts between any pair of
// the app's supported currencies regardless of which one is "home."
export type ExchangeRates = Partial<Record<CurrencyCode, number>>;

export type FxContext = {
  homeCurrency: CurrencyCode;
  rates: ExchangeRates;
};

const profileBenchmarks: Partial<Record<SubscriptionCategory, number>> = {
  ai_tools: 3400,
  productivity: 6500,
  entertainment: 4500
};

/**
 * Converts amountMinor from one supported currency to another using a
 * fixed-base rate table. Returns null (never a fabricated number) when no
 * rate exists for either currency — callers must treat null as "exclude,"
 * not zero.
 */
export function convertMinor(amountMinor: number, from: CurrencyCode, to: CurrencyCode, rates: ExchangeRates): number | null {
  if (from === to) {
    return amountMinor;
  }
  const fromRate = rates[from];
  const toRate = rates[to];
  if (!fromRate || !toRate) {
    return null;
  }
  return Math.round((amountMinor / fromRate) * toRate);
}

/**
 * Whether a subscription is still billing, so counts toward spend totals:
 * active, or a trial that converts. Cancelled, paused, a reported cancel
 * awaiting verification ("pending"), unknown and attention do not. One rule for
 * every total (F157: the dashboard headline once added cancelled and paused
 * plans, so it disagreed with the lines and the Insights total beneath it).
 */
export function countsTowardSpend(subscription: Subscription): boolean {
  return subscription.status === "active" || subscription.status === "trial";
}

export function createSpendSummary(subscriptions: Subscription[], now = new Date(), fx?: FxContext): SpendSummary {
  const active = subscriptions.filter(countsTowardSpend);
  const categoryMap = new Map<SubscriptionCategory, { monthlyMinor: number; count: number; ids: string[] }>();
  let totalMonthlyMinor = 0;
  let excludedCurrencyCount = 0;
  // Without fx the totals are raw native amounts. Track the one currency they
  // share (null once two differ; a zero contribution adds no units).
  let nativeCurrency: CurrencyCode | null | undefined;

  for (const subscription of active) {
    const monthly = fx ? monthlyAmountIn(subscription, fx.homeCurrency, fx.rates) : monthlyAmount(subscription);
    if (monthly === null) {
      excludedCurrencyCount += 1;
      continue;
    }
    if (monthly !== 0) {
      const currency = subscription.price.currency;
      nativeCurrency = nativeCurrency === undefined || nativeCurrency === currency ? currency : null;
    }
    totalMonthlyMinor += monthly;
    const current = categoryMap.get(subscription.category) ?? { monthlyMinor: 0, count: 0, ids: [] };
    current.monthlyMinor += monthly;
    current.count += 1;
    current.ids.push(subscription.id);
    categoryMap.set(subscription.category, current);
  }

  const byCategory = [...categoryMap.entries()]
    .map(([category, value]) => ({ category, monthlyMinor: value.monthlyMinor, count: value.count }))
    .sort((a, b) => b.monthlyMinor - a.monthlyMinor);

  // The currency totalMonthlyMinor / byCategory are denominated in: the home
  // currency when fx converted them, otherwise the single native currency. A
  // no-fx portfolio in several currencies has none (its raw sum mixes units),
  // so no insight may print that sum or compare it against a benchmark.
  const totalsCurrency = fx ? fx.homeCurrency : nativeCurrency ?? undefined;
  const rates = fx?.rates ?? {};

  const summary: SpendSummary = {
    totalMonthlyMinor,
    byCategory,
    insights: [
      ...categoryBudgetInsights(categoryMap, totalsCurrency, rates),
      ...duplicateCategoryInsights(categoryMap),
      ...annualSavingsInsights(active, totalsCurrency, rates),
      ...unusedReviewInsights(active, now),
      spendTwinInsight(totalMonthlyMinor, totalsCurrency, rates)
    ].filter((insight): insight is SpendInsight => Boolean(insight))
  };

  if (fx) {
    summary.excludedCurrencyCount = excludedCurrencyCount;
  }

  return summary;
}

export function monthlyAmount(subscription: Subscription): number {
  if (subscription.billingCycle === "annual") {
    return Math.round(subscription.price.amountMinor / 12);
  }
  if (subscription.billingCycle === "weekly") {
    // 52 weeks / 12 months — 4.33 undercounts annualised weekly spend.
    return Math.round((subscription.price.amountMinor * 52) / 12);
  }
  if (subscription.billingCycle === "quarterly") {
    return Math.round(subscription.price.amountMinor / 3);
  }
  if (subscription.billingCycle === "monthly") {
    return subscription.price.amountMinor;
  }
  // trial / lifetime / unknown cycles have no predictable recurring monthly
  // charge, so they do not contribute to recurring monthly spend.
  return 0;
}

/**
 * Same recurring-cycle normalization as monthlyAmount, converted into
 * homeCurrency. Returns null when no usable rate exists for this
 * subscription's currency — the caller must exclude it from any sum, never
 * treat null as 0 (that would silently understate spend).
 */
export function monthlyAmountIn(subscription: Subscription, homeCurrency: CurrencyCode, rates: ExchangeRates): number | null {
  return convertMinor(monthlyAmount(subscription), subscription.price.currency, homeCurrency, rates);
}

function categoryBudgetInsights(
  categoryMap: Map<SubscriptionCategory, { monthlyMinor: number; count: number; ids: string[] }>,
  currency: CurrencyCode | undefined,
  rates: ExchangeRates
): SpendInsight[] {
  if (!currency) {
    return [];
  }
  return [...categoryMap.entries()].flatMap(([category, value]) => {
    // Benchmarks are USD. Compare in the totals' currency, and skip when no
    // rate converts them: the old code read 3400 US cents as 3400 paise and
    // told an INR user "the profile benchmark is ₹34.00".
    const benchmarkUsd = profileBenchmarks[category];
    const benchmark = benchmarkUsd === undefined ? null : convertMinor(benchmarkUsd, "USD", currency, rates);
    if (benchmark === null || value.monthlyMinor <= benchmark) {
      return [];
    }

    // C03: the gap above a fixed reference is not a saving, so it carries no
    // estimatedMonthlyImpactMinor (the coach screen showed it as "Potential
    // impact"). It is a reason to review the category, said as one.
    return [{
      kind: "category_over_budget",
      severity: "warning",
      title: `Review this cost: ${labelCategory(category)}`,
      body: `You spend ${formatMoneyMinor(value.monthlyMinor, currency)} per month here. Zeno's fixed reference for this category is ${formatMoneyMinor(benchmark, currency)}. It is a reference, not a budget, and the difference is not a saving.`,
      subscriptionIds: value.ids
    }];
  });
}

function duplicateCategoryInsights(categoryMap: Map<SubscriptionCategory, { monthlyMinor: number; count: number; ids: string[] }>): SpendInsight[] {
  return [...categoryMap.entries()].flatMap(([category, value]) => {
    if (value.count < 3 || !["ai_tools", "productivity", "entertainment"].includes(category)) {
      return [];
    }

    return [{
      kind: "duplicate_category",
      severity: "opportunity",
      title: `Review overlap in ${labelCategory(category)}`,
      body: `${value.count} active subscriptions sit in this category. Consolidating one could lower monthly spend.`,
      subscriptionIds: value.ids
    }];
  });
}

function annualSavingsInsights(subscriptions: Subscription[], currency: CurrencyCode | undefined, rates: ExchangeRates): SpendInsight[] {
  return subscriptions.flatMap((subscription) => {
    if (subscription.billingCycle !== "monthly" || subscription.price.amountMinor < 1000) {
      return [];
    }

    const estimate = Math.round(subscription.price.amountMinor * 12 * 0.18 / 12);
    // C03: the figure is shown in the totals' currency, so it must BE in it.
    // It was the plan's own amount (cents of a USD plan) shown under an INR
    // label. No rate to convert it: the sentence stays, the figure does not.
    const impact = currency ? convertMinor(estimate, subscription.price.currency, currency, rates) : null;
    const insight: SpendInsight = {
      kind: "annual_savings",
      severity: "opportunity",
      title: `Check annual pricing for ${subscription.name}`,
      body: `If annual billing saves 18%, this could reduce spend by about ${formatMoneyMinor(estimate, subscription.price.currency)} per month.`,
      subscriptionIds: [subscription.id],
      ...(impact !== null ? { estimatedMonthlyImpactMinor: impact } : {})
    };

    return [insight];
  }).slice(0, 4);
}

function unusedReviewInsights(subscriptions: Subscription[], now: Date): SpendInsight[] {
  return subscriptions.flatMap((subscription) => {
    if (!subscription.lastChargedDate || subscription.valueRating === "high") {
      return [];
    }
    const daysSinceCharge = Math.floor((now.getTime() - Date.parse(subscription.lastChargedDate)) / 86_400_000);
    // NaN (unparseable date) fails `< 30`, which used to emit "the last charge
    // is NaN days old".
    if (Number.isNaN(daysSinceCharge) || daysSinceCharge < 30) {
      return [];
    }
    return [{
      kind: "unused_review",
      severity: "info",
      title: `Would you renew ${subscription.name} today?`,
      // C03: a payment date says nothing about use. An annual plan paid ten
      // months ago can be opened every day. Ask; never infer.
      body: "Zeno can't tell how often you use it. If you wouldn't buy it again today, review it before it renews.",
      subscriptionIds: [subscription.id]
    }];
  });
}

function spendTwinInsight(totalMonthlyMinor: number, currency: CurrencyCode | undefined, rates: ExchangeRates): SpendInsight | null {
  if (totalMonthlyMinor <= 0 || !currency) {
    return null;
  }
  // 1000 minor units == one $10 burrito — a USD-denominated comparison unit.
  // Convert it into the totals' currency (via the same rates table) rather
  // than comparing raw minor units of two different currencies. No rate, no
  // count: the old `?? 1000` fallback priced the burrito at ₹10.
  const burritoCostMinor = convertMinor(1000, "USD", currency, rates);
  if (burritoCostMinor === null) {
    return null;
  }
  const burritos = Math.max(1, Math.round(totalMonthlyMinor / burritoCostMinor));
  return {
    kind: "spend_twin",
    severity: "info",
    title: "Spend Twin",
    body: `Your subscriptions equal about ${burritos} burritos, a weekend flight fund, or a month of gym membership.`,
    subscriptionIds: []
  };
}

function labelCategory(category: SubscriptionCategory): string {
  return category.replace("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

import { createSpendSummary, monthlyAmount, monthlyAmountIn, type CurrencyCode, type ExchangeRates, type Subscription } from "@zeno/shared";
import type { CoachRequestInput } from "../api/client";

// What the AI coach may be sent, built ONCE (C02, 2026-12-20). Every figure in
// the request comes from this one eligible set: the rows, the total, the count
// on screen and the insight lines. Before this, each subscription's monthly
// amount went out in its OWN currency under a request labelled in the home
// currency, so ₹499 and $20 a month were sent as "₹519", and trials and
// unknown schedules went out as zero-cost rows. A subscription that cannot be
// converted is left out and counted, never sent as an unconverted number.

/** Why a subscription is not in the AI request. */
export type CoachExclusion =
  /** Found in Gmail: Google's Limited Use policy keeps it away from third-party AI. */
  | "email"
  /** Cancelled, paused, pending cancellation or flagged: not a current charge. */
  | "inactive"
  /** A trial or an unknown schedule: no recurring monthly amount to state. */
  | "no_schedule"
  /** In another currency with no exchange rate to convert it. */
  | "no_rate";

export type CoachEligibility = {
  /** The subscriptions the request is built from. */
  eligible: Subscription[];
  /** How many were left out, and why. Each subscription is counted once, by the first reason. */
  excluded: Record<CoachExclusion, number>;
  /** The request to send, or null when nothing qualifies (then nothing is sent). */
  request: CoachRequestInput | null;
};

export function buildCoachRequest(
  subscriptions: readonly Subscription[],
  homeCurrency: CurrencyCode,
  rates: ExchangeRates | undefined,
  budgetCapMinor: number | null | undefined,
  now: Date = new Date()
): CoachEligibility {
  const excluded: Record<CoachExclusion, number> = { email: 0, inactive: 0, no_schedule: 0, no_rate: 0 };
  const eligible: Subscription[] = [];
  const rows: CoachRequestInput["subscriptions"] = [];

  for (const subscription of subscriptions) {
    if (subscription.source === "email") { excluded.email += 1; continue; }
    if (subscription.status !== "active") { excluded.inactive += 1; continue; }
    const nativeMonthly = monthlyAmount(subscription);
    if (nativeMonthly <= 0) { excluded.no_schedule += 1; continue; }
    const monthlyMinor = subscription.price.currency === homeCurrency
      ? nativeMonthly
      : rates ? monthlyAmountIn(subscription, homeCurrency, rates) : null;
    if (monthlyMinor === null) { excluded.no_rate += 1; continue; }
    eligible.push(subscription);
    // Only these four fields: never notes, project or client details, ids,
    // dates or where it was found.
    rows.push({ name: subscription.name, category: subscription.category, monthlyMinor, billingCycle: subscription.billingCycle });
  }

  if (eligible.length === 0) return { eligible, excluded, request: null };

  // The insight lines name subscriptions and state amounts, so they are built
  // from the same eligible set: an excluded name cannot reach the AI that way.
  const summary = createSpendSummary(eligible, now, { homeCurrency, rates: rates ?? {} });
  return {
    eligible,
    excluded,
    request: {
      totalMonthlyMinor: rows.reduce((sum, row) => sum + row.monthlyMinor, 0),
      currency: homeCurrency,
      subscriptions: rows,
      insights: summary.insights.map((insight) => ({ title: insight.title, body: insight.body })),
      ...(budgetCapMinor != null ? { budgetCapMinor } : {})
    }
  };
}

/** The sentence under the coach's heading: what was included, and what was not and why. */
export function describeCoverage(eligibility: CoachEligibility, activeCount: number): string {
  const { excluded, eligible } = eligibility;
  const reasons = [
    excluded.email > 0 ? `${excluded.email} from email imports` : null,
    excluded.no_rate > 0 ? `${excluded.no_rate} in another currency without an exchange rate` : null,
    excluded.no_schedule > 0 ? `${excluded.no_schedule} trial${excluded.no_schedule > 1 ? "s" : ""} or unknown schedule${excluded.no_schedule > 1 ? "s" : ""}` : null
  ].filter((reason): reason is string => reason !== null);
  const head = `${eligible.length} of ${activeCount} active subscription${activeCount === 1 ? "" : "s"} included in AI coaching.`;
  return reasons.length > 0 ? `${head} Left out: ${reasons.join(", ")}.` : head;
}

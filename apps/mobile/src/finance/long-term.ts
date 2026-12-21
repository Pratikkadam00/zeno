import { convertMinor, type FxContext, type Subscription } from "@zeno/shared";
import { annualAmountMinor } from "../utils/billing-label";

export function scenarioAmount(text: string): number | null {
  const input = text.trim();
  if (!input) return 0;
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(input)) return null;
  const [whole, fraction = ""] = input.split(/[.,]/);
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(minor * 60) ? minor : null;
}

// Compare annual rates before rounding the monthly average. This is a
// constant-price scenario, independent of this month's cash-flow forecast.
export function longTermScenario(subscriptions: Subscription[], fx: FxContext, capMinor: number,
  omitted: string[], extraMinor: number, cycle: "monthly" | "annual") {
  const plans: { id: string; name: string; annual: number }[] = [];
  let unknown = 0;
  let missingRate = 0;
  for (const sub of subscriptions) {
    if (sub.status !== "active") continue;
    const cost = annualAmountMinor(sub.price.amountMinor, sub.billingCycle);
    if (cost === null) { unknown++; continue; }
    const annual = convertMinor(cost, sub.price.currency, fx.homeCurrency, fx.rates);
    if (annual === null) { missingRate++; continue; }
    plans.push({ id: sub.id, name: sub.name, annual });
  }
  const baseline = plans.reduce((sum, plan) => sum + plan.annual, 0);
  const removed = plans.reduce((sum, plan) => omitted.includes(plan.id) ? sum + plan.annual : sum, 0);
  const annual = baseline - removed + extraMinor * (cycle === "annual" ? 1 : 12);
  return {
    plans, unknown, missingRate, monthly: Math.round(annual / 12),
    annualHeadroom: capMinor * 12 - annual,
    periods: [1, 3, 5].map(years => ({
      years, current: baseline * years, proposed: annual * years, change: (annual - baseline) * years
    }))
  };
}

import type { Subscription } from "@zeno/shared";
import { describe, expect, it } from "vitest";
import { buildCoachRequest, describeCoverage } from "./coach-request";

/**
 * C02: what the AI coach may be sent. Every number comes from one eligible
 * set, stated in the home currency, or the subscription is left out and
 * counted. Fixed test rates throughout: USD 1, INR 80.
 */
const RATES = { USD: 1, INR: 80 };
const NOW = new Date("2026-12-20T12:00:00.000Z");
let n = 0;
const sub = (over: Partial<Subscription>): Subscription => ({
  id: `s${(n += 1)}`, createdAt: "2026-06-01T00:00:00.000Z", updatedAt: "2026-06-01T00:00:00.000Z", version: 1,
  name: "S", category: "productivity", price: { amountMinor: 1000, currency: "USD" }, billingCycle: "monthly",
  nextRenewalDate: "2027-01-15T00:00:00.000Z", status: "active", ownerProfileId: "profile_local", source: "manual", ...over
});
const inr = (amountMinor: number, over: Partial<Subscription> = {}) => sub({ price: { amountMinor, currency: "INR" }, ...over });
const usd = (amountMinor: number, over: Partial<Subscription> = {}) => sub({ price: { amountMinor, currency: "USD" }, ...over });

describe("the handoff's figures", () => {
  it("₹499 a month plus $20 a month, in INR, is 209900 paise: the dollar row is converted, not relabelled", () => {
    const { request } = buildCoachRequest([inr(49_900, { name: "Gym" }), usd(2_000, { name: "Design Tool" })], "INR", RATES, null, NOW);
    expect(request!.currency).toBe("INR");
    expect(request!.subscriptions.map((r) => [r.name, r.monthlyMinor])).toEqual([["Gym", 49_900], ["Design Tool", 160_000]]);
    expect(request!.totalMonthlyMinor).toBe(209_900);
  });

  it("with no USD rate, only the rupee plan can be stated: 49900 is sent and the dollar plan is counted as left out", () => {
    const result = buildCoachRequest([inr(49_900, { name: "Gym" }), usd(2_000, { name: "Design Tool" })], "INR", { INR: 80 }, null, NOW);
    expect(result.request!.totalMonthlyMinor).toBe(49_900);
    expect(result.request!.subscriptions.map((r) => r.name)).toEqual(["Gym"]);
    expect(result.excluded.no_rate).toBe(1);
    expect(JSON.stringify(result.request)).not.toContain("Design Tool");
  });

  it("with no rate table at all, a home-currency plan is still sent and a foreign one is not", () => {
    const result = buildCoachRequest([inr(49_900), usd(2_000)], "INR", undefined, null, NOW);
    expect(result.request!.totalMonthlyMinor).toBe(49_900);
    expect(result.excluded.no_rate).toBe(1);
  });

  it("₹1,200 a year is ₹100 a month", () => {
    const { request } = buildCoachRequest([inr(120_000, { billingCycle: "annual" })], "INR", RATES, null, NOW);
    expect(request!.subscriptions[0]).toMatchObject({ monthlyMinor: 10_000, billingCycle: "annual" });
    expect(request!.totalMonthlyMinor).toBe(10_000);
  });
});

describe("who is left out, and why", () => {
  it("email-found, not active, trials and unknown schedules are left out and counted once each", () => {
    const result = buildCoachRequest([
      usd(1_000, { name: "Kept" }),
      usd(700, { name: "FromInbox", source: "email" }),
      usd(700, { name: "Cancelled", status: "cancelled" }),
      usd(700, { name: "Paused", status: "paused" }),
      usd(700, { name: "Pending", status: "pending" }),
      usd(0, { name: "Trialing", billingCycle: "trial" }),
      usd(900, { name: "Mystery", billingCycle: "unknown" }),
      usd(900, { name: "InboxTrial", source: "email", billingCycle: "trial" })
    ], "USD", RATES, null, NOW);
    expect(result.eligible.map((s) => s.name)).toEqual(["Kept"]);
    expect(result.excluded).toEqual({ email: 2, inactive: 3, no_schedule: 2, no_rate: 0 });
    const sent = JSON.stringify(result.request);
    for (const name of ["FromInbox", "Cancelled", "Paused", "Pending", "Trialing", "Mystery", "InboxTrial"]) expect(sent).not.toContain(name);
  });

  it("nothing eligible means no request at all", () => {
    expect(buildCoachRequest([], "USD", RATES, 5_000, NOW).request).toBeNull();
    expect(buildCoachRequest([usd(700, { source: "email" })], "USD", RATES, 5_000, NOW).request).toBeNull();
    expect(buildCoachRequest([usd(2_000)], "INR", { INR: 80 }, null, NOW).request).toBeNull();
  });
});

describe("what never leaves the phone", () => {
  it("rows carry name, category, monthly amount and cycle only: no notes, client, project, ids, dates or source", () => {
    const { request } = buildCoachRequest([usd(2_000, {
      name: "Figma", notes: "card ending 4242, ask Sam", serviceSlug: "figma", billedThrough: "app_store",
      lastChargedDate: "2026-12-01T00:00:00.000Z", project: { client: "Studio North", endDate: "2027-01-10", reimbursable: true }
    })], "USD", RATES, null, NOW);
    expect(Object.keys(request!.subscriptions[0]!).sort()).toEqual(["billingCycle", "category", "monthlyMinor", "name"]);
    const sent = JSON.stringify(request);
    for (const secret of ["4242", "Sam", "Studio North", "2027-01-10", "figma", "app_store", "2026-12-01", "profile_local", "manual"]) {
      expect(sent).not.toContain(secret);
    }
  });

  it("an excluded subscription cannot reach the AI through the insight lines either", () => {
    // "Check annual pricing for X" names a monthly plan; X is excluded for having no rate.
    const { request } = buildCoachRequest([
      inr(49_900, { name: "Gym" }),
      usd(9_900, { name: "SecretUsdTool" }),
      usd(9_900, { name: "InboxOnly", source: "email" })
    ], "INR", { INR: 80 }, null, NOW);
    const sent = JSON.stringify(request);
    expect(sent).not.toContain("SecretUsdTool");
    expect(sent).not.toContain("InboxOnly");
    expect(request!.insights!.length).toBeGreaterThan(0);
  });

  it("the budget cap is sent only when one is set", () => {
    expect(buildCoachRequest([usd(2_000)], "USD", RATES, 5_000, NOW).request!.budgetCapMinor).toBe(5_000);
    expect(buildCoachRequest([usd(2_000)], "USD", RATES, null, NOW).request).not.toHaveProperty("budgetCapMinor");
    expect(buildCoachRequest([usd(2_000)], "USD", RATES, undefined, NOW).request).not.toHaveProperty("budgetCapMinor");
  });
});

describe("describeCoverage", () => {
  it("says how many were included, and names each reason for the rest", () => {
    const result = buildCoachRequest([
      inr(49_900), usd(2_000), usd(700, { source: "email" }), usd(0, { billingCycle: "trial" }), usd(0, { billingCycle: "trial" })
    ], "INR", { INR: 80 }, null, NOW);
    expect(describeCoverage(result, 5)).toBe(
      "1 of 5 active subscriptions included in AI coaching. Left out: 1 from email imports, 1 in another currency without an exchange rate, 2 trials or unknown schedules."
    );
  });

  it("with nothing left out it says only the count, singular when there is one", () => {
    expect(describeCoverage(buildCoachRequest([usd(2_000)], "USD", RATES, null, NOW), 1)).toBe("1 of 1 active subscription included in AI coaching.");
    expect(describeCoverage(buildCoachRequest([usd(0, { billingCycle: "unknown" })], "USD", RATES, null, NOW), 1))
      .toBe("0 of 1 active subscription included in AI coaching. Left out: 1 trial or unknown schedule.");
  });
});

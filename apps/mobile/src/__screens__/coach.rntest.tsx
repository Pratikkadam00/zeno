import type { Subscription } from "@zeno/shared";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Pressable } from "react-native";
import { useSubscriptionStore } from "../data/subscription-store";
import CoachScreen from "../../app/coach";
import { fakeStorage, renderScreen, resetFakes, unnamedControls } from "../test-support/screen-harness";

/**
 * P3.8f-1: the Spend Coach (app/coach.tsx) through the real stores. Only the
 * network call (getAiCoaching) is faked. Checked: nothing is sent before
 * consent, email-found subscriptions are never sent, and what the screen says
 * when no AI answer comes back (F142).
 */
jest.mock("../storage/database", () => jest.requireActual("../test-support/screen-fakes").fakeDatabaseModule);
jest.mock("../storage/subscription-repository", () => jest.requireActual("../test-support/screen-fakes").fakeRepositoryModule);
jest.mock("../fx/rates", () => jest.requireActual("../test-support/screen-fakes").fakeFxModule);
jest.mock("../notifications/notificationService", () => jest.requireActual("../test-support/screen-fakes").fakeNotificationsModule);
jest.mock("expo-router", () => jest.requireActual("../test-support/screen-fakes").fakeExpoRouterModule);
jest.mock("../api/client", () => ({ getAiCoaching: jest.fn() }));
/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const api = require("../api/client") as { getAiCoaching: jest.Mock };

const sub = (over: Partial<Subscription>): Subscription => ({
  id: "s", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", version: 1, name: "S", category: "health",
  price: { amountMinor: 1000, currency: "USD" }, billingCycle: "monthly", nextRenewalDate: "2026-10-20T09:00:00.000Z",
  status: "active", ownerProfileId: "profile_local", source: "manual", ...over
});
const ROWS = [
  sub({ id: "gym", name: "Gym", price: { amountMinor: 4000, currency: "USD" } }),
  sub({ id: "box", name: "Box", category: "productivity", billingCycle: "annual", price: { amountMinor: 12000, currency: "USD" } }),
  sub({ id: "mail", name: "FromInbox", source: "email", price: { amountMinor: 700, currency: "USD" } })
];
const AI = { source: "ai", provider: "anthropic", model: "m", outOfScope: false, summary: "Drop the gym.", recommendations: [
  { title: "Cancel Gym", detail: "You rarely go.", estimatedMonthlySavingsLabel: "$40/mo" },
  { title: "Keep Box", detail: "Good value." }
] };

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date("2026-10-10T12:00:00.000Z"));
  api.getAiCoaching.mockReset().mockResolvedValue({ ok: true, data: AI });
});
afterEach(() => jest.useRealTimers());

async function open(meta: Record<string, string> = {}, rows: Subscription[] = ROWS) {
  resetFakes({ rows });
  for (const [k, v] of Object.entries(meta)) fakeStorage.meta.set(k, v);
  return renderScreen(<CoachScreen />, { settleMs: 500 });
}
const press = async (name: string) => {
  await act(async () => { fireEvent.press(screen.getAllByRole("button", { name }).at(-1)!); });
};
const GRANTED = { "coach.aiConsent.v1": "granted" };

describe("coach, before consent", () => {
  it("on-device only: the agreement, nothing sent; every control is named", async () => {
    const r = await open();
    expect(screen.getByText("Deterministic insights, computed entirely on your device.")).toBeTruthy();
    expect(screen.getByText(/^Coaching is optional\./)).toBeTruthy();
    expect(screen.getByText("$57.00")).toBeTruthy(); // a month: 40 + 120/12 + 7
    expect(api.getAiCoaching).not.toHaveBeenCalled();
    expect(unnamedControls(r.toJSON() as never)).toEqual([]);
  });

  it("Not now: off, saved, still nothing sent; it can be enabled later", async () => {
    await open();
    await press("Not now, keep insights on-device");
    expect(fakeStorage.meta.get("coach.aiConsent.v1")).toBe("declined");
    expect(screen.getByText(/^AI coaching is off\./)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Not now, keep insights on-device" })).toBeNull();
    expect(api.getAiCoaching).not.toHaveBeenCalled();
    await press("Enable AI coaching");
    expect(fakeStorage.meta.get("coach.aiConsent.v1")).toBe("granted");
    expect(api.getAiCoaching).toHaveBeenCalledTimes(1);
  });
});

describe("coach, with consent", () => {
  it("keeps email-only coaching local even with consent", async () => {
    await open(GRANTED, ROWS.filter(row => row.source === "email"));
    expect(screen.getByText("0 of 1 active subscription included in AI coaching. Left out: 1 from email imports.")).toBeTruthy();
    expect(api.getAiCoaching).not.toHaveBeenCalled();
    expect(screen.getByText("RULE-BASED INSIGHTS")).toBeTruthy();
  });
  it("sends names, categories and monthly amounts, never an email-found subscription; shows the AI's advice", async () => {
    await open(GRANTED);
    const payload = api.getAiCoaching.mock.calls[0]![0];
    expect(payload.subscriptions.map((s: { name: string }) => s.name).sort()).toEqual(["Box", "Gym"]);
    expect(payload.totalMonthlyMinor).toBe(5000);
    expect(JSON.stringify(payload)).not.toContain("FromInbox");
    expect(payload.budgetCapMinor).toBeUndefined();
    expect(screen.getByText("Personalized coaching from your configured AI model, grounded in your subscriptions.")).toBeTruthy();
    expect(screen.getByText("Drop the gym.")).toBeTruthy();
    expect(screen.getByText("AI estimate, not a saving: $40/mo")).toBeTruthy();
    expect(screen.getByText("Keep Box")).toBeTruthy();
    expect(screen.queryByText("RULE-BASED INSIGHTS")).toBeNull();
  });

  it.each([
    ["the server has no AI model", { ok: true, data: { source: "unconfigured", model: "none" } }],
    ["offline", { ok: false, reason: "offline" }]
  ])("F142: %s: says coaching isn't available, never 'add an AI key on the server'", async (_name, result) => {
    api.getAiCoaching.mockResolvedValue(result);
    await open(GRANTED);
    expect(screen.getByText("Personalized coaching isn't available right now. These insights are computed on your device.")).toBeTruthy();
    expect(screen.queryByText(/AI key/)).toBeNull();
    expect(screen.getByText("RULE-BASED INSIGHTS")).toBeTruthy();
  });

  it("while the answer is coming: says it is asking", async () => {
    api.getAiCoaching.mockImplementation(() => new Promise(() => {}));
    await open(GRANTED);
    expect(screen.getByText("Asking your AI coach…")).toBeTruthy();
    expect(screen.getByText("Asking your AI coach for personalized coaching.")).toBeTruthy();
  });

  it("an AI answer without a summary shows just the recommendations", async () => {
    api.getAiCoaching.mockResolvedValue({ ok: true, data: { ...AI, summary: "" } });
    await open(GRANTED);
    expect(screen.queryByText("AI COACH")).toBeNull();
    expect(screen.getByText("Cancel Gym")).toBeTruthy();
  });

  it("leaving before the answer arrives changes nothing", async () => {
    let answer: (v: unknown) => void = () => {};
    api.getAiCoaching.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
    const r = await open(GRANTED);
    r.unmount();
    await act(async () => { answer({ ok: true, data: AI }); });
    expect(api.getAiCoaching).toHaveBeenCalledTimes(1);
  });
});

describe("C02: one eligible set, stated in the home currency", () => {
  // Fixed rates, as the store caches them: USD 1, INR 80.
  const INDIA = {
    ...GRANTED,
    "fx.homeCurrency.v1": "INR",
    "fx.rates.v1": JSON.stringify({ rates: { USD: 1, INR: 80 }, fetchedAt: "2026-10-10T11:00:00.000Z" })
  };
  const MIXED = [
    sub({ id: "gym", name: "Gym", price: { amountMinor: 49_900, currency: "INR" } }),
    sub({ id: "tool", name: "Design Tool", category: "productivity", price: { amountMinor: 2_000, currency: "USD" } })
  ];

  it("₹499 + $20 a month under INR: the serialized body says 209900 INR, the dollar row converted", async () => {
    await open(INDIA, MIXED);
    expect(api.getAiCoaching).toHaveBeenCalledTimes(1);
    const body = JSON.parse(JSON.stringify(api.getAiCoaching.mock.calls[0]![0]));
    expect(body.currency).toBe("INR");
    expect(body.totalMonthlyMinor).toBe(209_900);
    expect(body.subscriptions).toEqual([
      { name: "Gym", category: "health", monthlyMinor: 49_900, billingCycle: "monthly" },
      { name: "Design Tool", category: "productivity", monthlyMinor: 160_000, billingCycle: "monthly" }
    ]);
    expect(screen.getByText("2 of 2 active subscriptions included in AI coaching.")).toBeTruthy();
  });

  it("with no USD rate, only the rupee plan is sent, and the screen says what was left out and why", async () => {
    await open({ ...INDIA, "fx.rates.v1": JSON.stringify({ rates: { INR: 80 }, fetchedAt: "2026-10-10T11:00:00.000Z" }) }, MIXED);
    const body = api.getAiCoaching.mock.calls[0]![0];
    expect(body.totalMonthlyMinor).toBe(49_900);
    expect(JSON.stringify(body)).not.toContain("Design Tool");
    expect(screen.getByText("1 of 2 active subscriptions included in AI coaching. Left out: 1 in another currency without an exchange rate.")).toBeTruthy();
  });

  it("when nothing can be stated in the home currency, nothing is sent and the screen says so", async () => {
    await open({ ...INDIA, "fx.rates.v1": JSON.stringify({ rates: { INR: 80 }, fetchedAt: "2026-10-10T11:00:00.000Z" }) }, [MIXED[1]!]);
    expect(api.getAiCoaching).not.toHaveBeenCalled();
    expect(screen.getByText("No active subscriptions are eligible for AI coaching, so nothing is sent. Your on-device insights are still available.")).toBeTruthy();
  });

  it("trials and unknown schedules are not sent as zero-cost rows", async () => {
    await open(GRANTED, [ROWS[0]!, sub({ id: "t", name: "Trialing", billingCycle: "trial" }), sub({ id: "u", name: "Mystery", billingCycle: "unknown" })]);
    const body = api.getAiCoaching.mock.calls[0]![0];
    expect(body.subscriptions.map((s: { name: string }) => s.name)).toEqual(["Gym"]);
    expect(screen.getByText("1 of 3 active subscriptions included in AI coaching. Left out: 2 trials or unknown schedules.")).toBeTruthy();
  });

  it("notes and client details never leave the phone", async () => {
    await open(GRANTED, [sub({ id: "f", name: "Figma", notes: "card ending 4242", project: { client: "Studio North", endDate: "2027-01-10", reimbursable: true } })]);
    const sent = JSON.stringify(api.getAiCoaching.mock.calls[0]![0]);
    for (const secret of ["4242", "Studio North", "2027-01-10"]) expect(sent).not.toContain(secret);
  });

  // Consent is withdrawn in Settings, and data changes anywhere: both through
  // the same store the coach reads. This renders the coach beside two plain
  // controls wired to that store, so the change reaches the SAME coach.
  function CoachWithControls() {
    const { setCoachAiConsent, addSubscription } = useSubscriptionStore();
    return (
      <>
        <CoachScreen />
        <Pressable accessibilityRole="button" accessibilityLabel="Withdraw consent" onPress={() => setCoachAiConsent("declined")} />
        <Pressable accessibilityRole="button" accessibilityLabel="Add a plan" onPress={() => addSubscription({ name: "New Plan", category: "other", amountMinor: 3_000, currency: "USD", billingCycle: "monthly", nextRenewalDate: "2026-11-01T00:00:00.000Z" })} />
      </>
    );
  }
  const openWithControls = async (meta: Record<string, string>) => {
    resetFakes({ rows: ROWS });
    for (const [k, v] of Object.entries(meta)) fakeStorage.meta.set(k, v);
    return renderScreen(<CoachWithControls />, { settleMs: 500 });
  };

  it("consent withdrawn while a request is out: the late answer is never shown, and nothing more is sent", async () => {
    let answer: (v: unknown) => void = () => {};
    api.getAiCoaching.mockImplementation(() => new Promise((resolve) => { answer = resolve; }));
    await openWithControls(GRANTED);
    expect(api.getAiCoaching).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Asking your AI coach…")).toBeTruthy();
    await press("Withdraw consent");
    expect(fakeStorage.meta.get("coach.aiConsent.v1")).toBe("declined");
    expect(screen.queryByText("Asking your AI coach…")).toBeNull();
    await act(async () => { answer({ ok: true, data: AI }); });
    expect(screen.queryByText("Drop the gym.")).toBeNull();
    expect(screen.getByText(/^AI coaching is off\./)).toBeTruthy();
    expect(api.getAiCoaching).toHaveBeenCalledTimes(1);
  });

  it("an answer to an earlier request is dropped when the data changed before it arrived; the new data is asked about", async () => {
    const answers: ((v: unknown) => void)[] = [];
    api.getAiCoaching.mockImplementation(() => new Promise((resolve) => { answers.push(resolve); }));
    await openWithControls(GRANTED);
    expect(api.getAiCoaching).toHaveBeenCalledTimes(1);
    await press("Add a plan");
    expect(api.getAiCoaching).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(api.getAiCoaching.mock.calls[1]![0])).toContain("New Plan");
    await act(async () => { answers[0]!({ ok: true, data: { ...AI, summary: "Stale advice." } }); });
    expect(screen.queryByText("Stale advice.")).toBeNull();
    await act(async () => { answers[1]!({ ok: true, data: { ...AI, summary: "Fresh advice." } }); });
    expect(screen.getByText("Fresh advice.")).toBeTruthy();
  });

  it("withdrawing consent sends nothing", async () => {
    await openWithControls(GRANTED);
    expect(api.getAiCoaching).toHaveBeenCalledTimes(1);
    await press("Withdraw consent");
    expect(api.getAiCoaching).toHaveBeenCalledTimes(1);
  });
});

describe("coach, the budget and the insights", () => {
  it("over the budget: by how much, and the cheapest cuts that get back under (monthly amounts)", async () => {
    await open({ ...GRANTED, "budget.config.v1": JSON.stringify({ capMinor: 4500, capSetAt: "2026-08-01T00:00:00.000Z" }) });
    expect(api.getAiCoaching.mock.calls[0]![0].budgetCapMinor).toBe(4500);
    // This month's forecast: Gym $40 + Box $120 (its renewal is the 20th) + FromInbox $7 = $167.
    expect(screen.getByText("You're $122.00 over your $45.00 budget (forecast $167.00).")).toBeTruthy();
    // F145: every candidate together saves $57.00 a month, short of $122.00: no "get under".
    expect(screen.getByText("Cancel FromInbox + Box + Gym → save $57.00/mo. That alone won't get you under this month.")).toBeTruthy();
  });

  it("F145: just over: the cheapest cut that covers it, and only then 'get under'", async () => {
    await open({ "budget.config.v1": JSON.stringify({ capMinor: 16000, capSetAt: "2026-08-01T00:00:00.000Z" }) });
    expect(screen.getByText("You're $7.00 over your $160.00 budget (forecast $167.00).")).toBeTruthy();
    expect(screen.getByText("Cancel FromInbox → save $7.00/mo and get under.")).toBeTruthy();
  });

  it("on pace: says so", async () => {
    await open({ "budget.config.v1": JSON.stringify({ capMinor: 50000, capSetAt: "2026-08-01T00:00:00.000Z" }) });
    expect(screen.getByText("On pace — forecast $167.00 of your $500.00 budget.")).toBeTruthy();
  });

  it("the category breakdown and the rule-based insights", async () => {
    await open();
    expect(screen.getByText("Category breakdown")).toBeTruthy();
    expect(screen.getByText("productivity")).toBeTruthy();
    expect(screen.getByText("RULE-BASED INSIGHTS")).toBeTruthy();
  });

  it("other currencies are counted, not guessed", async () => {
    await open({}, [...ROWS, sub({ id: "eu", name: "Kino", price: { amountMinor: 900, currency: "EUR" } })]);
    expect(screen.getByText("1 subscription in other currencies not included.")).toBeTruthy();
  });

  it("nothing tracked: no insights yet", async () => {
    await open({}, []);
    expect(screen.getByText("No spending insights yet")).toBeTruthy();
  });
});

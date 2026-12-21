import type { Subscription } from "@zeno/shared";
import { act, renderHook } from "@testing-library/react-native";
import { useCancellationCheckDue, useDueCancellationChecks } from "./use-cancellation-check-due";

// A due date invites a statement check; it never proves a cancellation.
const NOW = new Date("2027-03-10T09:00:00.000Z");
const plan = (over: Partial<Subscription>): Subscription => ({
  id: "p", createdAt: NOW.toISOString(), updatedAt: NOW.toISOString(), version: 1, name: "Sample plan",
  category: "entertainment", price: { amountMinor: 1000, currency: "USD" }, billingCycle: "monthly",
  status: "pending", ownerProfileId: "profile_local", source: "manual", ...over
} as Subscription);

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(NOW);
});
afterEach(() => jest.useRealTimers());

describe("useDueCancellationChecks", () => {
  it("only pending plans are checked, and only once their date has passed", () => {
    const { result } = renderHook(() => useDueCancellationChecks([
      plan({ id: "past", cancellationVerifyBy: "2027-03-01T12:00:00.000Z" }),
      plan({ id: "future", cancellationVerifyBy: "2027-03-20T12:00:00.000Z" }),
      plan({ id: "active", status: "active", cancellationVerifyBy: "2027-03-01T12:00:00.000Z" })
    ]));
    expect(result.current.map((s) => s.id)).toEqual(["past"]);
  });

  it("falls back to the next renewal date; no date or an unreadable one counts as due now", () => {
    const { result } = renderHook(() => useDueCancellationChecks([
      plan({ id: "renewal", nextRenewalDate: "2027-03-02T12:00:00.000Z" }),
      plan({ id: "none" }),
      plan({ id: "garbled", cancellationVerifyBy: "soon" })
    ]));
    expect(result.current.map((s) => s.id)).toEqual(["renewal", "none", "garbled"]);
  });

  it("a day label (UTC midnight) is due only after that whole local day has passed", () => {
    const today = renderHook(() => useDueCancellationChecks([plan({ cancellationVerifyBy: "2027-03-10T00:00:00.000Z" })]));
    expect(today.result.current).toHaveLength(0);
    const yesterday = renderHook(() => useDueCancellationChecks([plan({ cancellationVerifyBy: "2027-03-08T00:00:00.000Z" })]));
    expect(yesterday.result.current).toHaveLength(1);
  });

  it("becomes due while the screen stays open, at the moment the date passes", () => {
    const { result } = renderHook(() => useDueCancellationChecks([plan({ cancellationVerifyBy: "2027-03-10T09:30:00.000Z" })]));
    expect(result.current).toHaveLength(0);
    act(() => { jest.advanceTimersByTime(30 * 60_000 + 1000); });
    expect(result.current).toHaveLength(1);
  });

  it("a long wait is rechecked in daily steps and still arrives; the earliest date sets the timer", () => {
    const { result } = renderHook(() => useDueCancellationChecks([
      plan({ id: "later", cancellationVerifyBy: "2027-03-20T09:00:00.000Z" }),
      plan({ id: "sooner", cancellationVerifyBy: "2027-03-12T21:00:00.000Z" })
    ]));
    act(() => { jest.advanceTimersByTime(86_400_000); });
    expect(result.current).toHaveLength(0);
    act(() => { jest.advanceTimersByTime(86_400_000); });
    act(() => { jest.advanceTimersByTime(86_400_000); });
    expect(result.current.map((s) => s.id)).toEqual(["sooner"]);
  });

  it("leaving the screen cancels the timer", () => {
    const clear = jest.spyOn(global, "clearTimeout");
    const { unmount } = renderHook(() => useDueCancellationChecks([plan({ cancellationVerifyBy: "2027-03-11T09:00:00.000Z" })]));
    unmount();
    expect(clear).toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
    clear.mockRestore();
  });
});

describe("useCancellationCheckDue", () => {
  it("true for one due pending plan, false for none and for no plan at all", () => {
    expect(renderHook(() => useCancellationCheckDue(plan({ cancellationVerifyBy: "2027-03-01T12:00:00.000Z" }))).result.current).toBe(true);
    expect(renderHook(() => useCancellationCheckDue(plan({ cancellationVerifyBy: "2027-04-01T12:00:00.000Z" }))).result.current).toBe(false);
    expect(renderHook(() => useCancellationCheckDue(undefined)).result.current).toBe(false);
  });
});

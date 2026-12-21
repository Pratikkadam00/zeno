import { describe, expect, it } from "vitest";
import type { Subscription } from "../domain";
import { detectPriceHikes, withEntryCurrencies, type PriceHistoryEntry } from "./price-radar";

const sub = (id: string, over: Partial<Subscription> = {}): Subscription => ({
  id,
  createdAt: "2025-01-01T00:00:00.000Z",
  updatedAt: "2026-06-01T00:00:00.000Z",
  version: 1,
  name: id,
  category: "entertainment",
  price: { amountMinor: 0, currency: "USD" },
  billingCycle: "monthly",
  status: "active",
  ownerProfileId: "p",
  source: "manual",
  ...over
});

const NOW = new Date(Date.UTC(2026, 5, 15));
const hike: PriceHistoryEntry[] = [
  { at: "2026-01-01T00:00:00.000Z", amountMinor: 1000 },
  { at: "2026-06-01T00:00:00.000Z", amountMinor: 1250 }
];

describe("detectPriceHikes", () => {
  it("reports the increase, its percentage and when it changed", () => {
    const [found] = detectPriceHikes([sub("a")], { a: hike }, NOW);
    expect(found).toMatchObject({ previousMinor: 1000, currentMinor: 1250, increaseMinor: 250, increasePct: 25, changedAt: "2026-06-01T00:00:00.000Z" });
  });

  it("skips cancelled subscriptions and subscriptions with no or empty history", () => {
    expect(detectPriceHikes([sub("gone", { status: "cancelled" }), sub("none"), sub("empty")], { gone: hike, empty: [] }, NOW)).toEqual([]);
  });

  it("orders history by date, not by array order", () => {
    // Stored newest-first: the latest price is still the 2026-06 one.
    const [found] = detectPriceHikes([sub("a")], { a: [...hike].reverse() }, NOW);
    expect(found?.currentMinor).toBe(1250);
  });

  it("does not mutate the caller's history array", () => {
    const history = [...hike].reverse();
    detectPriceHikes([sub("a")], { a: history }, NOW);
    expect(history[0]?.at).toBe("2026-06-01T00:00:00.000Z");
  });

  it("ignores an unchanged price", () => {
    expect(detectPriceHikes([sub("a")], { a: [{ at: "2026-01-01T00:00:00.000Z", amountMinor: 1000 }, { at: "2026-06-01T00:00:00.000Z", amountMinor: 1000 }] }, NOW)).toEqual([]);
  });

  it("skips a change whose date cannot be parsed", () => {
    const history = [{ at: "2026-01-01T00:00:00.000Z", amountMinor: 1000 }, { at: "not a date", amountMinor: 1250 }];
    expect(detectPriceHikes([sub("a")], { a: history }, NOW)).toEqual([]);
  });

  it("honours a custom look-back window, inclusive of its first instant", () => {
    const history = [{ at: "2026-01-01T00:00:00.000Z", amountMinor: 1000 }, { at: "2026-06-05T00:00:00.000Z", amountMinor: 1250 }];
    expect(detectPriceHikes([sub("a")], { a: history }, NOW, 10)).toHaveLength(1); // exactly 10 days before NOW
    expect(detectPriceHikes([sub("a")], { a: history }, NOW, 9)).toEqual([]);
  });
});

describe("C01: a currency correction is not a price change", () => {
  const base = { id: "gym", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z", version: 1, name: "Gym", category: "health", billingCycle: "annual", status: "active", ownerProfileId: "p", source: "manual" } as const;
  const now = new Date("2026-12-20T00:00:00.000Z");

  it("USD 6 corrected to INR 499 is a higher number and not a hike", () => {
    const subscription = { ...base, price: { amountMinor: 49_900, currency: "INR" as const } };
    const history = { gym: [
      { at: "2026-10-01T00:00:00.000Z", amountMinor: 600 },
      { at: "2026-12-01T00:00:00.000Z", amountMinor: 49_900, currencyChanged: true, currency: "INR" as const, previousCurrency: "USD" as const }
    ] };
    expect(detectPriceHikes([subscription], history, now)).toEqual([]);
  });

  it("a real rise after the correction, in the corrected currency, is still found", () => {
    const subscription = { ...base, price: { amountMinor: 59_900, currency: "INR" as const } };
    const history = { gym: [
      { at: "2026-10-01T00:00:00.000Z", amountMinor: 600 },
      { at: "2026-11-01T00:00:00.000Z", amountMinor: 49_900, currencyChanged: true, currency: "INR" as const, previousCurrency: "USD" as const },
      { at: "2026-12-01T00:00:00.000Z", amountMinor: 59_900 }
    ] };
    expect(detectPriceHikes([subscription], history, now)).toMatchObject([{ previousMinor: 49_900, currentMinor: 59_900, increasePct: 20 }]);
  });
});

describe("withEntryCurrencies: each recorded price in the currency it was recorded in", () => {
  it("with no correction, every entry is in the subscription's currency", () => {
    expect(withEntryCurrencies([{ at: "2026-01-01T00:00:00.000Z", amountMinor: 1000 }, { at: "2026-02-01T00:00:00.000Z", amountMinor: 1200 }], "EUR").map((e) => e.currency)).toEqual(["EUR", "EUR"]);
    expect(withEntryCurrencies([], "USD")).toEqual([]);
  });

  it("entries before a correction keep the currency they were recorded in; later ones take the new one", () => {
    const resolved = withEntryCurrencies([
      { at: "2026-03-01T00:00:00.000Z", amountMinor: 49_900, currencyChanged: true, currency: "INR", previousCurrency: "USD" },
      { at: "2026-01-01T00:00:00.000Z", amountMinor: 49_900 },
      { at: "2026-04-01T00:00:00.000Z", amountMinor: 59_900 }
    ], "INR");
    expect(resolved.map((e) => [e.at.slice(0, 10), e.amountMinor, e.currency])).toEqual([
      ["2026-01-01", 49_900, "USD"],
      ["2026-03-01", 49_900, "INR"],
      ["2026-04-01", 59_900, "INR"]
    ]);
  });

  it("two corrections in a row are followed in order", () => {
    const resolved = withEntryCurrencies([
      { at: "2026-01-01T00:00:00.000Z", amountMinor: 100 },
      { at: "2026-02-01T00:00:00.000Z", amountMinor: 100, currencyChanged: true, currency: "EUR", previousCurrency: "USD" },
      { at: "2026-03-01T00:00:00.000Z", amountMinor: 100, currencyChanged: true, currency: "GBP", previousCurrency: "EUR" }
    ], "GBP");
    expect(resolved.map((e) => e.currency)).toEqual(["USD", "EUR", "GBP"]);
  });

  it("a change mark with no currencies on it (older data) changes nothing", () => {
    expect(withEntryCurrencies([{ at: "2026-01-01T00:00:00.000Z", amountMinor: 1 }, { at: "2026-02-01T00:00:00.000Z", amountMinor: 2, currencyChanged: true }], "CAD").map((e) => e.currency)).toEqual(["CAD", "CAD"]);
  });
});

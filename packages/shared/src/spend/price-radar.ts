import type { CurrencyCode, Subscription } from "../domain";

/**
 * One recorded price. `cycleChanged` and `currencyChanged` mark an entry whose
 * amount cannot be compared with the one before it: 100 a month against 1,200
 * a year is not a rise, and neither is USD 499 corrected to INR 499 (C01).
 */
export type PriceHistoryEntry = {
  at: string;
  amountMinor: number;
  cycleChanged?: boolean;
  currencyChanged?: boolean;
  /** On a currency change: the currency this amount is in, and the one before it. */
  currency?: CurrencyCode;
  previousCurrency?: CurrencyCode;
};

/**
 * Each recorded price with the currency IT was recorded in. History entries
 * carry no currency of their own except where one changed, so it is worked out
 * by walking the list: everything before the first change is in that change's
 * `previousCurrency`, and each change switches to its `currency`. Without this
 * a corrected entry's older rows were printed in the new currency: USD 499
 * corrected to INR 499 showed two rows of ₹499 (C01).
 */
export function withEntryCurrencies(history: PriceHistoryEntry[], currentCurrency: CurrencyCode): (PriceHistoryEntry & { currency: CurrencyCode })[] {
  const ordered = [...history].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const firstChange = ordered.find((entry) => entry.currencyChanged && entry.previousCurrency);
  let running: CurrencyCode = firstChange?.previousCurrency ?? currentCurrency;
  return ordered.map((entry) => {
    if (entry.currencyChanged && entry.currency) running = entry.currency;
    return { ...entry, currency: running };
  });
}

export type PriceHike = {
  subscription: Subscription;
  previousMinor: number;
  currentMinor: number;
  increaseMinor: number;
  increasePct: number;
  changedAt: string;
};

const DAY_MS = 86_400_000;

/**
 * Price-Hike Radar: given each subscription's recorded price history, flag the
 * ones whose most recent price is higher than the prior price (a real increase),
 * within the trailing `withinDays` window. Sorted by largest % increase first.
 */
export function detectPriceHikes(
  subscriptions: Subscription[],
  historyById: Record<string, PriceHistoryEntry[]>,
  now: Date = new Date(),
  withinDays = 365
): PriceHike[] {
  const cutoff = now.getTime() - withinDays * DAY_MS;
  const hikes: PriceHike[] = [];

  for (const subscription of subscriptions) {
    if (subscription.status === "cancelled") continue;
    const history = [...(historyById[subscription.id] ?? [])].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const latest = history[history.length - 1];
    const previous = history[history.length - 2];
    // Fewer than two points: nothing to compare (no history -> no latest; one
    // point -> no previous). This one check replaces a separate length test
    // that left the undefined guard unreachable.
    if (!latest || !previous || latest.cycleChanged || latest.currencyChanged) continue;
    if (latest.amountMinor <= previous.amountMinor) continue;
    // A previous price of $0 (e.g. a promo, or a manually-edited placeholder)
    // makes the percentage undefined — skip rather than report "Infinity%".
    if (previous.amountMinor <= 0) continue;

    const changedTime = Date.parse(latest.at);
    if (Number.isNaN(changedTime) || changedTime < cutoff) continue;

    const increaseMinor = latest.amountMinor - previous.amountMinor;
    hikes.push({
      subscription,
      previousMinor: previous.amountMinor,
      currentMinor: latest.amountMinor,
      increaseMinor,
      increasePct: Math.round((increaseMinor / previous.amountMinor) * 100),
      changedAt: latest.at
    });
  }

  return hikes.sort((a, b) => b.increasePct - a.increasePct);
}

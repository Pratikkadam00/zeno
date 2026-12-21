import type { CurrencyCode } from "@zeno/shared";
import { todayLabel } from "@zeno/shared";
import { isAmountText } from "./amount-text";
import { isIsoDay } from "./iso-day";

// The rules of a hand-written subscription (C01, 2026-12-20). They exist
// because of what the add form used to do: a person in India typed 499 for a
// yearly gym plan and Zeno saved USD 499 renewing in 30 days. Neither the
// dollars nor the date was theirs. Nothing here guesses a currency, converts
// an amount, or invents a date.

/** The most a single plan may cost, in minor units (ten million of the currency). */
export const MAX_AMOUNT_MINOR = 1_000_000_000;

/**
 * A typed amount as exact minor units, or null when it is not a usable price.
 * Read from the text, never through floating point: Number("1.15") * 100 is
 * 114.99999999999999. Leading zeroes are accepted and ignored ("007.50" is
 * 750). Zero, a blank, a second point, a comma or a letter is not a price.
 */
export function amountTextToMinor(text: string): number | null {
  const trimmed = text.trim();
  if (!isAmountText(trimmed)) return null;
  const [whole = "0", fraction = ""] = trimmed.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor <= 0 || minor > MAX_AMOUNT_MINOR) return null;
  return minor;
}

/** Minor units as the text the amount field shows ("49900" is "499.00"). */
export function minorToAmountText(minor: number): string {
  return `${Math.trunc(minor / 100)}.${String(minor % 100).padStart(2, "0")}`;
}

export type CatalogPrice = { amountMinor: number; cycle: "monthly" | "annual" };

/**
 * The catalogue's price for a service. Every catalogue price is in US dollars
 * (packages/service-catalog has no other currency), so it is a suggestion a
 * person can take, not a fact about what they pay in rupees or euros.
 */
export function catalogPrice(service: { defaultMonthlyPrice?: number | null; defaultAnnualPrice?: number | null }): CatalogPrice | null {
  if (service.defaultMonthlyPrice != null && service.defaultMonthlyPrice > 0) {
    return { amountMinor: Math.round(service.defaultMonthlyPrice * 100), cycle: "monthly" };
  }
  if (service.defaultAnnualPrice != null && service.defaultAnnualPrice > 0) {
    return { amountMinor: Math.round(service.defaultAnnualPrice * 100), cycle: "annual" };
  }
  return null;
}

export const CATALOG_CURRENCY: CurrencyCode = "USD";

/**
 * Whether the catalogue's dollar price may be filled in for someone entering
 * in `currency`. Only when they are entering dollars: 15.49 is not ₹15.49.
 */
export function canPrefillCatalogPrice(currency: CurrencyCode): boolean {
  return currency === CATALOG_CURRENCY;
}

export type RenewalDayProblem = "missing" | "not_a_date" | "in_the_past";

/**
 * A typed renewal day (YYYY-MM-DD) as the stored instant, midnight UTC of
 * that day, like every other renewal date. Today is allowed: a plan can renew
 * today. A day that has passed is not the NEXT renewal. "Today" is the
 * person's own calendar day (shared todayLabel).
 */
export function parseRenewalDay(text: string, now: Date = new Date()): { ok: true; iso: string } | { ok: false; problem: RenewalDayProblem } {
  const trimmed = text.trim();
  if (trimmed === "") return { ok: false, problem: "missing" };
  if (!isIsoDay(trimmed)) return { ok: false, problem: "not_a_date" };
  if (Date.parse(`${trimmed}T00:00:00.000Z`) < todayLabel(now)) return { ok: false, problem: "in_the_past" };
  return { ok: true, iso: new Date(`${trimmed}T00:00:00.000Z`).toISOString() };
}

/** The day `days` from the person's today, as YYYY-MM-DD. */
export function dayFromToday(days: number, now: Date = new Date()): string {
  const today = new Date(todayLabel(now));
  return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + days)).toISOString().slice(0, 10);
}

/** The same calendar day `months` months on (31 Jan + 1 month is the last day of February). */
export function dayMonthsFromToday(months: number, now: Date = new Date()): string {
  const today = new Date(todayLabel(now));
  const target = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(today.getUTCDate(), lastDay));
  return target.toISOString().slice(0, 10);
}

/** Whole days from the person's today to a YYYY-MM-DD day (0 is today). */
export function daysUntil(day: string, now: Date = new Date()): number {
  return Math.round((Date.parse(`${day}T00:00:00.000Z`) - todayLabel(now)) / 86_400_000);
}

/**
 * What the date field shows for what was typed: digits only, with the dashes
 * put in for the person ("20270414" reads 2027-04-14). It lets the field use
 * the number pad: Android's keyboard for a field that accepts "-" is the full
 * QWERTY, which covered the line that says what the date means (measured on
 * the emulator, 2026-12-20). Pasted or typed dashes are simply ignored.
 */
export function formatDayInput(text: string): string {
  const digits = text.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

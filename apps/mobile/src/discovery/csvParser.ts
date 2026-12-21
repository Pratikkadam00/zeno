import { searchServices } from "@zeno/service-catalog";
import { parseAmountMinor, parseCsvRows } from "@zeno/shared";
import type { CurrencyCode } from "@zeno/shared";
import { calculateNextRenewal, confidenceRank, currencyEvidence, isWithin, slugify, titleCase } from "./discovery-helpers";
import { parseDay } from "../utils/day-text";
import type { ParsedSubscription } from "./emailScanner";

export interface CSVParseResult {
  subscriptions: ParsedSubscription[];
  totalRows: number;
  /** Rows that held a date, a description and a charge: what detection ran on. */
  chargeCount: number;
  detectedFormat: string;
}

/**
 * What to tell someone whose file produced no subscriptions, or null when it
 * produced some. Measured on the device (2026-10-18, flow F-G): an empty file
 * and a file with no amount column both ended in a two-second Android toast,
 * "Found 0 subscriptions from Unknown.", and an unchanged screen. These say
 * which of the three things happened, and what to do about it.
 */
export function importOutcomeMessage(result: CSVParseResult): string | null {
  if (result.subscriptions.length > 0) return null;
  if (result.totalRows === 0) {
    return "That file has no statement rows in it. Export the statement from your bank again and pick the new file.";
  }
  if (result.chargeCount === 0) {
    return "No charges found in that file. Zeno reads a date, a description and an amount on each row, and none of its rows had all three.";
  }
  const charges = result.chargeCount === 1 ? "1 charge" : `${result.chargeCount} charges`;
  return `Read ${charges}, none of them recurring. A subscription needs the same merchant charging a similar amount at least twice, so a longer statement may find more.`;
}

type BankFormat = "Chase" | "Bank of America" | "Wells Fargo" | "Citi" | "Capital One" | "Generic";

type Transaction = {
  date: Date;
  description: string;
  amount: number;
  currency: CurrencyCode;
};

type ColumnMap = {
  date: number;
  description: number;
  amount?: number | undefined;
  debit?: number | undefined;
  currency?: number;
};

export class StatementCurrencyError extends Error {}

// A statement may bill the same merchant in two currencies. Infer a default
// only for bare amounts. Explicit codes and symbols belong to individual rows.
// Required, so no caller can silently fall back to USD again.
type DateOrder = "DMY" | "MDY";
export class StatementDateError extends Error {}
export class AmbiguousStatementDate extends StatementDateError {}

const numericDate = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})(?:[T ].*)?$/;

function statementOrder(rows: string[][], index: number, selected?: DateOrder): DateOrder | undefined {
  let order = selected;
  let example = "";
  for (const row of rows) {
    const match = numericDate.exec(row[index]?.trim() ?? "");
    if (!match || !parseDay(match[0])) continue;
    const a = Number(match[1]), b = Number(match[2]);
    if (a <= 12 && b <= 12) {
      if (a !== b && !example) example = `${match[1]}/${match[2]}/${match[3]}`;
      continue;
    }
    const inferred = a > 12 ? "DMY" : "MDY";
    if (order && order !== inferred) throw new StatementDateError("This file mixes date formats. Use YYYY-MM-DD for all dates and try again.");
    order = inferred;
  }
  if (!order && example) throw new AmbiguousStatementDate(example);
  return order;
}

export function parseCSV(csvContent: string, fallbackCurrency: CurrencyCode, selected?: DateOrder): CSVParseResult {
  const rows = parseCsvRows(csvContent).filter((row) => row.some((cell) => cell.trim().length > 0));
  if (rows.length === 0) {
    return { subscriptions: [], totalRows: 0, chargeCount: 0, detectedFormat: "Unknown" };
  }

  const header = rows[0].map((cell) => cell.trim());
  const detectedFormat = detectFormat(header);
  const columnMap = getColumnMap(header, detectedFormat);
  const currencyIndex = header.findIndex(cell => /^(?:transaction )?currency(?: code)?$/i.test(cell));
  if (currencyIndex >= 0) columnMap.currency = currencyIndex;
  const moneyHeaders = [columnMap.amount, columnMap.debit].map(index => index === undefined ? "" : header[index]);
  const defaultCurrency = currencyEvidence(moneyHeaders.join(" ")) ??
    (detectedFormat === "Generic" || detectedFormat === "Citi" ? fallbackCurrency : "USD");
  const order = statementOrder(rows.slice(1), columnMap.date, selected);
  const transactions = rows
    .slice(1)
    .map((row) => parseTransaction(row, columnMap, defaultCurrency, order))
    .filter((transaction): transaction is Transaction => Boolean(transaction));

  return {
    subscriptions: detectRecurringSubscriptions(transactions),
    totalRows: Math.max(0, rows.length - 1),
    chargeCount: transactions.length,
    detectedFormat
  };
}

function detectFormat(header: string[]): BankFormat {
  const headerText = header.join(" ").toLowerCase();
  if (headerText.includes("card no.")) {
    return "Capital One";
  }
  if (headerText.includes("running bal")) {
    return "Bank of America";
  }
  if (headerText.includes("transaction date") || headerText.includes("posting date")) {
    return "Chase";
  }
  if (header.length === 5 && header.filter((cell) => cell.trim() === "*").length >= 2) {
    return "Wells Fargo";
  }
  if (header.length === 3 && hasColumn(header, "date") && hasColumn(header, "description") && hasColumn(header, "amount")) {
    return "Citi";
  }
  return "Generic";
}

function getColumnMap(header: string[], format: BankFormat): ColumnMap {
  if (format === "Wells Fargo") {
    return { date: 0, amount: 1, description: 4 };
  }

  const lowered = header.map((cell) => cell.toLowerCase());
  const date = firstColumn(lowered, ["transaction date", "posting date", "posted date", "date"]);
  const description = firstColumn(lowered, ["description", "merchant", "name", "narration", "particulars"]);
  const amount = firstColumn(lowered, ["amount"]);
  const debit = firstColumn(lowered, ["debit", "withdrawal"]);

  // No credit/deposit column: a credit is never a charge, and the old credit
  // check returned null on both of its paths (it could not change any result).
  return {
    date: date === -1 ? 0 : date,
    description: description === -1 ? 1 : description,
    amount: amount === -1 ? undefined : amount,
    debit: debit === -1 ? undefined : debit
  };
}

function parseTransaction(row: string[], columns: ColumnMap, fallback: CurrencyCode, order?: DateOrder): Transaction | null {
  const date = parseDate(row[columns.date], order);
  if (!date) {
    return null;
  }

  // parseChargeAmount only ever returns a positive charge or null.
  const amount = parseChargeAmount(row, columns);
  if (amount === null) {
    return null;
  }

  const description = cleanDescription(row[columns.description] ?? "");
  if (!description) {
    return null;
  }

  const code = columns.currency === undefined ? "" : row[columns.currency]?.trim().toUpperCase() ?? "";
  const declared = currencyEvidence(code);
  const cell = columns.debit !== undefined && (parseMoney(row[columns.debit]) ?? 0) > 0 ? columns.debit : columns.amount;
  // A charge was parsed above, so the cell it came from exists in this row.
  const marker = currencyEvidence(row[cell!]!);
  if (code && (!declared || (marker && declared !== marker))) {
    throw new StatementCurrencyError("Check the Currency column. Use matching USD, INR, GBP, EUR, CAD or AUD amounts.");
  }
  return { date, description, amount, currency: declared ?? marker ?? fallback };
}

function parseChargeAmount(row: string[], columns: ColumnMap): number | null {
  if (columns.debit !== undefined) {
    const debit = parseMoney(row[columns.debit]);
    if (debit !== null && debit > 0) {
      return debit;
    }
  }

  // A signed amount column: negative = money out (a charge); positive = a credit.
  if (columns.amount !== undefined) {
    const amount = parseMoney(row[columns.amount]);
    if (amount !== null && amount < 0) {
      return Math.abs(amount);
    }
  }

  return null;
}

function detectRecurringSubscriptions(transactions: Transaction[]): ParsedSubscription[] {
  const grouped = new Map<string, Transaction[]>();
  for (const transaction of transactions) {
    const key = `${transaction.currency}:${slugify(transaction.description)}`;
    grouped.set(key, [...(grouped.get(key) ?? []), transaction]);
  }

  const parsed: ParsedSubscription[] = [];
  for (const merchantTransactions of grouped.values()) {
    if (merchantTransactions.length < 2) {
      continue;
    }

    const sorted = [...merchantTransactions].sort((a, b) => a.date.getTime() - b.date.getTime());
    const averageAmount = sorted.reduce((sum, transaction) => sum + transaction.amount, 0) / sorted.length;
    const similarAmounts = sorted.filter((transaction) => isWithin(transaction.amount, averageAmount, 0.1, 1));
    if (similarAmounts.length < 2) {
      continue;
    }

    const billingCycle = detectCycle(similarAmounts);
    if (billingCycle === "unknown") {
      continue;
    }

    const lastCharge = similarAmounts[similarAmounts.length - 1];
    const service = searchServices(lastCharge.description, 1)[0];
    const nextRenewal = calculateNextRenewal(lastCharge.date, billingCycle);
    const confidence: ParsedSubscription["confidence"] = service ? "high" : "medium";

    parsed.push({
      name: service?.name ?? lastCharge.description,
      amount: Number(averageAmount.toFixed(2)),
      currency: lastCharge.currency,
      billingCycle,
      lastCharged: lastCharge.date.toISOString(),
      nextRenewal: nextRenewal.toISOString(),
      confidence,
      serviceId: service?.id,
      rawMerchant: lastCharge.description,
      cancelUrl: service?.cancelUrl
    });
  }

  return dedupe(parsed);
}

function detectCycle(transactions: Transaction[]): ParsedSubscription["billingCycle"] {
  const sorted = [...transactions].sort((a, b) => a.date.getTime() - b.date.getTime());
  const gaps = sorted.slice(1).map((transaction, index) => daysBetween(sorted[index].date, transaction.date));
  if (gaps.some((gap) => gap >= 5 && gap <= 9)) {
    return "weekly";
  }
  if (gaps.some((gap) => gap >= 25 && gap <= 35)) {
    return "monthly";
  }
  // Quarterly (~90-day) cadence — kept as quarterly so monthlyAmount divides by 3.
  // (Mapping it to monthly was a 3× overcount of the recurring spend.)
  if (gaps.some((gap) => gap >= 85 && gap <= 95)) {
    return "quarterly";
  }
  if (gaps.some((gap) => gap >= 360 && gap <= 375)) {
    return "annual";
  }
  return "unknown";
}

function dedupe(subscriptions: ParsedSubscription[]): ParsedSubscription[] {
  const grouped = new Map<string, ParsedSubscription>();
  for (const subscription of subscriptions) {
    const key = `${subscription.currency}:${slugify(subscription.serviceId ?? subscription.name)}`;
    const current = grouped.get(key);
    if (!current || confidenceRank(subscription.confidence) > confidenceRank(current.confidence) || subscription.amount > current.amount) {
      grouped.set(key, subscription);
    }
  }
  return [...grouped.values()].sort((a, b) => confidenceRank(b.confidence) - confidenceRank(a.confidence) || b.amount - a.amount);
}

// Trailing location noise on US card descriptors: a state/territory code
// (optionally after " - "), optionally followed by US/USA, or a bare US/USA —
// "… LOS GATOS CA", "… - NY", "SPOTIFY USA". Uppercase only, as banks export.
//
// Finding F20: the previous rule, /\s+[A-Z]{2,}(?:\s+US)?$/i, stripped ANY last
// word of 2+ letters: "APPLE MUSIC" → "Apple", "DISNEY PLUS" → "Disney",
// "ZZQX CLUB" → "Zzqx". Distinct subscriptions then merged into one group with
// an averaged amount, and groups whose amounts then differed were dropped.
const US_REGION_CODES =
  "AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY|DC|PR|VI|GU|AS|MP";
const trailingLocation = new RegExp(`\\s+(?:-\\s+)?(?:${US_REGION_CODES})(?:\\s+USA?)?$|\\s+USA?$`);

function cleanDescription(description: string): string {
  const cleaned = description
    .replace(/^(SQ \*|TST\*|PAYPAL \*|SP |APL\*)/i, "")
    .replace(/\.(com|net|org|io|ai|co)\b/gi, "")
    .replace(/\b(ending in|card|visa|mc|amex)\s*\d{4}\b/gi, "")
    .replace(/\b\d{4,}\b/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(trailingLocation, "")
    .trim();

  return titleCase(cleaned);
}

// F21: a strict UTC day. `Date.parse` kept "02/30/2026" as 2 March and read
// "01/05/2026" as local midnight, a day early once stored as UTC on a UTC+ device.
function parseDate(value: string | undefined, order?: DateOrder): Date | null {
  if (!value) return null;
  const parts = numericDate.exec(value.trim());
  if (!parts || !order) return parseDay(value);
  const year = parts[3]!.length === 2 ? "20" + parts[3] : parts[3];
  const [day, month] = order === "DMY" ? [parts[1], parts[2]] : [parts[2], parts[1]];
  return parseDay(`${year}-${month}-${day}`);
}

function parseMoney(value: string | undefined): number | null {
  const amountMinor = parseAmountMinor(value);
  return amountMinor === null ? null : amountMinor / 100;
}

function hasColumn(header: string[], name: string): boolean {
  return header.some((cell) => cell.toLowerCase().includes(name));
}

function firstColumn(header: string[], names: string[]): number {
  return header.findIndex((cell) => names.some((name) => cell.includes(name)));
}

function daysBetween(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / 86_400_000);
}

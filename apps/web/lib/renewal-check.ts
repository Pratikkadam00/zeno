// cspell:words VCALENDAR VEVENT PRODID CALSCALE DTSTAMP DTSTART DTEND (iCalendar, RFC 5545)
// C06: the renewal exercise behind /preview/renewal-check. Pure and local:
// every figure is computed in the browser from FICTIONAL sample data, nothing
// is fetched or sent, and no amount, service or project name is ever put in a
// URL, the calendar event or an error.

/** The two headings compared in preview: same layout, same CTA. */
export const HEADINGS = {
  a: "See what renews next and who bills you.",
  b: "The project ended. What’s still renewing?"
} as const;
export type HeadingVariant = keyof typeof HEADINGS;

export type Currency = "USD" | "INR";
export type BillingRoute = "provider" | "apple" | "google_play" | "unsure";

export type SampleTool = {
  id: "design" | "storage";
  /** Fictional, generic names: never a real brand. */
  name: string;
  amountMinor: number;
  currency: Currency;
  cycle: "monthly" | "annual";
  /** The renewal day, as month and day of the demo year. */
  month: number;
  day: number;
};

export const SAMPLE_PROJECT = { name: "Client website (sample)", month: 4, day: 10 } as const;

export const SAMPLE_TOOLS: readonly SampleTool[] = [
  { id: "design", name: "Design tool (sample)", amountMinor: 2000, currency: "USD", cycle: "monthly", month: 4, day: 14 },
  { id: "storage", name: "File storage (sample)", amountMinor: 120000, currency: "INR", cycle: "annual", month: 4, day: 14 }
];

/** A calendar day; months are 1-12. Plain numbers, so no time zone can move it. */
export type Day = { year: number; month: number; day: number };

/**
 * The demo's year: the first year whose project end (10 April) is still ahead
 * of the visitor's local today, so the sample is always in the future.
 */
export function demoYear(now: Date): number {
  const year = now.getFullYear();
  const todayKey = (now.getMonth() + 1) * 100 + now.getDate();
  return todayKey < SAMPLE_PROJECT.month * 100 + SAMPLE_PROJECT.day ? year : year + 1;
}

/** Whole days from one calendar day to another (UTC arithmetic on the labels: no DST drift). */
export function daysBetween(from: Day, to: Day): number {
  return Math.round((Date.UTC(to.year, to.month - 1, to.day) - Date.UTC(from.year, from.month - 1, from.day)) / 86_400_000);
}

/** "14 April 2027": the day as written, never shifted by a time zone. */
export function formatDay(d: Day): string {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })
    .format(new Date(Date.UTC(d.year, d.month - 1, d.day)));
}

export function formatMoney(amountMinor: number, currency: Currency): string {
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency }).format(amountMinor / 100);
}

/**
 * The monthly equivalent: an AVERAGE for comparison, not a charge. Rounded
 * half up to the minor unit (₹1,200 a year is ₹100.00 a month).
 */
export function monthlyEquivalentMinor(tool: SampleTool): number {
  return tool.cycle === "monthly" ? tool.amountMinor : Math.round(tool.amountMinor / 12);
}

export type RenewalCheck = {
  projectEnd: Day;
  renewals: { tool: SampleTool; on: Day; daysAfterProjectEnd: number }[];
  /** Cash due on each renewal day, kept per currency: never added across currencies. */
  dueByCurrency: { currency: Currency; amountMinor: number }[];
};

export function buildRenewalCheck(now: Date): RenewalCheck {
  const year = demoYear(now);
  const projectEnd: Day = { year, month: SAMPLE_PROJECT.month, day: SAMPLE_PROJECT.day };
  const renewals = SAMPLE_TOOLS.map((tool) => {
    const on: Day = { year, month: tool.month, day: tool.day };
    return { tool, on, daysAfterProjectEnd: daysBetween(projectEnd, on) };
  });
  const totals = new Map<Currency, number>();
  for (const { tool } of renewals) totals.set(tool.currency, (totals.get(tool.currency) ?? 0) + tool.amountMinor);
  return {
    projectEnd,
    renewals,
    dueByCurrency: [...totals].map(([currency, amountMinor]) => ({ currency, amountMinor }))
  };
}

export const ROUTE_LABELS: Record<BillingRoute, string> = {
  provider: "The provider",
  apple: "Apple",
  google_play: "Google Play",
  unsure: "Unsure"
};

/** What to do before the renewal, for each way a plan can be billed. */
export const ROUTE_ANSWERS: Record<BillingRoute, { title: string; steps: string[] }> = {
  provider: {
    title: "Cancel in the provider's own account",
    steps: [
      "Sign in on the provider's website and open its billing or subscription settings.",
      "Turn off renewal or cancel before the renewal day, and keep the confirmation email.",
      "After the renewal day, check your statement for a new charge."
    ]
  },
  apple: {
    title: "Turn it off in your Apple subscriptions",
    steps: [
      "On an iPhone or iPad: Settings, your name, then Subscriptions.",
      "Choose the plan and cancel it. The provider's website can't stop a plan Apple bills.",
      "Check the date Apple shows for when access ends."
    ]
  },
  google_play: {
    title: "Cancel it in Google Play",
    steps: [
      "In the Play Store app: your profile, Payments & subscriptions, then Subscriptions.",
      "Choose the plan and cancel it. Uninstalling the app doesn't cancel it.",
      "Check the date Google Play shows for when access ends."
    ]
  },
  unsure: {
    title: "First find out who bills you",
    steps: [
      "Find the receipt for the last charge: its sender is Apple, Google Play or the provider itself.",
      "No receipt? The line on your card statement usually names who took the money.",
      "Then come back and choose that route here."
    ]
  }
};

/** RFC 5545 TEXT escaping: backslash first, then ; , and newlines. */
export function escapeIcsText(text: string): string {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

const pad = (n: number, width = 2) => String(n).padStart(width, "0");
const icsDate = (d: Day) => `${pad(d.year, 4)}${pad(d.month)}${pad(d.day)}`;

/**
 * One all-day event on the given local day, with a NEUTRAL title and no
 * amounts, names or project details. All-day (VALUE=DATE) so no time zone can
 * move it to another day. Lines end in CRLF, as the standard requires.
 */
export function buildReminderIcs(on: Day, now: Date, uid: string): string {
  const next = new Date(Date.UTC(on.year, on.month - 1, on.day + 1));
  const end: Day = { year: next.getUTCFullYear(), month: next.getUTCMonth() + 1, day: next.getUTCDate() };
  const stamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Zeno//Renewal check preview//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    `UID:${uid}`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${icsDate(on)}`,
    `DTEND;VALUE=DATE:${icsDate(end)}`,
    `SUMMARY:${escapeIcsText("Check what renews next")}`,
    `DESCRIPTION:${escapeIcsText("Before your plans renew, decide what to keep. Cancel the rest where they are billed.")}`,
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
    "END:VCALENDAR",
    ""
  ].join("\r\n");
}

/** The reminder day: the project's last day, so there is time to act before the renewals. */
export function reminderDay(check: RenewalCheck): Day {
  return check.projectEnd;
}

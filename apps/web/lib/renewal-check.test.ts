// cspell:words VCALENDAR VEVENT PRODID CALSCALE DTSTAMP DTSTART DTEND (iCalendar, RFC 5545)
import { describe, expect, it } from "vitest";
import {
  HEADINGS,
  ROUTE_ANSWERS,
  SAMPLE_TOOLS,
  buildReminderIcs,
  buildRenewalCheck,
  daysBetween,
  demoYear,
  escapeIcsText,
  formatDay,
  formatMoney,
  monthlyEquivalentMinor,
  reminderDay
} from "./renewal-check";

const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h);

describe("C06 renewal check: the brief's sample, worked out", () => {
  it("project ends 10 April, both plans renew 14 April: a four-day gap, in a future year", () => {
    const check = buildRenewalCheck(local(2026, 12, 21));
    expect(check.projectEnd).toEqual({ year: 2027, month: 4, day: 10 });
    expect(check.renewals.map((r) => [r.tool.id, r.on, r.daysAfterProjectEnd])).toEqual([
      ["design", { year: 2027, month: 4, day: 14 }, 4],
      ["storage", { year: 2027, month: 4, day: 14 }, 4]
    ]);
    expect(formatDay(check.projectEnd)).toBe("10 April 2027");
  });

  it("cash due is kept per currency, never added across them", () => {
    const { dueByCurrency } = buildRenewalCheck(local(2026, 12, 21));
    expect(dueByCurrency).toEqual([{ currency: "USD", amountMinor: 2000 }, { currency: "INR", amountMinor: 120000 }]);
    expect(dueByCurrency.map((d) => formatMoney(d.amountMinor, d.currency))).toEqual(["$20.00", "₹1,200.00"]);
  });

  it("monthly equivalents: $20 is the charge itself; ₹1,200 a year averages ₹100 a month", () => {
    expect(SAMPLE_TOOLS.map((t) => formatMoney(monthlyEquivalentMinor(t), t.currency))).toEqual(["$20.00", "₹100.00"]);
    expect(monthlyEquivalentMinor({ ...SAMPLE_TOOLS[1]!, amountMinor: 100 })).toBe(8); // 8.33 rounds to 8
  });

  it("the sample names are fictional and generic", () => {
    for (const tool of SAMPLE_TOOLS) expect(tool.name).toMatch(/\(sample\)$/);
  });
});

describe("C06 date boundaries", () => {
  it("the demo year moves on once 10 April has come, in the visitor's local day", () => {
    expect(demoYear(local(2027, 4, 9, 23))).toBe(2027);
    expect(demoYear(local(2027, 4, 10, 0))).toBe(2028);
    expect(demoYear(local(2027, 1, 1, 0))).toBe(2027);
    expect(demoYear(local(2026, 12, 31, 23))).toBe(2027);
  });

  it("whole days between calendar days ignore clocks and daylight saving, across months and leap days", () => {
    expect(daysBetween({ year: 2027, month: 4, day: 10 }, { year: 2027, month: 4, day: 14 })).toBe(4);
    expect(daysBetween({ year: 2028, month: 2, day: 28 }, { year: 2028, month: 3, day: 1 })).toBe(2);
    expect(daysBetween({ year: 2027, month: 3, day: 27 }, { year: 2027, month: 3, day: 29 })).toBe(2);
  });
});

describe("C06 calendar reminder", () => {
  const check = buildRenewalCheck(local(2026, 12, 21));
  const ics = buildReminderIcs(reminderDay(check), new Date("2026-12-21T07:30:00.000Z"), "abc@renewal-check.zeno");

  it("is exactly one all-day event on the local day the project ends, with CRLF lines", () => {
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain("\r\nDTSTART;VALUE=DATE:20270410\r\n");
    expect(ics).toContain("\r\nDTEND;VALUE=DATE:20270411\r\n");
    expect(ics).toContain("\r\nDTSTAMP:20261221T073000Z\r\n");
    expect(ics.split("\r\n").every((line) => !line.includes("\n"))).toBe(true);
  });

  it("has a neutral title and holds no amounts, plan names or project details", () => {
    expect(ics).toContain("SUMMARY:Check what renews next");
    for (const secret of ["$", "₹", "20.00", "1,200", "1\\,200", "Design tool", "File storage", "Client website", "sample"]) {
      expect(ics).not.toContain(secret);
    }
  });

  it("an event ending on the last day of a month or year ends the next day", () => {
    expect(buildReminderIcs({ year: 2027, month: 12, day: 31 }, new Date(0), "u")).toContain("DTEND;VALUE=DATE:20280101");
  });

  it("escapes text as the standard requires: backslash, semicolon, comma and newlines", () => {
    expect(escapeIcsText("a\\b;c,d\ne\r\nf")).toBe("a\\\\b\\;c\\,d\\ne\\nf");
    expect(ics).toContain("DESCRIPTION:Before your plans renew\\, decide what to keep. Cancel the rest where they are billed.");
  });
});

describe("C06 answers and headings", () => {
  it("every route, including Unsure, gives steps to act on", () => {
    for (const answer of Object.values(ROUTE_ANSWERS)) expect(answer.steps.length).toBeGreaterThanOrEqual(3);
    expect(ROUTE_ANSWERS.unsure.title).toBe("First find out who bills you");
  });

  it("the two headings are the brief's, word for word", () => {
    expect(HEADINGS).toEqual({ a: "See what renews next and who bills you.", b: "The project ended. What’s still renewing?" });
  });
});

import { describe, expect, it } from "vitest";
import {
  MAX_AMOUNT_MINOR, amountTextToMinor, canPrefillCatalogPrice, catalogPrice, dayFromToday, dayMonthsFromToday, daysUntil, formatDayInput,
  minorToAmountText, parseRenewalDay
} from "./manual-entry";

/**
 * C01: what a hand-written subscription may contain. The defect these rules
 * replace: 499 typed under an INR home currency was saved as USD 499 renewing
 * in 30 days, neither of which the person chose.
 */
describe("amountTextToMinor", () => {
  it("reads the text exactly, with no floating point in between", () => {
    expect(amountTextToMinor("499")).toBe(49_900);
    expect(amountTextToMinor("20")).toBe(2_000);
    expect(amountTextToMinor("1.15")).toBe(115); // Number("1.15") * 100 is 114.99999999999999
    expect(amountTextToMinor("19.99")).toBe(1_999);
    expect(amountTextToMinor("0.07")).toBe(7);
    expect(amountTextToMinor("9.")).toBe(900);
    expect(amountTextToMinor("9.5")).toBe(950);
    expect(amountTextToMinor(" 12.30 ")).toBe(1_230);
  });

  it("ignores leading zeroes", () => {
    expect(amountTextToMinor("007.50")).toBe(750);
    expect(amountTextToMinor("0499")).toBe(49_900);
  });

  it("refuses anything that is not a price a person typed on purpose", () => {
    for (const bad of ["", " ", "0", "0.00", "000", "-5", "1,99", "9.99.9", "1e3", "abc", "12.345", ".5", "₹499", "$20", "4 99"]) {
      expect(amountTextToMinor(bad), JSON.stringify(bad)).toBeNull();
    }
  });

  it("has a ceiling, exactly", () => {
    expect(amountTextToMinor("10000000")).toBe(MAX_AMOUNT_MINOR);
    expect(amountTextToMinor("10000000.01")).toBeNull();
    expect(amountTextToMinor("99999999999999999999")).toBeNull();
  });

  it("round-trips through the text the field shows", () => {
    for (const minor of [7, 115, 1_999, 49_900, 2_000, 120_000]) expect(amountTextToMinor(minorToAmountText(minor))).toBe(minor);
    expect(minorToAmountText(49_900)).toBe("499.00");
    expect(minorToAmountText(7)).toBe("0.07");
  });
});

describe("the catalogue's price is a dollar suggestion", () => {
  it("prefers the monthly price, falls back to the yearly one, and is absent when the catalogue has none", () => {
    expect(catalogPrice({ defaultMonthlyPrice: 15.49, defaultAnnualPrice: 150 })).toEqual({ amountMinor: 1_549, cycle: "monthly" });
    expect(catalogPrice({ defaultMonthlyPrice: null, defaultAnnualPrice: 99 })).toEqual({ amountMinor: 9_900, cycle: "annual" });
    expect(catalogPrice({})).toBeNull();
    expect(catalogPrice({ defaultMonthlyPrice: 0 })).toBeNull();
  });

  it("is filled in only for someone entering dollars: 15.49 is not ₹15.49", () => {
    expect(canPrefillCatalogPrice("USD")).toBe(true);
    for (const other of ["INR", "EUR", "GBP", "CAD", "AUD"] as const) expect(canPrefillCatalogPrice(other)).toBe(false);
  });
});

describe("parseRenewalDay", () => {
  // Noon local time on 20 Dec 2026, so "today" is that day in any timezone the tests run in.
  const now = new Date(2026, 11, 20, 12);

  it("a missing date is missing: nothing is assumed", () => {
    expect(parseRenewalDay("", now)).toEqual({ ok: false, problem: "missing" });
    expect(parseRenewalDay("   ", now)).toEqual({ ok: false, problem: "missing" });
  });

  it("today, tomorrow and a renewal months away are all accepted, stored as that UTC day", () => {
    expect(parseRenewalDay("2026-12-20", now)).toEqual({ ok: true, iso: "2026-12-20T00:00:00.000Z" });
    expect(parseRenewalDay("2026-12-21", now)).toEqual({ ok: true, iso: "2026-12-21T00:00:00.000Z" });
    expect(parseRenewalDay("2027-08-01", now)).toEqual({ ok: true, iso: "2027-08-01T00:00:00.000Z" });
  });

  it("yesterday is not the next renewal", () => {
    expect(parseRenewalDay("2026-12-19", now)).toEqual({ ok: false, problem: "in_the_past" });
  });

  it("only a real calendar day in YYYY-MM-DD", () => {
    for (const bad of ["2027-02-30", "2027-13-01", "20-12-2026", "2026/12/25", "tomorrow", "2026-12-2"]) {
      expect(parseRenewalDay(bad, now), bad).toEqual({ ok: false, problem: "not_a_date" });
    }
  });
});

describe("date shortcuts", () => {
  const now = new Date(2026, 11, 20, 12);

  it("count from the person's own today", () => {
    expect(dayFromToday(0, now)).toBe("2026-12-20");
    expect(dayFromToday(1, now)).toBe("2026-12-21");
    expect(dayFromToday(7, now)).toBe("2026-12-27");
    expect(dayFromToday(12, now)).toBe("2027-01-01");
  });

  it("a month or a year on is the same day of the month, or its last day when there is none", () => {
    expect(dayMonthsFromToday(1, now)).toBe("2027-01-20");
    expect(dayMonthsFromToday(12, now)).toBe("2027-12-20");
    expect(dayMonthsFromToday(1, new Date(2027, 0, 31, 12))).toBe("2027-02-28");
    expect(dayMonthsFromToday(12, new Date(2028, 1, 29, 12))).toBe("2029-02-28");
  });

  it("daysUntil is whole days, 0 for today", () => {
    expect(daysUntil("2026-12-20", now)).toBe(0);
    expect(daysUntil("2026-12-21", now)).toBe(1);
    expect(daysUntil("2027-12-20", now)).toBe(365);
  });

  it("late at night the day is still the person's day, not UTC's", () => {
    const lateEvening = new Date(2026, 11, 20, 23, 30);
    expect(dayFromToday(0, lateEvening)).toBe("2026-12-20");
    expect(parseRenewalDay("2026-12-20", lateEvening).ok).toBe(true);
  });
});

describe("formatDayInput: the date field puts the dashes in", () => {
  it("formats digits as they are typed", () => {
    expect(formatDayInput("")).toBe("");
    expect(formatDayInput("2")).toBe("2");
    expect(formatDayInput("2027")).toBe("2027");
    expect(formatDayInput("20270")).toBe("2027-0");
    expect(formatDayInput("202704")).toBe("2027-04");
    expect(formatDayInput("2027041")).toBe("2027-04-1");
    expect(formatDayInput("20270414")).toBe("2027-04-14");
  });

  it("ignores dashes, spaces and anything else, and stops at eight digits", () => {
    expect(formatDayInput("2027-04-14")).toBe("2027-04-14");
    expect(formatDayInput("2027 04 14")).toBe("2027-04-14");
    expect(formatDayInput("2027/04/14abc")).toBe("2027-04-14");
    expect(formatDayInput("202704149999")).toBe("2027-04-14");
  });

  it("deleting back across a dash works: the dash goes with the digit after it", () => {
    expect(formatDayInput("2027-04-")).toBe("2027-04");
    expect(formatDayInput("2027-")).toBe("2027");
  });
});

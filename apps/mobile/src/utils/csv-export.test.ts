import { describe, expect, it } from "vitest";
import type { Subscription } from "@zeno/shared";
import { clientExport, csvSafeCell } from "./csv-export";

describe("csvSafeCell", () => {
  it("passes ordinary merchant names through unchanged (just CSV-quoted)", () => {
    expect(csvSafeCell("Netflix")).toBe('"Netflix"');
    expect(csvSafeCell("Adobe Creative Cloud")).toBe('"Adobe Creative Cloud"');
  });

  it("escapes embedded double quotes", () => {
    expect(csvSafeCell('Bob\'s "Streaming" Co')).toBe('"Bob\'s ""Streaming"" Co"');
  });

  // Concrete CSV/formula-injection payloads a bank-statement CSV or billing
  // email could carry through discovery parsing verbatim (csvParser.ts /
  // emailScanner.ts do not sanitize leading formula characters).
  it("neutralizes a leading '=' formula payload", () => {
    const result = csvSafeCell('=HYPERLINK("http://evil.example","x")');
    expect(result.startsWith("\"'=")).toBe(true);
    expect(result).not.toMatch(/^"=/);
  });

  it("neutralizes a leading '+' / '-' / '@' formula trigger", () => {
    expect(csvSafeCell("+1+1")).toBe('"\'+1+1"');
    expect(csvSafeCell("-2+3")).toBe('"\'-2+3"');
    expect(csvSafeCell("@SUM(1,2)")).toBe('"\'@SUM(1,2)"');
  });

  it("neutralizes a leading tab or carriage return", () => {
    expect(csvSafeCell("\t=cmd|calc")).toBe('"\'\t=cmd|calc"');
    expect(csvSafeCell("\r=cmd|calc")).toBe('"\'\r=cmd|calc"');
  });

  it("does not guard a value that merely contains '=' mid-string", () => {
    // Only a LEADING trigger character is a live formula in a spreadsheet cell.
    expect(csvSafeCell("Price=Fixed")).toBe('"Price=Fixed"');
  });
});

// C08: fictional cases. One client's export holds that client's plans only.
describe("clientExport", () => {
  const plan = (over: Partial<Subscription>): Subscription => ({
    id: "p", createdAt: "2027-01-01T00:00:00.000Z", updatedAt: "2027-01-01T00:00:00.000Z", version: 1,
    name: "Design tool (sample)", category: "productivity", price: { amountMinor: 2000, currency: "USD" },
    billingCycle: "monthly", nextRenewalDate: "2027-04-14T00:00:00.000Z", status: "active",
    ownerProfileId: "profile_local", source: "manual", ...over
  });
  const a = { client: "Client A (sample)", endDate: "2027-04-10", reimbursable: true };
  const b = { client: "Client B (sample)", reimbursable: false };
  const all = [
    plan({ id: "1", project: a, notes: "login is shared with Sam; card ends 4242" }),
    plan({ id: "2", name: "File storage (sample)", price: { amountMinor: 120_000, currency: "INR" }, billingCycle: "annual", project: a }),
    plan({ id: "3", name: "Other client's tool", project: b }),
    plan({ id: "4", name: "Personal music plan" }),
    plan({ id: "5", name: "Paused tool (sample)", status: "paused", project: a })
  ];

  it("holds only the chosen client's plans: no other client, no personal plan", () => {
    const { count, csv } = clientExport(all, "Client A (sample)");
    expect(count).toBe(3);
    expect(csv.split("\n")).toHaveLength(4);
    expect(csv).not.toMatch(/Other client|Client B|Personal music/);
  });

  it("leaves out private notes, ids and where the plan was found", () => {
    const { csv } = clientExport(all, "Client A (sample)");
    expect(csv).not.toMatch(/login is shared|4242|profile_local|manual/);
    expect(csv.split("\n")[0]).toBe("client,service,amount,currency,billingCycle,nextRenewalDate,status,projectEnd,reimbursable");
  });

  it("keeps each plan's own currency and amount, with its status (a paused plan says paused)", () => {
    const lines = clientExport(all, "Client A (sample)").csv.split("\n");
    expect(lines[1]).toBe('"Client A (sample)","Design tool (sample)",20.00,USD,monthly,2027-04-14,active,2027-04-10,yes');
    expect(lines[2]).toBe('"Client A (sample)","File storage (sample)",1200.00,INR,annual,2027-04-14,active,2027-04-10,yes');
    expect(lines[3]).toContain(",paused,");
  });

  it("a client or tool name that looks like a formula is exported as text", () => {
    const risky = { client: "=HYPERLINK(\"http://evil.example\",\"x\")", reimbursable: false };
    const { csv } = clientExport([plan({ name: "+SUM(A1:A9)", project: risky }), plan({ id: "q", name: "@cmd", project: risky })], risky.client);
    for (const line of csv.split("\n").slice(1)) {
      expect(line.startsWith(`"'=HYPERLINK(`)).toBe(true);
      expect(line).toMatch(/,"'(\+SUM\(A1:A9\)|@cmd)",/);
    }
  });

  it("a plan with no renewal date or project end exports empty cells, never a guessed date", () => {
    const { csv } = clientExport([plan({ nextRenewalDate: undefined, project: b })], b.client);
    expect(csv.split("\n")[1]).toBe('"Client B (sample)","Design tool (sample)",20.00,USD,monthly,,active,,no');
  });

  it("matches the client tag exactly: a longer or differently cased name is another client", () => {
    const similar = [plan({ project: { client: "Client A (sample) Ltd", reimbursable: false } }), plan({ id: "z", project: { client: "client a (sample)", reimbursable: false } })];
    expect(clientExport(similar, "Client A (sample)").count).toBe(0);
  });

  it("with no client there is nothing to export, even when untagged plans exist", () => {
    expect(clientExport(all, "")).toEqual({ count: 0, csv: "client,service,amount,currency,billingCycle,nextRenewalDate,status,projectEnd,reimbursable" });
  });

  it("the reimbursable column repeats the flag as set: it is not a record that anything was reimbursed", () => {
    const { csv } = clientExport([plan({ project: { client: "C", reimbursable: false } })], "C");
    expect(csv.split("\n")[1]!.endsWith(",no")).toBe(true);
    expect(csv).not.toMatch(/reimbursed|paid back/i);
  });
});

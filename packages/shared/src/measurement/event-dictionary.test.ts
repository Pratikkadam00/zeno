import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  PRODUCT_EVENTS,
  PROPOSED_CONTEXT_FIELDS,
  RELEASE_PATTERN,
  acceptedProductEventLabels,
  checkProductEvent,
  createProductEventOutbox,
  type ProductEventDefinition
} from "./event-dictionary";

const definitions = Object.entries(PRODUCT_EVENTS) as [string, ProductEventDefinition][];

describe("the dictionary", () => {
  it("every event says what it counts and what it does not establish", () => {
    for (const [name, definition] of definitions) {
      expect([name, definition.counts.length > 20, definition.doesNotEstablish.length > 20]).toEqual([name, true, true]);
    }
  });

  it("names and labels are short fixed words: nothing a person typed can be one", () => {
    const word = /^[a-z][a-z0-9_]{1,39}$/;
    for (const [name, definition] of definitions) {
      expect([name, word.test(name)]).toEqual([name, true]);
      expect([name, definition.labels.filter((label) => !word.test(label))]).toEqual([name, []]);
      expect([name, new Set(definition.labels).size]).toEqual([name, definition.labels.length]);
      expect(definition.labels.length).toBeLessThanOrEqual(12);
    }
  });

  it("no event or label names a service, an amount, a date, an email, a client, a note or a URL", () => {
    const words = definitions.flatMap(([name, definition]) => [name, ...definition.labels]).join(" ");
    expect(words).not.toMatch(/netflix|spotify|price|amount|currency|date|email_address|client|note|url|name|device_id|account|session|user_id/);
  });

  it("what is collected today is exactly four events, plus one accepted from old builds", () => {
    const by = (status: string) => definitions.filter(([, d]) => d.status === status).map(([name]) => name).sort();
    expect(by("collected")).toEqual(["free_cap_hit", "import_completed", "paywall_access_activated", "share_card_generated"]);
    expect(by("legacy")).toEqual(["paywall_purchase_completed"]);
    expect(Object.keys(acceptedProductEventLabels()).sort()).toEqual([...by("collected"), ...by("legacy")].sort());
  });

  it("keeps the distinctions the counts are easy to misread across", () => {
    expect(PRODUCT_EVENTS.reminders_choice.labels).toContain("declined");
    expect(PRODUCT_EVENTS.reminder_setup_failed.labels).not.toContain("declined");
    expect(PRODUCT_EVENTS.reminder_scheduled.doesNotEstablish).toMatch(/not a delivered reminder/);
    expect(PRODUCT_EVENTS.share_card_generated.doesNotEstablish).toMatch(/not a referral/);
    expect(PRODUCT_EVENTS.paywall_access_activated.doesNotEstablish).toMatch(/money was collected/);
  });

  it("proposed context fields are short fixed lists, and a release is a plain version number", () => {
    expect(PROPOSED_CONTEXT_FIELDS.platform).toEqual(["android", "ios", "web"]);
    expect(PROPOSED_CONTEXT_FIELDS.channel).toContain("unknown");
    for (const ok of ["1.0.0", "12.3.45"]) expect([ok, RELEASE_PATTERN.test(ok)]).toEqual([ok, true]);
    for (const bad of ["1.0", "1.0.0-beta", "v1.0.0", "1.0.0 (Pixel 9)", "1.0.0?u=sam@example.com", ""]) expect([bad, RELEASE_PATTERN.test(bad)]).toEqual([bad, false]);
  });
});

describe("checkProductEvent: a strict allowlist", () => {
  it("accepts an event with one of its labels, or with none when it takes none", () => {
    expect(checkProductEvent({ event: "import_completed", label: "csv" })).toEqual({ ok: true, event: "import_completed", label: "csv" });
    expect(checkProductEvent({ event: "free_cap_hit" })).toEqual({ ok: true, event: "free_cap_hit" });
  });

  it.each([
    ["an unsupported label", { event: "import_completed", label: "pdf" }, "unsupported_label"],
    ["a service name as a label", { event: "import_completed", label: "Netflix" }, "unsupported_label"],
    ["a label that is not text", { event: "import_completed", label: 3 }, "unsupported_label"],
    ["a label that is a list", { event: "import_completed", label: ["csv"] }, "unsupported_label"],
    ["a missing label", { event: "import_completed" }, "label_required"],
    ["a label where none is taken", { event: "free_cap_hit", label: "dashboard" }, "label_not_allowed"],
    ["an unknown event", { event: "screen_viewed" }, "unknown_event"],
    ["an inherited name", { event: "toString" }, "unknown_event"],
    ["__proto__", { event: "__proto__" }, "unknown_event"],
    ["an event that is not text", { event: 7 }, "unknown_event"],
    ["an extra field", { event: "free_cap_hit", price: 499 }, "unknown_field"],
    ["a device id", { event: "free_cap_hit", deviceId: "abc" }, "unknown_field"],
    ["an email", { event: "free_cap_hit", email: "sam@example.com" }, "unknown_field"],
    ["a proposed context field, not yet reviewed", { event: "free_cap_hit", platform: "android" }, "unknown_field"],
    ["a list", ["free_cap_hit"], "not_an_object"],
    ["text", "free_cap_hit", "not_an_object"],
    ["nothing", null, "not_an_object"]
  ])("refuses %s", (_what, input, problem) => {
    expect(checkProductEvent(input)).toEqual({ ok: false, problem });
  });

  it("refuses every proposed event until it is moved to collected, and legacy unless asked for", () => {
    for (const [name, definition] of definitions.filter(([, d]) => d.status === "proposed")) {
      const input = definition.labels.length ? { event: name, label: definition.labels[0] } : { event: name };
      expect([name, checkProductEvent(input)]).toEqual([name, { ok: false, problem: "not_collected" }]);
    }
    const old = { event: "paywall_purchase_completed", label: "zeno_pro_monthly" };
    expect(checkProductEvent(old)).toEqual({ ok: false, problem: "not_collected" });
    expect(checkProductEvent(old, ["collected", "legacy"])).toMatchObject({ ok: true });
  });
});

describe("createProductEventOutbox", () => {
  const outbox = (over: Partial<Parameters<typeof createProductEventOutbox>[0]> = {}) => {
    const send = vi.fn();
    return { send, record: createProductEventOutbox({ enabled: () => true, send, ...over }) };
  };

  it("sends a checked event, with only its name and label", () => {
    const { send, record } = outbox();
    expect(record("import_completed", "email")).toBe("sent");
    expect(send).toHaveBeenCalledWith({ event: "import_completed", label: "email" });
    expect(record("free_cap_hit")).toBe("sent");
    expect(send).toHaveBeenLastCalledWith({ event: "free_cap_hit" });
  });

  it("duplicates: the same occurrence is sent once; the occurrence key itself never leaves", () => {
    const { send, record } = outbox();
    expect(record("import_completed", "csv", "import-1")).toBe("sent");
    expect(record("import_completed", "csv", "import-1")).toBe("duplicate");
    expect(record("import_completed", "csv", "import-2")).toBe("sent");
    expect(record("import_completed", "email", "import-1")).toBe("sent");
    expect(send).toHaveBeenCalledTimes(3);
    expect(JSON.stringify(send.mock.calls)).not.toContain("import-1");
  });

  it("an event with no label is deduplicated by occurrence too", () => {
    const { send, record } = outbox();
    expect(record("free_cap_hit", undefined, "add-screen-1")).toBe("sent");
    expect(record("free_cap_hit", undefined, "add-screen-1")).toBe("duplicate");
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("without an occurrence key each call is its own event (two imports are two imports)", () => {
    const { send, record } = outbox();
    record("free_cap_hit");
    record("free_cap_hit");
    expect(send).toHaveBeenCalledTimes(2);
  });

  it("disabled: nothing is sent, and nothing is remembered for later", () => {
    let on = false;
    const { send, record } = outbox({ enabled: () => on });
    expect(record("import_completed", "csv", "import-1")).toBe("disabled");
    expect(send).not.toHaveBeenCalled();
    on = true;
    expect(record("import_completed", "csv", "import-1")).toBe("sent");
  });

  it("unsupported labels and unknown or proposed events never reach the network", () => {
    const { send, record } = outbox();
    expect(record("import_completed", "pdf")).toBe("refused");
    expect(record("free_cap_hit", "dashboard")).toBe("refused");
    expect(record("screen_viewed")).toBe("refused");
    expect(record("reminder_scheduled")).toBe("refused");
    expect(record("paywall_purchase_completed", "zeno_pro_monthly")).toBe("refused");
    expect(send).not.toHaveBeenCalled();
  });

  it("network loss: a rejected send is swallowed, with no unhandled rejection", async () => {
    const unhandled = vi.fn();
    process.on("unhandledRejection", unhandled);
    const { record } = outbox({ send: () => Promise.reject(new Error("offline")) });
    expect(record("free_cap_hit")).toBe("sent");
    await new Promise((resolve) => setTimeout(resolve, 20));
    process.off("unhandledRejection", unhandled);
    expect(unhandled).not.toHaveBeenCalled();
  });

  it("a send or a switch that throws never reaches the caller", () => {
    const thrower = outbox({ send: () => { throw new Error("no fetch"); } });
    expect(() => thrower.record("free_cap_hit")).not.toThrow();
    expect(thrower.record("free_cap_hit")).toBe("failed");
    const broken = outbox({ enabled: () => { throw new Error("settings unreadable"); } });
    expect(broken.record("free_cap_hit")).toBe("failed");
    expect(broken.send).not.toHaveBeenCalled();
  });
});

describe("docs/MEASUREMENT.md", () => {
  const doc = readFileSync(resolve(__dirname, "../../../../docs/MEASUREMENT.md"), "utf8");
  const section = (from: string, to: string) => doc.slice(doc.indexOf(from), doc.indexOf(to));

  it("lists every event with its labels, under the right heading, and nothing the dictionary lacks", () => {
    const where = { collected: section("## Collected today", "Accepted from old app builds"), legacy: section("Accepted from old app builds", "## Proposed, not collected"), proposed: section("## Proposed, not collected", "## Four distinctions") };
    for (const [name, definition] of definitions) {
      const row = where[definition.status].split("\n").find((line) => line.startsWith(`| \`${name}\` |`));
      expect([name, Boolean(row)]).toEqual([name, true]);
      for (const label of definition.labels) expect([name, label, row!.includes(`\`${label}\``)]).toEqual([name, label, true]);
      expect(row).toContain(definition.counts);
    }
    const documented = [...doc.matchAll(/^\| `(\w+)` \|/gm)].map((m) => m[1]).sort();
    expect(documented).toEqual(definitions.map(([name]) => name).sort());
  });

  it("says nothing new is collected, and that counts are events, not people", () => {
    expect(doc).toContain("Nothing new is collected by this change.");
    expect(doc).toContain("events, not people");
    expect(doc).toContain("verified positive production charges");
  });
});

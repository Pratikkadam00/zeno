// C07: the event dictionary. What Zeno may count, what each count means, and
// what it does NOT establish. It is the single list: the server's allowlist
// (apps/api/src/metrics.ts), the app's sender (apps/mobile/src/api/client.ts)
// and docs/MEASUREMENT.md are each tested against it.
//
// Rules, enforced by checkProductEvent and its tests:
//  - An event is a name plus, where the dictionary gives choices, ONE label
//    from a fixed list. Nothing typed by a person, and nothing that names a
//    service, an amount, a date, an email, a client, a note or a URL, can be a
//    label: there is no free-text field to put it in.
//  - No device, install, session or account id. Counts cannot be joined to
//    each other, so they cannot say how many people did something, whether
//    the same person came back, or who paid. Questions about the same person
//    over time are answered from consented pilot records, never from these.
//  - "proposed" events are defined here so their meaning is agreed before any
//    collection. They are NOT sent: checkProductEvent refuses them until the
//    owner has reviewed the disclosure and moved them to "collected".

export type ProductEventStatus = "collected" | "legacy" | "proposed";

export type ProductEventDefinition = {
  status: ProductEventStatus;
  /** What one count means, in plain words. */
  counts: string;
  /** What the count must not be read as. */
  doesNotEstablish: string;
  /** The only labels accepted. Empty: the event takes no label. */
  labels: readonly string[];
};

export const PRODUCT_EVENTS = {
  import_completed: {
    status: "collected",
    counts: "An import finished and at least one plan was added, by source.",
    doesNotEstablish: "How many people imported, how many plans were added, or that the plans are correct.",
    labels: ["csv", "email"]
  },
  share_card_generated: {
    status: "collected",
    counts: "A share card was made on the device (the share sheet was opened).",
    doesNotEstablish: "That anything was sent, seen by anyone, or brought a new person. A share preview is not a referral.",
    labels: ["found_money", "wrapped_summary", "wrapped_total", "wrapped_most_expensive", "wrapped_top_category", "wrapped_busiest_month", "budget_streak"]
  },
  free_cap_hit: {
    status: "collected",
    counts: "The free plan's limit stopped an add or an import.",
    doesNotEstablish: "Intent to pay, or how many people reached the limit (one person can reach it many times).",
    labels: []
  },
  paywall_access_activated: {
    status: "collected",
    counts: "The store reported paid access as active on a device, by product.",
    doesNotEstablish: "That money was collected or kept. Sandbox purchases, trials, restores on a second device and later refunds all appear here. Paid reconciliation uses the stores' own records, separately.",
    labels: ["zeno_pro_monthly", "zeno_pro_annual", "zeno_pro_lifetime_v2", "zeno_family_monthly"]
  },
  // Sent only by builds older than the access-activated event. Accepted so
  // those builds are not refused; never added to paywall_access_activated.
  paywall_purchase_completed: {
    status: "legacy",
    counts: "An older build reported a finished checkout, by product.",
    doesNotEstablish: "Active access or collected money. Never summed with paywall_access_activated.",
    labels: ["zeno_pro_monthly", "zeno_pro_annual", "zeno_pro_lifetime_v2", "zeno_family_monthly"]
  },
  // ── Proposed. Defined, not collected. ──
  reminders_choice: {
    status: "proposed",
    counts: "A person answered the reminder question after saving a plan, by answer.",
    doesNotEstablish: "That a reminder was delivered. \"declined\" is a deliberate choice, not a failed setup.",
    labels: ["turned_on", "declined"]
  },
  reminder_setup_failed: {
    status: "proposed",
    counts: "Reminders were wanted but could not be set up, by cause.",
    doesNotEstablish: "A choice to go without reminders (that is reminders_choice: declined).",
    labels: ["os_permission_denied", "os_permission_blocked", "schedule_error"]
  },
  reminder_scheduled: {
    status: "proposed",
    counts: "The device accepted a reminder into its schedule.",
    doesNotEstablish: "That the reminder was shown, seen or acted on. A reminder scheduled is not a delivered reminder.",
    labels: []
  },
  manual_entry_saved: {
    status: "proposed",
    counts: "A plan was saved from the add screen, by how its service was chosen.",
    doesNotEstablish: "Which service, what it costs, or when it renews.",
    labels: ["catalogue", "custom"]
  },
  cancellation_marked: {
    status: "proposed",
    counts: "A person told Zeno they cancelled a plan.",
    doesNotEstablish: "That the provider cancelled it or that charges stopped.",
    labels: []
  }
} as const satisfies Record<string, ProductEventDefinition>;

export type ProductEventName = keyof typeof PRODUCT_EVENTS;

/** Context fields proposed for a later review. None is sent today. Each is a
 *  short fixed list (or, for the release, a plain version number), so none can
 *  carry a person's text or identify a device. */
export const PROPOSED_CONTEXT_FIELDS = {
  platform: ["android", "ios", "web"],
  channel: ["organic_search", "direct", "community", "referral", "unknown"]
} as const;
export const RELEASE_PATTERN = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;

export type ProductEventProblem =
  | "not_an_object"
  | "unknown_field"
  | "unknown_event"
  | "not_collected"
  | "label_required"
  | "label_not_allowed"
  | "unsupported_label";

export type CheckedProductEvent =
  | { ok: true; event: ProductEventName; label?: string }
  | { ok: false; problem: ProductEventProblem };

/** Strict: exactly `event` and, where the dictionary lists labels, one of
 *  them. Anything else (another field, another type, a proposed event) is
 *  refused, with the reason. */
export function checkProductEvent(input: unknown, accept: readonly ProductEventStatus[] = ["collected"]): CheckedProductEvent {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return { ok: false, problem: "not_an_object" };
  const record = input as Record<string, unknown>;
  if (Object.keys(record).some((key) => key !== "event" && key !== "label")) return { ok: false, problem: "unknown_field" };
  const { event, label } = record;
  if (typeof event !== "string" || !Object.hasOwn(PRODUCT_EVENTS, event)) return { ok: false, problem: "unknown_event" };
  const name = event as ProductEventName;
  const definition: ProductEventDefinition = PRODUCT_EVENTS[name];
  if (!accept.includes(definition.status)) return { ok: false, problem: "not_collected" };
  if (definition.labels.length === 0) {
    return label === undefined ? { ok: true, event: name } : { ok: false, problem: "label_not_allowed" };
  }
  if (label === undefined) return { ok: false, problem: "label_required" };
  if (typeof label !== "string" || !definition.labels.includes(label)) return { ok: false, problem: "unsupported_label" };
  return { ok: true, event: name, label };
}

/** The events a server may accept (collected, plus legacy from old builds),
 *  as name -> labels. */
export function acceptedProductEventLabels(): Record<string, readonly string[]> {
  return Object.fromEntries(
    Object.entries(PRODUCT_EVENTS)
      .filter(([, definition]) => definition.status !== "proposed")
      .map(([name, definition]) => [name, definition.labels])
  );
}

export type OutboxResult = "sent" | "duplicate" | "disabled" | "refused" | "failed";

/**
 * The one way an event leaves a device. It never throws and never rejects,
 * whatever `send` does: a metrics failure must not stop a save, a reminder, a
 * deletion or a purchase. When disabled it sends nothing. `occurrence` is a
 * local key for "this one thing that happened" (never sent): the same
 * occurrence is sent once per session, so a retried screen or a double tap is
 * not two counts.
 */
export function createProductEventOutbox(options: {
  enabled: () => boolean;
  send: (event: { event: ProductEventName; label?: string }) => unknown;
}) {
  const seen = new Set<string>();
  return function record(event: string, label?: string, occurrence?: string): OutboxResult {
    try {
      if (!options.enabled()) return "disabled";
      const checked = checkProductEvent(label === undefined ? { event } : { event, label });
      if (!checked.ok) return "refused";
      if (occurrence !== undefined) {
        const key = `${checked.event}|${checked.label ?? ""}|${occurrence}`;
        if (seen.has(key)) return "duplicate";
        seen.add(key);
      }
      const result = options.send(checked.label === undefined ? { event: checked.event } : { event: checked.event, label: checked.label });
      if (result && typeof (result as Promise<unknown>).then === "function") {
        void (result as Promise<unknown>).then(undefined, () => {});
      }
      return "sent";
    } catch {
      // `enabled` or `send` threw. The caller carries on either way.
      return "failed";
    }
  };
}

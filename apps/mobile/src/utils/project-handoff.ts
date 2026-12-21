import type { Subscription } from "@zeno/shared";

// C08: when a plan tagged to a client project needs a look at handoff.
// A candidate is an ACTIVE plan with a known project end and a known next
// renewal on or after it. Nothing here cancels, invoices or messages anyone:
// it only says there is something to review, and how to word it.
//
// Dates are compared as calendar days (YYYY-MM-DD), the form both are stored
// and shown in, so a renewal on the project's last day is "the same day", not
// "after" by a few hours of time zone.

export type HandoffReview =
  | { kind: "after"; days: number; message: string }
  | { kind: "same_day"; message: string };

const DAY_MS = 86_400_000;
const ISO_DAY = /^\d{4}-\d{2}-\d{2}/;

function dayNumber(value: string): number | null {
  const match = ISO_DAY.exec(value);
  if (!match) return null;
  const ms = Date.parse(`${match[0]}T00:00:00Z`);
  // 30 February parses as 2 March: only a day that reads back the same is real.
  if (Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== match[0]) return null;
  return Math.round(ms / DAY_MS);
}

export function projectHandoffReview(subscription: Pick<Subscription, "status" | "nextRenewalDate" | "project">): HandoffReview | null {
  // A paused or cancelled plan has no renewal to warn about; a plan with no
  // client, no end date or no renewal date has nothing to compare.
  if (subscription.status !== "active") return null;
  const end = subscription.project?.endDate ? dayNumber(subscription.project.endDate) : null;
  const renewal = subscription.nextRenewalDate ? dayNumber(subscription.nextRenewalDate) : null;
  if (end === null || renewal === null || renewal < end) return null;
  if (renewal === end) {
    return { kind: "same_day", message: "Next renewal is on the day the project ends. Check whether you still need it." };
  }
  return { kind: "after", days: renewal - end, message: "Next renewal falls after the project ends." };
}

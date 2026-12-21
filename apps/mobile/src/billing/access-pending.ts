import { openZenoDatabase, readAppMeta, writeAppMeta } from "../storage/database";

/**
 * C05: a store checkout that completed while Zeno's access did not arrive is
 * remembered on the phone. Until it is, the paywall offers Restore first and no
 * second checkout, even after it is closed and reopened (the "Access pending"
 * screen used to live only as long as the paywall stayed open, so reopening it
 * showed the buy buttons again: a second charge for one plan).
 */
export const ACCESS_PENDING_META_KEY = "billing.accessPending.v1";

export type PendingPlan = "pro" | "family";

export async function readAccessPending(): Promise<PendingPlan | null> {
  try {
    const value = await readAppMeta(await openZenoDatabase(), ACCESS_PENDING_META_KEY);
    return value === "pro" || value === "family" ? value : null;
  } catch {
    return null;
  }
}

export async function writeAccessPending(plan: PendingPlan | null): Promise<void> {
  try {
    await writeAppMeta(await openZenoDatabase(), ACCESS_PENDING_META_KEY, plan ?? "");
  } catch {
    // Best effort: the in-memory pending screen still shows this session.
  }
}

/** Whether the plan now held covers the one that was pending. */
export function pendingSatisfied(pending: PendingPlan, plan: "free" | "pro" | "family"): boolean {
  return pending === "family" ? plan === "family" : plan !== "free";
}

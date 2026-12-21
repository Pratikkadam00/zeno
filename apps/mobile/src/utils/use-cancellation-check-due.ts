import type { Subscription } from "@zeno/shared";
import { useEffect, useState } from "react";

// A due date invites a statement check. It never proves a cancellation.
function checkTime(subscription: Subscription) {
  const date = subscription.cancellationVerifyBy ?? subscription.nextRenewalDate;
  if (!date) return 0;
  const parsed = new Date(date);
  if (!Number.isFinite(parsed.getTime())) return 0;
  // Day labels use UTC midnight. Allow the whole local day to pass first.
  if (parsed.toISOString().endsWith("T00:00:00.000Z")) {
    return new Date(parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate() + 1).getTime();
  }
  return parsed.getTime();
}

export function useDueCancellationChecks(subscriptions: Subscription[]) {
  const [now, setNow] = useState(Date.now);
  const pending = subscriptions.filter(s => s.status === "pending");
  const dueAt = pending.reduce((next, sub) => {
    const time = checkTime(sub);
    return time > now ? Math.min(time, next) : next;
  }, Infinity);

  useEffect(() => {
    if (!Number.isFinite(dueAt) || dueAt <= now) return;
    // Recheck long waits in daily steps to stay below native timer limits.
    const delay = Math.max(0, Math.min(dueAt - new Date().getTime(), 86_400_000));
    const timer = setTimeout(() => setNow(new Date().getTime()), delay);
    return () => clearTimeout(timer);
  }, [dueAt, now]);

  return pending.filter(sub => checkTime(sub) <= now);
}

export function useCancellationCheckDue(subscription?: Subscription): boolean {
  return useDueCancellationChecks(subscription ? [subscription] : []).length > 0;
}

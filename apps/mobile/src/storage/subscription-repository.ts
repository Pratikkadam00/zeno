import type { PausedPeriod, Subscription } from "@zeno/shared";
import type { ZenoDatabase } from "./database";

type SubscriptionRow = {
  id: string;
  service_slug: string | null;
  name: string;
  category: Subscription["category"];
  amount_minor: number;
  currency: Subscription["price"]["currency"];
  billing_cycle: Subscription["billingCycle"];
  next_renewal_date: string | null;
  last_charged_date: string | null;
  billed_through: Subscription["billedThrough"] | null;
  status: Subscription["status"];
  owner_profile_id: string;
  value_rating: Subscription["valueRating"] | null;
  notes: string | null;
  client_tag: string | null;
  project_end: string | null;
  reimbursable: number | null;
  muted_until: string | null;
  cancellation_requested_at: string | null;
  cancellation_verify_by: string | null;
  paused_periods: string | null;
  source: Subscription["source"];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  device_id: string | null;
  version: number;
};

export async function listSubscriptions(db: ZenoDatabase): Promise<Subscription[]> {
  const rows = await db.getAllAsync<SubscriptionRow>("SELECT * FROM subscriptions WHERE deleted_at IS NULL ORDER BY next_renewal_date ASC, name ASC");
  return rows.map(mapRow);
}

export async function upsertSubscription(db: ZenoDatabase, subscription: Subscription): Promise<void> {
  await db.runAsync(
    `INSERT INTO subscriptions (
      id, service_slug, name, category, amount_minor, currency, billing_cycle, next_renewal_date,
      last_charged_date, billed_through, status, owner_profile_id, value_rating, notes, muted_until,
      cancellation_requested_at, cancellation_verify_by, paused_periods, source,
      created_at, updated_at, deleted_at, device_id, version, client_tag, project_end, reimbursable
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      service_slug = excluded.service_slug,
      name = excluded.name,
      category = excluded.category,
      amount_minor = excluded.amount_minor,
      currency = excluded.currency,
      billing_cycle = excluded.billing_cycle,
      next_renewal_date = excluded.next_renewal_date,
      last_charged_date = excluded.last_charged_date,
      billed_through = excluded.billed_through,
      status = excluded.status,
      owner_profile_id = excluded.owner_profile_id,
      value_rating = excluded.value_rating,
      notes = excluded.notes,
      muted_until = excluded.muted_until,
      cancellation_requested_at = excluded.cancellation_requested_at,
      cancellation_verify_by = excluded.cancellation_verify_by,
      paused_periods = excluded.paused_periods,
      source = excluded.source,
      updated_at = excluded.updated_at,
      deleted_at = excluded.deleted_at,
      client_tag = excluded.client_tag,
      project_end = excluded.project_end,
      reimbursable = excluded.reimbursable,
      version = excluded.version`,
    subscription.id,
    subscription.serviceSlug ?? null,
    subscription.name,
    subscription.category,
    subscription.price.amountMinor,
    subscription.price.currency,
    subscription.billingCycle,
    subscription.nextRenewalDate ?? null,
    subscription.lastChargedDate ?? null,
    subscription.billedThrough ?? null,
    subscription.status,
    subscription.ownerProfileId,
    subscription.valueRating ?? null,
    subscription.notes ?? null,
    subscription.mutedUntil ?? null,
    subscription.cancellationRequestedAt ?? null,
    subscription.cancellationVerifyBy ?? null,
    subscription.pausedPeriods ? JSON.stringify(subscription.pausedPeriods) : null,
    subscription.source,
    subscription.createdAt,
    subscription.updatedAt,
    subscription.deletedAt ?? null,
    subscription.deviceId ?? null,
    subscription.version,
    subscription.project?.client ?? null,
    subscription.project?.endDate ?? null,
    subscription.project ? Number(subscription.project.reimbursable) : null
  );
}

export async function softDeleteSubscription(db: ZenoDatabase, id: string): Promise<void> {
  await db.runAsync(
    "UPDATE subscriptions SET deleted_at = ?, updated_at = ?, version = version + 1 WHERE id = ?",
    new Date().toISOString(),
    new Date().toISOString(),
    id
  );
}

// Hard-delete every subscription row. Used by "Delete all data", which permanently
// removes records from the device rather than soft-deleting (which would leave
// rows behind that listSubscriptions already filters out).
export async function clearAllSubscriptions(db: ZenoDatabase): Promise<void> {
  await db.runAsync("DELETE FROM subscriptions");
}

function mapRow(row: SubscriptionRow): Subscription {
  return {
    id: row.id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? undefined,
    deviceId: row.device_id ?? undefined,
    version: row.version,
    serviceSlug: row.service_slug ?? undefined,
    name: row.name,
    category: row.category,
    price: {
      amountMinor: row.amount_minor,
      currency: row.currency
    },
    billingCycle: row.billing_cycle,
    nextRenewalDate: row.next_renewal_date ?? undefined,
    lastChargedDate: row.last_charged_date ?? undefined,
    billedThrough: row.billed_through ?? undefined,
    status: row.status,
    ownerProfileId: row.owner_profile_id,
    valueRating: row.value_rating ?? undefined,
    notes: row.notes ?? undefined,
    project: row.client_tag ? {
      client: row.client_tag, endDate: row.project_end ?? undefined, reimbursable: row.reimbursable === 1
    } : undefined,
    mutedUntil: row.muted_until ?? undefined,
    cancellationRequestedAt: row.cancellation_requested_at ?? undefined,
    cancellationVerifyBy: row.cancellation_verify_by ?? undefined,
    pausedPeriods: parsePausedPeriods(row.paused_periods),
    source: row.source
  };
}

// F163: rows are validated on read. Anything but a list of { from, to? }
// strings reads as no periods: the history then counts nothing it can't date.
function parsePausedPeriods(text: string | null): PausedPeriod[] | undefined {
  if (!text) return undefined;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return undefined;
  }
  if (!Array.isArray(value) || value.length === 0) return undefined;
  const periods: PausedPeriod[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return undefined;
    const { from, to } = item as { from?: unknown; to?: unknown };
    if (typeof from !== "string" || (to !== undefined && typeof to !== "string")) return undefined;
    periods.push(to === undefined ? { from } : { from, to });
  }
  return periods;
}

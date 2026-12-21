import * as SQLite from "expo-sqlite";
import { getOrCreateDatabaseKey } from "../security/secure-store";

export type ZenoDatabase = SQLite.SQLiteDatabase;

// Memoized so concurrent callers (budget-store and subscription-store each
// open on mount, independently, on cold start) share one open+migrate
// sequence instead of racing SQLite.openDatabaseAsync for the same file —
// two concurrent opens of a not-yet-existing "zeno.db" can otherwise race
// expo-sqlite's own parent-directory creation and fail with something like
// "Path already points to a non-normal file".
let dbPromise: Promise<ZenoDatabase> | null = null;

export function openZenoDatabase(): Promise<ZenoDatabase> {
  if (!dbPromise) {
    dbPromise = openZenoDatabaseInternal().catch((error: unknown) => {
      dbPromise = null; // let the next call retry instead of caching a failure forever
      throw error;
    });
  }
  return dbPromise;
}

async function openZenoDatabaseInternal(): Promise<ZenoDatabase> {
  const db = await SQLite.openDatabaseAsync("zeno.db");
  const key = await getOrCreateDatabaseKey();
  await db.execAsync(`PRAGMA key = '${key.replace(/'/g, "''")}';`);
  await runMigrations(db);
  return db;
}

export async function readAppMeta(db: ZenoDatabase, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_meta WHERE key = ?", key);
  return row?.value ?? null;
}

export async function writeAppMeta(db: ZenoDatabase, key: string, value: string): Promise<void> {
  await db.runAsync(
    "INSERT INTO app_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    key,
    value
  );
}

// Numbered migrations run once each, in order, gated on PRAGMA user_version.
// This replaces "run the whole CREATE-TABLE body on every open" (which silently
// ignores changed column definitions on upgrade) and gives future destructive/
// renaming changes a real, versioned path. v1 is the entire original body and is
// FULLY IDEMPOTENT (CREATE TABLE IF NOT EXISTS + table_info-checked column adds),
// so existing installs (user_version 0) re-run it once harmlessly, then advance.
const MIGRATIONS: { version: number; up: (db: ZenoDatabase) => Promise<void> }[] = [
  { version: 1, up: migrationV1 },
  { version: 2, up: migrationV2 },
  { version: 3, up: migrationV3 },
  { version: 4, up: migrationV4 }
];

async function migrationV3(db: ZenoDatabase): Promise<void> {
  const hasBiller = async () => (await db.getAllAsync<{ name: string }>("PRAGMA table_info(subscriptions)"))
    .some(column => column.name === "billed_through");
  if (await hasBiller()) return;
  try {
    await db.execAsync("ALTER TABLE subscriptions ADD COLUMN billed_through TEXT");
  } catch (error) {
    // A concurrent open may already have run this exact ALTER.
    if (!(error instanceof Error && /duplicate column name: billed_through/i.test(error.message)) && !(await hasBiller())) throw error;
  }
}

async function migrationV4(db: ZenoDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>("PRAGMA table_info(subscriptions)");
  for (const name of ["client_tag", "project_end", "reimbursable"]) {
    if (columns.some(column => column.name === name)) continue;
    try {
      await db.execAsync(`ALTER TABLE subscriptions ADD COLUMN ${name} ${name === "reimbursable" ? "INTEGER" : "TEXT"}`);
    } catch (error) {
      if (!(error instanceof Error && error.message.toLowerCase().includes("duplicate column name: " + name))) throw error;
    }
  }
}

export async function runMigrations(db: ZenoDatabase): Promise<void> {
  // WAL is a persisted connection/journal setting; harmless to set on every open.
  await db.execAsync("PRAGMA journal_mode = WAL;");
  const row = await db.getFirstAsync<{ user_version: number }>("PRAGMA user_version");
  const current = row?.user_version ?? 0;
  for (const migration of MIGRATIONS) {
    if (migration.version > current) {
      await migration.up(db);
      // user_version takes an integer literal, not a bound param; the value is a
      // trusted constant from MIGRATIONS, never user input.
      await db.execAsync(`PRAGMA user_version = ${migration.version}`);
    }
  }
}

// v2 (F163): when billing was paused and resumed, as JSON. Idempotent like v1's
// column adds, so two opens racing it don't crash.
async function migrationV2(db: ZenoDatabase): Promise<void> {
  const columns = await db.getAllAsync<{ name: string }>("PRAGMA table_info(subscriptions)");
  if (!columns.some((column) => column.name === "paused_periods")) {
    try { await db.execAsync("ALTER TABLE subscriptions ADD COLUMN paused_periods TEXT"); } catch { /* added concurrently */ }
  }
}

async function migrationV1(db: ZenoDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS user_profile (
      id TEXT PRIMARY KEY NOT NULL,
      display_name TEXT,
      email_hash TEXT,
      theme_preference TEXT NOT NULL,
      plan TEXT NOT NULL,
      biometric_required INTEGER NOT NULL,
      pin_enabled INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      version INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id TEXT PRIMARY KEY NOT NULL,
      service_slug TEXT,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      amount_minor INTEGER NOT NULL,
      currency TEXT NOT NULL,
      billing_cycle TEXT NOT NULL,
      next_renewal_date TEXT,
      last_charged_date TEXT,
      status TEXT NOT NULL,
      owner_profile_id TEXT NOT NULL,
      value_rating TEXT,
      notes TEXT,
      muted_until TEXT,
      cancellation_requested_at TEXT,
      cancellation_verify_by TEXT,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      device_id TEXT,
      version INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS renewal_events (
      id TEXT PRIMARY KEY NOT NULL,
      subscription_id TEXT NOT NULL,
      due_at TEXT NOT NULL,
      amount_minor INTEGER NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL,
      notification_types_json TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      version INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notification_preferences (
      id TEXT PRIMARY KEY NOT NULL,
      type TEXT NOT NULL UNIQUE,
      enabled INTEGER NOT NULL,
      digest_only INTEGER NOT NULL,
      quiet_hours_start TEXT,
      quiet_hours_end TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      version INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS import_batches (
      id TEXT PRIMARY KEY NOT NULL,
      source TEXT NOT NULL,
      status TEXT NOT NULL,
      detected_count INTEGER NOT NULL,
      confirmed_count INTEGER NOT NULL,
      raw_source_retained INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      version INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sync_outbox (
      id TEXT PRIMARY KEY NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      operation TEXT NOT NULL,
      encrypted_payload TEXT,
      vector_clock_json TEXT NOT NULL,
      sync_status TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      version INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY NOT NULL,
      actor TEXT NOT NULL,
      action TEXT NOT NULL,
      metadata_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      version INTEGER NOT NULL
    );
  `);

  // Idempotent column additions for databases created before the cancellation
  // verification lifecycle (CHANGE 4). CREATE TABLE IF NOT EXISTS won't add
  // columns to an existing table, so add them here if missing.
  const subscriptionColumns = await db.getAllAsync<{ name: string }>("PRAGMA table_info(subscriptions)");
  const columnNames = new Set(subscriptionColumns.map((column) => column.name));
  // try/catch so two concurrent DB opens (subscription + budget stores) racing the
  // same migration don't crash on a "duplicate column" error.
  if (!columnNames.has("cancellation_requested_at")) {
    try { await db.execAsync("ALTER TABLE subscriptions ADD COLUMN cancellation_requested_at TEXT"); } catch { /* added concurrently */ }
  }
  if (!columnNames.has("cancellation_verify_by")) {
    try { await db.execAsync("ALTER TABLE subscriptions ADD COLUMN cancellation_verify_by TEXT"); } catch { /* added concurrently */ }
  }
}

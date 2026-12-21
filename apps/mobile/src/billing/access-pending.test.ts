import { beforeEach, describe, expect, it, vi } from "vitest";

const meta = vi.hoisted(() => ({ store: new Map<string, string>(), fail: false }));
vi.mock("../storage/database", () => ({
  openZenoDatabase: vi.fn(async () => { if (meta.fail) throw new Error("database locked"); return {}; }),
  readAppMeta: vi.fn(async (_db: unknown, key: string) => meta.store.get(key) ?? null),
  writeAppMeta: vi.fn(async (_db: unknown, key: string, value: string) => { meta.store.set(key, value); })
}));

const { ACCESS_PENDING_META_KEY, pendingSatisfied, readAccessPending, writeAccessPending } = await import("./access-pending");

beforeEach(() => { meta.store.clear(); meta.fail = false; });

describe("a checkout that finished without access is remembered on the phone (C05)", () => {
  it("round-trips pro and family, and clearing leaves nothing pending", async () => {
    expect(await readAccessPending()).toBeNull();
    await writeAccessPending("pro");
    expect(await readAccessPending()).toBe("pro");
    await writeAccessPending("family");
    expect(await readAccessPending()).toBe("family");
    await writeAccessPending(null);
    expect(meta.store.get(ACCESS_PENDING_META_KEY)).toBe("");
    expect(await readAccessPending()).toBeNull();
  });

  it("an unknown stored value is not a pending purchase", async () => {
    meta.store.set(ACCESS_PENDING_META_KEY, "lifetime");
    expect(await readAccessPending()).toBeNull();
  });

  it("unreadable storage: nothing pending, and a failed write does not throw", async () => {
    meta.fail = true;
    expect(await readAccessPending()).toBeNull();
    await expect(writeAccessPending("pro")).resolves.toBeUndefined();
  });

  it("pendingSatisfied: Pro is covered by Pro or Family; Family only by Family; Free covers nothing", () => {
    expect(pendingSatisfied("pro", "pro")).toBe(true);
    expect(pendingSatisfied("pro", "family")).toBe(true);
    expect(pendingSatisfied("pro", "free")).toBe(false);
    expect(pendingSatisfied("family", "family")).toBe(true);
    expect(pendingSatisfied("family", "pro")).toBe(false);
    expect(pendingSatisfied("family", "free")).toBe(false);
  });
});

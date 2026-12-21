import { beforeEach, describe, expect, it, vi } from "vitest";

type Button = { text: string; style?: string; onPress?: () => void };
const rn = vi.hoisted(() => ({ alert: vi.fn(), openSettings: vi.fn(async () => {}) }));
const meta = vi.hoisted(() => ({ store: new Map<string, string>(), failRead: false, failWrite: false }));
const svc = vi.hoisted(() => ({ permission: "undetermined" as string, prepare: { ok: true } as { ok: boolean; reason?: string } }));

vi.mock("react-native", () => ({ Alert: { alert: rn.alert }, Linking: { openSettings: rn.openSettings } }));
vi.mock("../storage/database", () => ({
  openZenoDatabase: vi.fn(async () => ({})),
  readAppMeta: vi.fn(async (_db: unknown, key: string) => { if (meta.failRead) throw new Error("unreadable"); return meta.store.get(key) ?? null; }),
  writeAppMeta: vi.fn(async (_db: unknown, key: string, value: string) => { if (meta.failWrite) throw new Error("read-only"); meta.store.set(key, value); })
}));
vi.mock("./notificationService", () => ({
  reminderPermission: vi.fn(async () => svc.permission),
  prepareReminderNotifications: vi.fn(async () => svc.prepare)
}));

const ask = await import("./reminder-ask");
const service = await import("./notificationService");

const dialog = () => rn.alert.mock.calls.at(-1) as [string, string, Button[]];
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  rn.alert.mockClear(); rn.openSettings.mockClear();
  vi.mocked(service.prepareReminderNotifications).mockClear();
  meta.store.clear(); meta.failRead = false; meta.failWrite = false;
  svc.permission = "undetermined"; svc.prepare = { ok: true };
});

describe("askForRemindersAfterSave (C05): in context, once", () => {
  it("names what was saved, offers a way on without reminders, and records the ask before any answer", async () => {
    const setEnabled = vi.fn();
    await ask.askForRemindersAfterSave("Netflix", setEnabled);
    const [title, body, buttons] = dialog();
    expect(title).toBe("Get a reminder before you're charged?");
    expect(body).toContain("before Netflix renews");
    expect(body).toContain("Your phone will ask you to allow notifications.");
    expect(buttons.map((b) => b.text)).toEqual(["Continue without reminders", "Turn on reminders"]);
    expect(meta.store.get(ask.REMINDER_ASK_META_KEY)).toBe("not_now");
    expect(setEnabled).not.toHaveBeenCalled();
  });

  it("never asks twice, whatever the first answer was", async () => {
    await ask.askForRemindersAfterSave("Netflix", vi.fn());
    await ask.askForRemindersAfterSave("Spotify", vi.fn());
    expect(rn.alert).toHaveBeenCalledTimes(1);
  });

  it("'Continue without reminders' turns reminders off and asks the phone nothing", async () => {
    const setEnabled = vi.fn();
    await ask.askForRemindersAfterSave("Netflix", setEnabled);
    dialog()[2][0]!.onPress!();
    expect(setEnabled).toHaveBeenCalledWith(false);
    expect(service.prepareReminderNotifications).not.toHaveBeenCalled();
  });

  it("'Turn on reminders' records the choice and asks the phone", async () => {
    await ask.askForRemindersAfterSave("Netflix", vi.fn());
    dialog()[2][1]!.onPress!();
    await settle();
    expect(meta.store.get(ask.REMINDER_ASK_META_KEY)).toBe("on");
    expect(service.prepareReminderNotifications).toHaveBeenCalledTimes(1);
  });

  it("already allowed: no dialog, and remembered so it is not checked again", async () => {
    svc.permission = "granted";
    await ask.askForRemindersAfterSave("Netflix", vi.fn());
    expect(rn.alert).not.toHaveBeenCalled();
    expect(meta.store.get(ask.REMINDER_ASK_META_KEY)).toBe("already_allowed");
  });

  it("refused for good: says so and offers the phone's settings instead of a dialog that cannot appear", async () => {
    svc.permission = "denied";
    await ask.askForRemindersAfterSave("your subscriptions", vi.fn());
    const [, body, buttons] = dialog();
    expect(body).toContain("Notifications are off for Zeno in your phone's settings.");
    expect(buttons[1]!.text).toBe("Open phone settings");
    buttons[1]!.onPress!();
    expect(rn.openSettings).toHaveBeenCalledTimes(1);
    expect(service.prepareReminderNotifications).not.toHaveBeenCalled();
  });

  it("unsupported (web, or a phone that cannot be read): nothing is asked or recorded", async () => {
    svc.permission = "unsupported";
    await ask.askForRemindersAfterSave("Netflix", vi.fn());
    expect(rn.alert).not.toHaveBeenCalled();
    expect(meta.store.size).toBe(0);
  });

  it("unreadable storage: does not ask, so it can never ask repeatedly", async () => {
    meta.failRead = true;
    await ask.askForRemindersAfterSave("Netflix", vi.fn());
    expect(rn.alert).not.toHaveBeenCalled();
  });

  it("a write that fails still shows the question (one more ask later is the worst case)", async () => {
    meta.failWrite = true;
    await ask.askForRemindersAfterSave("Netflix", vi.fn());
    expect(rn.alert).toHaveBeenCalledTimes(1);
  });
});

describe("turnOnReminders (the Settings switch)", () => {
  it("true when the phone will show reminders", async () => {
    expect(await ask.turnOnReminders()).toBe(true);
    expect(rn.alert).not.toHaveBeenCalled();
  });

  it("a refusal is explained, with the phone's settings one tap away", async () => {
    svc.prepare = { ok: false, reason: "denied" };
    expect(await ask.turnOnReminders()).toBe(false);
    const [title, body, buttons] = dialog();
    expect(title).toBe("Reminders are off on this phone");
    expect(body).toBe(ask.DENIED_EXPLANATION);
    expect(body).toContain("saving a date is not the same as a reminder");
    buttons[1]!.onPress!();
    expect(rn.openSettings).toHaveBeenCalledTimes(1);
  });

  it("any other failure is false without blaming the phone's settings", async () => {
    svc.prepare = { ok: false, reason: "unsupported" };
    expect(await ask.turnOnReminders()).toBe(false);
    expect(rn.alert).not.toHaveBeenCalled();
  });
});

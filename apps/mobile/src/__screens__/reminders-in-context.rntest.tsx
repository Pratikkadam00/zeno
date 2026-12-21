import { act, fireEvent, screen } from "@testing-library/react-native";
import { Alert, Linking, type AlertButton } from "react-native";
import AddSubscriptionScreen from "../../app/subscription/add";
import HelpScreen from "../../app/help";
import { fakeNotificationsModule, fakeStorage, renderScreen, resetFakes, routerMock, unnamedControls } from "../test-support/screen-harness";
import { DENIED_EXPLANATION, REMINDER_ASK_META_KEY } from "../notifications/reminder-ask";

/**
 * C05: notification permission is asked in context, once, after the first
 * save; "Continue without reminders" is a real choice; a refusal is explained
 * as "a saved date is not a reminder"; Help fixes things in the app first and
 * its email carries nothing from the ledger.
 */
jest.mock("../storage/database", () => jest.requireActual("../test-support/screen-fakes").fakeDatabaseModule);
jest.mock("../storage/subscription-repository", () => jest.requireActual("../test-support/screen-fakes").fakeRepositoryModule);
jest.mock("../fx/rates", () => jest.requireActual("../test-support/screen-fakes").fakeFxModule);
jest.mock("../notifications/notificationService", () => jest.requireActual("../test-support/screen-fakes").fakeNotificationsModule);
jest.mock("expo-router", () => jest.requireActual("../test-support/screen-fakes").fakeExpoRouterModule);
jest.mock("../auth/authStore", () => {
  const { create } = jest.requireActual("zustand");
  return { useAuthStore: create(() => ({ plan: "free" })) };
});

const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
const openSettings = jest.spyOn(Linking, "openSettings").mockResolvedValue(undefined);
const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);

beforeEach(() => {
  jest.useFakeTimers();
  resetFakes({ rows: [] });
  alert.mockClear();
  openSettings.mockClear();
  openURL.mockClear();
  fakeNotificationsModule.reminderPermission.mockResolvedValue("undetermined");
  fakeNotificationsModule.prepareReminderNotifications.mockClear();
  fakeNotificationsModule.prepareReminderNotifications.mockResolvedValue({ ok: true });
});
afterEach(() => {
  jest.useRealTimers();
  fakeNotificationsModule.reminderPermission.mockResolvedValue("granted");
});

const press = async (name: string | RegExp) => {
  await act(async () => { fireEvent.press(screen.getAllByRole("button", { name }).at(-1)!); });
};
const settle = async () => { await act(async () => { await jest.advanceTimersByTimeAsync(50); }); };
async function addNetflix() {
  await renderScreen(<AddSubscriptionScreen />, { settleMs: 500 });
  await press("Netflix, $15.49/mo");
  await press("Renews in 1 month");
  await press("Add subscription");
  await settle();
}
const lastAlert = () => alert.mock.calls.at(-1)! as unknown as [string, string, AlertButton[]];
const tap = async (buttons: AlertButton[], text: string) => {
  await act(async () => { buttons.find((b) => b.text === text)!.onPress!(); await jest.advanceTimersByTimeAsync(50); });
};

describe("C05: the reminder question, in context and once", () => {
  it("after the first save it names the plan, offers to carry on without reminders, and is remembered", async () => {
    await addNetflix();
    expect(fakeStorage.rows.size).toBe(1); // saved first; the question never blocks the save
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, body, buttons] = lastAlert();
    expect(title).toBe("Get a reminder before you're charged?");
    expect(body).toBe("Zeno can remind you 7 days, 3 days and on the day before Netflix renews. Your phone will ask you to allow notifications.");
    expect(buttons.map((b) => b.text)).toEqual(["Continue without reminders", "Turn on reminders"]);
    expect(fakeNotificationsModule.prepareReminderNotifications).not.toHaveBeenCalled(); // no system dialog yet
    expect(fakeStorage.meta.get(REMINDER_ASK_META_KEY)).toBe("not_now");

    // A second save asks nothing.
    alert.mockClear();
    await addNetflix();
    expect(alert).not.toHaveBeenCalled();
  });

  it("'Continue without reminders' turns reminders off (dates stay saved) and never opens the system dialog", async () => {
    await addNetflix();
    await tap(lastAlert()[2], "Continue without reminders");
    expect(fakeStorage.meta.get("notification.enabled.v1")).toBe("false");
    expect(fakeNotificationsModule.prepareReminderNotifications).not.toHaveBeenCalled();
    expect(fakeStorage.rows.size).toBe(1);
  });

  it("'Turn on reminders' asks the phone; a refusal is explained as a saved date that is not a reminder", async () => {
    fakeNotificationsModule.prepareReminderNotifications.mockResolvedValue({ ok: false, reason: "denied" });
    await addNetflix();
    await tap(lastAlert()[2], "Turn on reminders");
    expect(fakeNotificationsModule.prepareReminderNotifications).toHaveBeenCalledTimes(1);
    expect(fakeStorage.meta.get(REMINDER_ASK_META_KEY)).toBe("on");
    const [title, body, buttons] = lastAlert();
    expect(title).toBe("Reminders are off on this phone");
    expect(body).toBe(DENIED_EXPLANATION);
    await tap(buttons, "Open phone settings");
    expect(openSettings).toHaveBeenCalledTimes(1);
  });

  it("'Turn on reminders' and the phone allows: no second dialog", async () => {
    await addNetflix();
    await tap(lastAlert()[2], "Turn on reminders");
    expect(fakeNotificationsModule.prepareReminderNotifications).toHaveBeenCalledTimes(1);
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it("the phone already refused for good: the question says so and offers the phone's settings, not a dialog that can't appear", async () => {
    fakeNotificationsModule.reminderPermission.mockResolvedValue("denied");
    await addNetflix();
    const [, body, buttons] = lastAlert();
    expect(body).toContain("Notifications are off for Zeno in your phone's settings.");
    await tap(buttons, "Open phone settings");
    expect(openSettings).toHaveBeenCalledTimes(1);
    expect(fakeNotificationsModule.prepareReminderNotifications).not.toHaveBeenCalled();
  });

  it("already allowed: nothing is asked, and it is remembered", async () => {
    fakeNotificationsModule.reminderPermission.mockResolvedValue("granted");
    await addNetflix();
    expect(alert).not.toHaveBeenCalled();
    expect(fakeStorage.meta.get(REMINDER_ASK_META_KEY)).toBe("already_allowed");
  });

  it("no notifications on this platform: nothing is asked", async () => {
    fakeNotificationsModule.reminderPermission.mockResolvedValue("unsupported");
    await addNetflix();
    expect(alert).not.toHaveBeenCalled();
  });

  it("storage can't be read: never asks (rather than asking on every save)", async () => {
    fakeStorage.openFails = true;
    try {
      const { askForRemindersAfterSave } = jest.requireActual("../notifications/reminder-ask") as typeof import("../notifications/reminder-ask");
      await act(async () => { await askForRemindersAfterSave("Netflix", () => {}); });
      expect(alert).not.toHaveBeenCalled();
    } finally {
      fakeStorage.openFails = false;
    }
  });
});

describe("C05: Help, by what went wrong", () => {
  it("six topics; each opens how to fix it in the app; the email starts empty with nothing from the ledger", async () => {
    const r = await renderScreen(<HelpScreen />, { settleMs: 100 });
    for (const label of ["Wrong amount", "Wrong date", "Reminder missing", "Couldn't cancel", "Payment problem", "Other"]) {
      expect(screen.getByRole("button", { name: label })).toBeTruthy();
    }
    expect(unnamedControls(r.toJSON() as never)).toEqual([]);
    await press("Couldn't cancel");
    expect(screen.getByRole("button", { name: "Couldn't cancel" }).props.accessibilityState).toMatchObject({ expanded: true });
    expect(screen.getByText(/Check who bills you under Billed through.*leave the cancellation pending/)).toBeTruthy();
    await press("Open your subscriptions");
    expect(routerMock.push).toHaveBeenLastCalledWith("/subscriptions");
    await press("Payment problem");
    expect(screen.getByText(/don't buy again\. Restore purchases/)).toBeTruthy();
    await press("Restore purchases");
    expect(routerMock.push).toHaveBeenLastCalledWith("/paywall");
    await press("Reminder missing");
    expect(screen.getByText(/A saved date is not a reminder by itself/)).toBeTruthy();
    await press("Open Reminders");
    expect(routerMock.push).toHaveBeenLastCalledWith("/notifications");
    // Collapses again.
    await press("Reminder missing");
    expect(screen.queryByText(/A saved date is not a reminder by itself/)).toBeNull();
    await press("Other");
    expect(screen.getByText("Tell us what happened.")).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByRole("link", { name: /^Email Zeno at feedback@/ })); });
    expect(openURL).toHaveBeenCalledTimes(1);
    expect(String(openURL.mock.calls[0]![0])).toMatch(/^mailto:feedback@[^?&]+$/); // no subject, no body: nothing attached
    expect(screen.getByText(/Nothing from your ledger is attached or sent/)).toBeTruthy();
  });
});

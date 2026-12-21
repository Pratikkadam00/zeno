import { Alert, Linking } from "react-native";
import { openZenoDatabase, readAppMeta, writeAppMeta } from "../storage/database";
import { prepareReminderNotifications, reminderPermission } from "./notificationService";

/**
 * C05: notification permission is asked in context, once.
 *
 * Until now the root layout asked on every launch, before the person had saved
 * anything, so the system dialog had no reason attached to it, and a "Don't
 * allow" was asked again at each cold start (until Android stopped showing it).
 * Now the question comes after the first subscription is saved, names it, and
 * offers a clear way to carry on without reminders. The answer is remembered:
 * the app never asks again on its own. Reminders can still be turned on later
 * in Settings, which asks the phone at that moment.
 */
export const REMINDER_ASK_META_KEY = "reminders.askedAfterFirstSave.v1";

export const DENIED_EXPLANATION =
  "Your renewal dates are saved in Zeno, but saving a date is not the same as a reminder: the phone shows nothing until you allow Zeno's notifications in its settings.";

async function alreadyAsked(): Promise<boolean> {
  try {
    return (await readAppMeta(await openZenoDatabase(), REMINDER_ASK_META_KEY)) !== null;
  } catch {
    return true; // storage unreadable: never risk asking repeatedly
  }
}

async function markAsked(answer: "on" | "not_now" | "already_allowed"): Promise<void> {
  try {
    await writeAppMeta(await openZenoDatabase(), REMINDER_ASK_META_KEY, answer);
  } catch {
    // Best effort: an unrecorded answer only means one more ask later.
  }
}

/** Explains a refusal and offers the phone's settings. Never re-asks by itself. */
export function explainRemindersBlocked(): void {
  Alert.alert("Reminders are off on this phone", DENIED_EXPLANATION, [
    { text: "Not now", style: "cancel" },
    { text: "Open phone settings", onPress: () => void Linking.openSettings() }
  ]);
}

/**
 * Turns reminders on from a place the person chose to (the Settings switch):
 * asks the phone if it has not decided, explains a refusal. Resolves true when
 * the phone will show reminders.
 */
export async function turnOnReminders(): Promise<boolean> {
  const result = await prepareReminderNotifications();
  if (result.ok) return true;
  if (result.reason === "denied") explainRemindersBlocked();
  return false;
}

/**
 * After a save. `name` is what was just saved (or "your subscriptions" for an
 * import). `setRemindersEnabled(false)` on "Not now", so the app never shows
 * reminders as planned that the person declined.
 */
export async function askForRemindersAfterSave(name: string, setRemindersEnabled: (enabled: boolean) => void): Promise<void> {
  if (await alreadyAsked()) return;
  const permission = await reminderPermission();
  if (permission === "unsupported") return;
  if (permission === "granted") {
    await markAsked("already_allowed");
    return;
  }
  await markAsked("not_now"); // recorded before the dialog: one ask, whatever happens next
  Alert.alert(
    "Get a reminder before you're charged?",
    `Zeno can remind you 7 days, 3 days and on the day before ${name} renews. ${permission === "denied" ? "Notifications are off for Zeno in your phone's settings." : "Your phone will ask you to allow notifications."}`,
    [
      { text: "Continue without reminders", style: "cancel", onPress: () => setRemindersEnabled(false) },
      {
        text: permission === "denied" ? "Open phone settings" : "Turn on reminders",
        onPress: () => {
          if (permission === "denied") {
            void Linking.openSettings();
            return;
          }
          void (async () => {
            await markAsked("on");
            await turnOnReminders();
          })();
        }
      }
    ]
  );
}

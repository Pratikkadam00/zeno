import type { BillingCycle } from "@zeno/shared";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { themes } from "../theme/tokens";
import { formatMoney } from "../utils/format";

// iOS silently caps pending local notifications at 64; schedule the nearest
// triggers only (with headroom) so distant reminders never crowd out imminent
// ones. Applied globally in rescheduleAllNotifications.
const MAX_SCHEDULED_NOTIFICATIONS = 55;

const pushTokenKey = "zeno_push_token";
const notificationChannelId = "zeno-renewals";
// Channels are created outside React (no hook available here), so the LED/accent
// color is sourced from the default theme's brand token instead of a magic hex.
const notificationAccentColor = themes.millennial.primary;

export type RenewalNotificationSubscription = {
  id: string;
  name: string;
  amount: number;
  /** Money.currency code (e.g. "USD", "INR"); defaults to "USD" if omitted. */
  currency?: string;
  nextRenewalDate: string;
  /** When true, nextRenewalDate is a free-trial conversion date → trial copy. */
  isTrial?: boolean;
  /** Weekly cadence collapses the reminder ladder to day-of only (see below). */
  billingCycle?: BillingCycle;
};

type BuiltTrigger = {
  subscriptionId: string;
  fireAt: Date;
  title: string;
  body: string;
  action: string;
};

export type RenewalNotificationPreferences = {
  sevenDay: boolean;
  threeDay: boolean;
  dayOf: boolean;
};

export type QuietHours = {
  enabled: boolean;
  startHour: number; // 0-23, local time
  endHour: number;   // 0-23, local time
};

function isSameLocalDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

// If a trigger lands inside the user's quiet window, push it to the window's end
// (local wall-clock). Handles windows that wrap past midnight (e.g. 22:00-08:00).
export function shiftOutOfQuietHours(date: Date, quiet?: QuietHours): Date {
  if (!quiet?.enabled) {
    return date;
  }
  const { startHour: start, endHour: end } = quiet;
  if (start === end) {
    return date;
  }
  const hour = date.getHours();
  const inQuiet = start < end ? hour >= start && hour < end : hour >= start || hour < end;
  if (!inQuiet) {
    return date;
  }
  const adjusted = new Date(date);
  adjusted.setHours(end, 0, 0, 0);
  // Wrapping window and we're in the late-night portion → the end is tomorrow.
  if (start > end && hour >= start) {
    adjusted.setDate(adjusted.getDate() + 1);
  }
  return adjusted;
}

/**
 * Whether the phone will show Zeno's notifications: false when they're blocked
 * (the user tapped "Don't allow", or turned them off in the phone's settings),
 * null when it can't be known. Reminders are scheduled either way, so without
 * this the app said "on" while the phone showed nothing (F192). Resolves,
 * never rejects.
 */
export async function notificationsAllowed(): Promise<boolean | null> {
  if (Platform.OS === "web") return null;
  try {
    return (await Notifications.getPermissionsAsync()).granted;
  } catch {
    return null;
  }
}

/**
 * C05: what the phone says about Zeno's notifications, without asking.
 * "denied" means the system will not show its dialog again (canAskAgain is
 * false), so only the phone's settings can change it. Resolves, never rejects.
 */
export async function reminderPermission(): Promise<"granted" | "undetermined" | "denied" | "unsupported"> {
  if (Platform.OS === "web") return "unsupported";
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return "granted";
    return current.canAskAgain === false ? "denied" : "undetermined";
  } catch {
    return "unsupported";
  }
}

/**
 * C05: the launch-time part only. The Android channel must exist before
 * anything is scheduled, but asking for permission here, before the person had
 * saved anything, put a context-free system dialog on every cold start. The ask
 * now happens in context (src/notifications/reminder-ask.ts).
 */
export async function setUpReminderChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  try {
    await Notifications.setNotificationChannelAsync(notificationChannelId, reminderChannel());
  } catch {
    // Retried by the in-context ask, which sets the channel up again.
  }
}

function reminderChannel(): Notifications.NotificationChannelInput {
  return {
    name: "Renewal reminders",
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: notificationAccentColor,
    // A reminder names the service and the amount. On a locked phone the
    // system then shows only that Zeno has a notification; the text waits
    // for the unlock (U6.1). The user can relax this per channel in the
    // phone's settings; the app's default is the private one.
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE
  };
}

export type ReminderPreparationResult =
  | { ok: true }
  | { ok: false; reason: "unsupported" | "denied" | "failed" };

// Every reminder is a LOCAL notification scheduled on the phone (scheduleTrigger
// below); no server sends anything, so no push token is asked for. Until
// 2026-10-09 this function also minted an Expo push token, which handed the
// phone's FCM registration to Expo's push service for a token nothing used
// (U6.23). What the reminders need is the Android channel and the user's
// POST_NOTIFICATIONS permission, on an emulator as much as on a device.
// Asks the phone, so it is called only where the person asked for reminders
// (reminder-ask.ts), never at launch (C05). Resolves, never rejects (§7).
export async function prepareReminderNotifications(): Promise<ReminderPreparationResult> {
  if (Platform.OS === "web") {
    return { ok: false, reason: "unsupported" };
  }

  try {
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync(notificationChannelId, reminderChannel());
    }

    const existingPermissions = await Notifications.getPermissionsAsync();
    const finalPermissions = existingPermissions.granted
      ? existingPermissions
      : await Notifications.requestPermissionsAsync();

    return finalPermissions.granted ? { ok: true } : { ok: false, reason: "denied" };
  } catch {
    return { ok: false, reason: "failed" };
  }
}

// Builds before 2026-10-09 saved an Expo push token under this key; erasing the
// device (erase-device.ts) still removes it from those installs.
export async function clearStoredPushToken(): Promise<void> {
  await SecureStore.deleteItemAsync(pushTokenKey);
}

export async function scheduleRenewalNotifications(subscription: RenewalNotificationSubscription): Promise<void> {
  await scheduleRenewalNotificationsWithPreferences(subscription, {
    sevenDay: true,
    threeDay: true,
    dayOf: true
  });
}

export async function scheduleRenewalNotificationsWithPreferences(
  subscription: RenewalNotificationSubscription,
  preferences: RenewalNotificationPreferences,
  quietHours?: QuietHours
): Promise<void> {
  await cancelNotificationsForSubscription(subscription.id);

  for (const trigger of buildRenewalTriggers(subscription, preferences, quietHours)) {
    await scheduleTrigger(trigger);
  }
}

// Pure(ish) plan builder: resolves the reminder ladder for one subscription,
// applies quiet hours, drops past triggers, and returns the concrete triggers
// WITHOUT scheduling — so rescheduleAllNotifications can sort/cap across all
// subscriptions before hitting the (iOS-capped) native scheduler.
export function buildRenewalTriggers(
  subscription: RenewalNotificationSubscription,
  preferences: RenewalNotificationPreferences,
  quietHours?: QuietHours,
  now: number = Date.now()
): BuiltTrigger[] {
  const renewalDate = new Date(subscription.nextRenewalDate);
  if (Number.isNaN(renewalDate.getTime())) {
    return [];
  }

  const amount = formatAmount(subscription.amount, subscription.currency);
  // Free trials get earlier, sharper "cancel before you're charged" copy keyed
  // to the conversion date; paid subscriptions get the standard renewal radar.
  const notificationPlan = subscription.isTrial
    ? [
        {
          daysBefore: 2,
          title: `⚠️ ${subscription.name} free trial ends in 2 days`,
          body: `Cancel before you're charged ${amount}`,
          action: "cancel",
          enabled: preferences.sevenDay
        },
        {
          daysBefore: 1,
          title: `⏰ ${subscription.name} free trial ends tomorrow`,
          body: `Cancel now to avoid the ${amount} charge`,
          action: "cancel",
          enabled: preferences.threeDay
        },
        {
          daysBefore: 0,
          title: `${subscription.name} free trial ends today`,
          body: `${amount} will be charged unless you cancel`,
          action: "cancel",
          enabled: preferences.dayOf
        }
      ] as const
    : [
        {
          daysBefore: 7,
          title: `${subscription.name} renews in 7 days`,
          body: `${amount} · Tap to review`,
          action: "view",
          enabled: preferences.sevenDay
        },
        {
          daysBefore: 3,
          title: `⚠️ ${subscription.name} renews in 3 days`,
          body: `${amount} · Tap to cancel now`,
          action: "cancel",
          enabled: preferences.threeDay
        },
        {
          daysBefore: 0,
          title: `${subscription.name} renewal due today`,
          body: `${amount} expected · Check your statement`,
          action: "confirm",
          enabled: preferences.dayOf
        }
      ] as const;

  // Weekly subscriptions renew every 7 days, so 7-day and 3-day heads-ups fall
  // in the previous cycle and stack three overlapping reminders every week —
  // keep only the day-of for weekly cadence. Monthly+ keep the full ladder.
  const laddered = subscription.billingCycle === "weekly"
    ? notificationPlan.filter((plan) => plan.daysBefore === 0)
    : notificationPlan;

  const triggers: BuiltTrigger[] = [];
  for (const plan of laddered) {
    if (!plan.enabled) {
      continue;
    }

    // 9 AM in the device's LOCAL time on the renewal day — the intended slot.
    const baseTrigger = getNineAmTriggerDate(renewalDate, plan.daysBefore);
    let triggerDate = shiftOutOfQuietHours(baseTrigger, quietHours);
    // P1.5: a day-of reminder must fire ON the renewal day, never rolled to a
    // later day by a wrapping quiet window (that would land after the charge).
    // Compare LOCAL calendar days — not raw instants against the renewal, which
    // for a date-only (UTC-midnight) renewal is always numerically earlier than
    // 9 AM local and would wrongly drag the reminder to the previous evening.
    if (plan.daysBefore === 0 && !isSameLocalDay(triggerDate, baseTrigger)) {
      triggerDate = baseTrigger;
    }
    if (triggerDate.getTime() <= now) {
      continue;
    }

    triggers.push({
      subscriptionId: subscription.id,
      fireAt: triggerDate,
      title: plan.title,
      body: plan.body,
      action: plan.action
    });
  }
  return triggers;
}

// A deterministic natural key for one reminder — subscription + reminder kind +
// fire time to the minute. rescheduleAllNotifications diffs the desired set
// against what's pending by this key, and stamps it into content.data so the
// existing side reads a field instead of re-deriving from the native trigger
// shape. Minute granularity tolerates sub-minute jitter between the built fireAt
// and the value the OS reports back.
function triggerKey(subscriptionId: string, action: string, fireAt: Date): string {
  return `${subscriptionId}|${action}|${fireAt.toISOString().slice(0, 16)}`;
}

async function scheduleTrigger(trigger: BuiltTrigger): Promise<void> {
  await Notifications.scheduleNotificationAsync({
    content: {
      title: trigger.title,
      body: trigger.body,
      data: {
        subscriptionId: trigger.subscriptionId,
        action: trigger.action,
        key: triggerKey(trigger.subscriptionId, trigger.action, trigger.fireAt)
      }
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: trigger.fireAt,
      channelId: notificationChannelId
    }
  });
}

export async function cancelAllNotifications(): Promise<void> {
  await Notifications.cancelAllScheduledNotificationsAsync();
}

export async function cancelNotificationsForSubscription(subscriptionId: string): Promise<void> {
  const scheduledNotifications = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduledNotifications
      .filter((notification) => notification.content.data?.subscriptionId === subscriptionId)
      .map((notification) => Notifications.cancelScheduledNotificationAsync(notification.identifier))
  );
}

// Reconciles run one at a time. app/_layout.tsx starts them from two independent
// places (the debounced data effect and the foreground listener); two runs that
// overlap both read the pending queue before either schedules, so both schedule
// the same new reminders and the user gets each one twice. A failed run must
// not block the next, hence the catch on the chain (the caller still sees it).
let reconcileChain: Promise<void> = Promise.resolve();

export function rescheduleAllNotifications(
  subscriptions: RenewalNotificationSubscription[],
  preferencesById: Record<string, RenewalNotificationPreferences> = {},
  quietHours?: QuietHours
): Promise<void> {
  const run = reconcileChain.then(() => reconcileNotifications(subscriptions, preferencesById, quietHours));
  reconcileChain = run.catch(() => undefined);
  return run;
}

/** One reminder the phone will show: what it says and when. */
export type UpcomingReminder = BuiltTrigger;

/**
 * Every reminder the reconcile below will keep scheduled, soonest first: the
 * per-subscription switches, quiet hours, the weekly and trial ladders and the
 * iOS cap all applied. The Notifications screen lists THIS (F129), so what it
 * says is coming up is exactly what will fire.
 */
export function upcomingReminders(
  subscriptions: RenewalNotificationSubscription[],
  preferencesById: Record<string, RenewalNotificationPreferences> = {},
  quietHours?: QuietHours,
  now: number = Date.now()
): UpcomingReminder[] {
  // Build every candidate trigger across ALL subscriptions first, then keep the
  // soonest MAX_SCHEDULED_NOTIFICATIONS — otherwise, past ~21 subscriptions
  // (3 reminders each) later subs silently exhaust iOS's 64-slot budget and the
  // surviving ones are whichever happened to be processed first, not the
  // nearest. Sorting by fire date makes the imminent reminders win.
  const allTriggers = subscriptions.flatMap((subscription) => {
    const renewalTime = Date.parse(subscription.nextRenewalDate);
    if (Number.isNaN(renewalTime) || renewalTime <= now) {
      return [];
    }
    return buildRenewalTriggers(
      subscription,
      preferencesById[subscription.id] ?? { sevenDay: true, threeDay: true, dayOf: true },
      quietHours,
      now
    );
  });
  allTriggers.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
  return allTriggers.slice(0, MAX_SCHEDULED_NOTIFICATIONS);
}

async function reconcileNotifications(
  subscriptions: RenewalNotificationSubscription[],
  preferencesById: Record<string, RenewalNotificationPreferences>,
  quietHours: QuietHours | undefined
): Promise<void> {
  const desired = upcomingReminders(subscriptions, preferencesById, quietHours, Date.now());

  // Reconcile the desired set against what's already pending instead of a blind
  // cancel-all + reschedule-all (P4.1): a reschedule whose set is unchanged does
  // ZERO native writes, and there is never a window where every reminder is
  // cancelled (a crash mid-reschedule used to lose them all). Match by the
  // deterministic content.data.key; cancel only what's no longer wanted and
  // schedule only what's new, leaving matched reminders untouched.
  const desiredByKey = new Map(desired.map((trigger) => [triggerKey(trigger.subscriptionId, trigger.action, trigger.fireAt), trigger] as const));
  const existing = await Notifications.getAllScheduledNotificationsAsync();
  const keptKeys = new Set<string>();
  const toCancel: string[] = [];
  for (const notification of existing) {
    const data = notification.content.data as { key?: string } | undefined;
    const key = typeof data?.key === "string" ? data.key : undefined;
    if (key && desiredByKey.has(key) && !keptKeys.has(key)) {
      keptKeys.add(key);
    } else {
      // Not wanted, a pre-upgrade notification with no key, or a second copy of
      // a reminder already kept (left by an earlier overlapping schedule) —
      // cancel it. A pre-upgrade one is re-created below with a key (a one-time
      // migration).
      toCancel.push(notification.identifier);
    }
  }

  await Promise.all(toCancel.map((identifier) => Notifications.cancelScheduledNotificationAsync(identifier)));
  for (const trigger of desired) {
    if (!keptKeys.has(triggerKey(trigger.subscriptionId, trigger.action, trigger.fireAt))) {
      await scheduleTrigger(trigger);
    }
  }
}

export function getNineAmTriggerDate(renewalDate: Date, daysBefore: number): Date {
  // Renewal dates are stored as ISO (often date-only, i.e. UTC midnight). Read
  // the calendar day in UTC, then build 9 AM in the device's LOCAL timezone on
  // (renewal day − daysBefore) so the reminder fires at 9 AM the user's time on
  // the right date — not shifted a day by the UTC→local offset.
  const triggerDate = new Date(
    renewalDate.getUTCFullYear(),
    renewalDate.getUTCMonth(),
    renewalDate.getUTCDate() - daysBefore,
    9, 0, 0, 0
  );
  return triggerDate;
}

function formatAmount(amount: number, currency = "USD"): string {
  return formatMoney(Math.round(amount * 100), currency);
}

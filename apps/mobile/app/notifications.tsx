import { router, Stack } from "expo-router";
import { AlarmClock, AlertTriangle, Bell, BellOff, ChevronLeft, Clock, TrendingUp } from "lucide-react-native";
import { useMemo, type ComponentType, type ReactNode } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNotificationsAllowed } from "../src/components/use-notifications-allowed";
import { ListRow } from "../src/components/zeno";
import { useSubscriptionStore } from "../src/data/subscription-store";
import { upcomingReminders } from "../src/notifications/notificationService";
import { reminderSubscriptions } from "../src/notifications/reminder-subscriptions";
import { useZenoTokens } from "../src/theme/useZenoTokens";
import { billingSuffix } from "../src/utils/billing-label";
import { formatMoney } from "../src/utils/format";
import { formatShortDate } from "../src/utils/subscription-ui";

type IconCmp = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

// A small icon tile used as ListRow leading.
function tile(Icon: IconCmp, color: string, border: string, radius: number): ReactNode {
  return (
    <View style={{ width: 38, height: 38, borderRadius: radius, borderWidth: 1, borderColor: border, alignItems: "center", justifyContent: "center" }}>
      <Icon size={19} color={color} strokeWidth={2} />
    </View>
  );
}

export default function NotificationsScreen() {
  const t = useZenoTokens();
  const c = t.color;
  const insets = useSafeAreaInsets();
  const { subscriptions, notificationSettings, quietHours, remindersEnabled, endingTrials, priceHikes } = useSubscriptionStore();
  // F192: reminders on in Zeno but blocked by the phone would never appear.
  const phoneAllows = useNotificationsAllowed();
  const blockedByPhone = remindersEnabled && phoneAllows === false;
  // F129: exactly what the scheduler keeps (src/notifications/notificationService.ts):
  // each subscription's switches, quiet hours, the trial and weekly ladders and
  // Settings' master switch. It listed a separate plan that ignored all of them.
  const reminders = useMemo(
    () => upcomingReminders(reminderSubscriptions(subscriptions, remindersEnabled), notificationSettings, quietHours),
    [subscriptions, remindersEnabled, notificationSettings, quietHours]
  );

  const attention = subscriptions.filter((s) => s.status === "attention");
  const pending = subscriptions.filter((s) => s.status === "pending");

  const flagsCount = attention.length + pending.length + endingTrials.length + priceHikes.length;
  const hasAny = flagsCount > 0 || reminders.length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: c.bgApp, paddingTop: insets.top }}>
      <Stack.Screen options={{ headerShown: false }} />

      {/* Header */}
      <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingTop: 6, paddingBottom: 8 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" hitSlop={8} onPress={() => router.back()} style={{ flexDirection: "row", alignItems: "center", gap: 4, minWidth: 60 }}>
          <ChevronLeft size={22} color={c.accent} strokeWidth={2} />
          <Text style={{ fontFamily: t.fonts.sans.regular, fontSize: 17, color: c.accent }}>Back</Text>
        </Pressable>
        <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={{ flex: 1, textAlign: "center", fontFamily: t.fonts.mono.bold, fontSize: 11, letterSpacing: 1.8, textTransform: "uppercase", color: c.textPrimary }}>Notifications</Text>
        <View style={{ minWidth: 60 }} />
      </View>

      {blockedByPhone ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notifications are off for Zeno. Your renewal dates are saved, but the phone won't show any of the reminders below until you allow them. Open phone settings"
          onPress={() => void Linking.openSettings()}
          style={{ marginHorizontal: 16, marginTop: 8, padding: 14, borderWidth: 1, borderColor: c.ruleStrong, borderRadius: t.radius.lg, flexDirection: "row", gap: 12, alignItems: "center" }}
        >
          <BellOff size={20} color={c.danger} strokeWidth={2} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontFamily: t.fonts.sans.semibold, fontSize: t.fontSize.body, color: c.textPrimary }}>Notifications are off for Zeno</Text>
            <Text style={{ fontFamily: t.fonts.sans.regular, fontSize: t.fontSize.bodySm, color: c.textSecondary, marginTop: 2 }}>
              Your renewal dates are saved, but the phone won&apos;t show any of the reminders below until you allow them in its settings.
            </Text>
          </View>
          <Text style={{ fontFamily: t.fonts.mono.bold, fontSize: 10.5, letterSpacing: 1.2, color: c.accent }}>OPEN</Text>
        </Pressable>
      ) : null}

      {!hasAny ? (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 36, paddingBottom: 60 }}>
          <BellOff size={30} color={c.textTertiary} strokeWidth={2} />
          <Text style={{ fontFamily: t.fonts.sans.semibold, fontSize: t.fontSize.body, color: c.textSecondary, marginTop: 12 }}>No alerts yet</Text>
          <Text style={{ fontFamily: t.fonts.sans.regular, fontSize: t.fontSize.bodySm, color: c.textTertiary, textAlign: "center", marginTop: 4 }}>
            We&apos;ll flag renewals, free trials, price changes, and cancellation results here.
          </Text>
          {!remindersEnabled ? (
            <Text style={{ fontFamily: t.fonts.sans.regular, fontSize: t.fontSize.bodySm, color: c.textTertiary, textAlign: "center", marginTop: 8 }}>
              Renewal reminders are off in Settings.
            </Text>
          ) : null}
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 + insets.bottom }}>
          {/* Flags — things that need a look */}
          {flagsCount > 0 ? (
            <>
              <Text style={{ fontFamily: t.fonts.mono.bold, fontSize: 10.5, letterSpacing: 1.8, textTransform: "uppercase", color: c.textTertiary, paddingHorizontal: 4, paddingTop: 16, paddingBottom: 8 }}>
                Flags
              </Text>
              <View>
                {attention.map((s, i, arr) => (
                  <ListRow
                    titleLines={2}
                    key={`attn-${s.id}`}
                    divider={i < arr.length - 1 || pending.length > 0 || endingTrials.length > 0 || priceHikes.length > 0}
                    leading={tile(AlertTriangle, c.danger, c.ruleStrong, 8)}
                    title={`${s.name} is still charging you`}
                    subtitle="Cancelled, but a charge appeared — needs attention"
                    chevron
                    onPress={() => router.push(`/subscription/${s.id}` as never)}
                  />
                ))}
                {pending.map((s, i, arr) => (
                  <ListRow
                    titleLines={2}
                    key={`pend-${s.id}`}
                    divider={i < arr.length - 1 || endingTrials.length > 0 || priceHikes.length > 0}
                    leading={tile(Clock, c.info, c.ruleStrong, 8)}
                    title={`${s.name} cancellation pending`}
                    subtitle={s.cancellationVerifyBy || s.nextRenewalDate
                      ? `Check your statement after ${formatShortDate(s.cancellationVerifyBy ?? s.nextRenewalDate)}`
                      : "Check your statement for another charge"}
                    chevron
                    onPress={() => router.push(`/subscription/${s.id}` as never)}
                  />
                ))}
                {endingTrials.map((trial, i, arr) => (
                  <ListRow
                    titleLines={2}
                    key={`trial-${trial.subscription.id}`}
                    divider={i < arr.length - 1 || priceHikes.length > 0}
                    leading={tile(AlarmClock, c.warning, c.ruleStrong, 8)}
                    title={`${trial.subscription.name} trial ends ${trial.daysUntilEnd === 0 ? "today" : `in ${trial.daysUntilEnd} day${trial.daysUntilEnd === 1 ? "" : "s"}`}`}
                    subtitle={`Converts to ${formatMoney(trial.subscription.price.amountMinor, trial.subscription.price.currency)} — cancel before then?`}
                    chevron
                    onPress={() => router.push(`/subscription/cancel/${trial.subscription.id}` as never)}
                  />
                ))}
                {priceHikes.map((hike, i, arr) => (
                  <ListRow
                    titleLines={2}
                    key={`hike-${hike.subscription.id}`}
                    divider={i < arr.length - 1}
                    leading={tile(TrendingUp, c.info, c.ruleStrong, 8)}
                    title={`${hike.subscription.name} went up ${hike.increasePct}%`}
                    // F130: the history holds the price per billing cycle; "/mo" was
                    // printed for every cycle ("$99.00 → $119.00/mo" for a yearly plan).
                    subtitle={`${formatMoney(hike.previousMinor, hike.subscription.price.currency)} → ${formatMoney(hike.currentMinor, hike.subscription.price.currency)}${billingSuffix(hike.subscription.billingCycle)}`}
                    chevron
                    onPress={() => router.push(`/subscription/${hike.subscription.id}` as never)}
                  />
                ))}
              </View>
            </>
          ) : null}

          {/* Scheduled reminders */}
          {reminders.length > 0 ? (
            <>
              <Text style={{ fontFamily: t.fonts.mono.bold, fontSize: 10.5, letterSpacing: 1.8, textTransform: "uppercase", color: c.textTertiary, paddingHorizontal: 4, paddingTop: 22, paddingBottom: 8 }}>
                Upcoming reminders
              </Text>
              <View>
                {reminders.slice(0, 12).map((reminder, i, arr) => (
                  <ListRow
                    titleLines={2}
                    key={`${reminder.subscriptionId}-${reminder.fireAt.getTime()}`}
                    divider={i < arr.length - 1}
                    leading={tile(Bell, c.textSecondary, c.ruleStrong, 8)}
                    title={reminder.title}
                    subtitle={reminder.fireAt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}
                    chevron
                    onPress={() => router.push(`/subscription/${reminder.subscriptionId}` as never)}
                  />
                ))}
              </View>
            </>
          ) : null}
        </ScrollView>
      )}
    </View>
  );
}

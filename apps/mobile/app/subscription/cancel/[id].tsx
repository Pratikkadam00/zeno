import { BillingSource } from "../../../src/components/BillingSource";
import { findServiceBySlug, isGuessedCancelUrl } from "@zeno/service-catalog";
import type { BillingCycle, CancellationDifficulty } from "@zeno/shared";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { Alert, Animated, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSubscriptionStore } from "../../../src/data/subscription-store";
import { cancelNotificationsForSubscription } from "../../../src/notifications/notificationService";
import { formatMoney } from "../../../src/utils/format";
import { openExternalUrl } from "../../../src/utils/external-link";
import { formatShortDate, getDaysRemaining, withAlpha } from "../../../src/utils/subscription-ui";
import { Check, ChevronDown, ChevronLeft, ChevronUp, ExternalLink, Mail, Phone, PiggyBank, Search } from "lucide-react-native";
import { Button, LedgerLine, ServiceAvatar, Stamp } from "../../../src/components/zeno";
import { useZenoTheme } from "../../../src/theme/theme-provider";
import type { ThemeTokens } from "../../../src/theme/tokens";
import { type as typography } from "../../../src/theme/typography";
import { fonts } from "../../../src/theme/zeno";
import { spacing } from "../../../src/theme/spacing";
import { annualAmountMinor } from "../../../src/utils/billing-label";

// ─── Pure helpers (logic unchanged) ──────────────────────────────────────────

function getDifficultyMeta(difficulty: CancellationDifficulty, theme: ThemeTokens): { ticks: 1 | 2 | 3; label: string; note: string; bg: string; border: string; color: string; } {
  if (difficulty === "easy")
    return {
      label: "Easy to cancel",
      note: "A couple of taps and you're done.",
      ticks: 1, bg: theme.successSurface, border: withAlpha(theme.success, 0.2), color: theme.successText
    };
  if (difficulty === "medium")
    return {
      label: "Moderate steps",
      note: "A few steps — follow them in order below.",
      ticks: 2, bg: theme.warningSurface, border: withAlpha(theme.warning, 0.2), color: theme.warningText
    };
  if (difficulty === "hard")
    return {
      label: "Hard to cancel",
      note: "This one buries the cancel option. Follow the steps carefully.",
      ticks: 3, bg: theme.dangerSurface, border: withAlpha(theme.danger, 0.2), color: theme.dangerText
    };
  return {
    label: "Dark pattern",
    note: "Check each step for a confirmation. Keep a copy for your records.",
    ticks: 3, bg: theme.dangerSurface, border: withAlpha(theme.danger, 0.25), color: theme.dangerText
  };
}

function getRenewalLabel(days: number | null, dateValue?: string): string {
  if (days === null) return `Next renewal date unknown`;
  if (days === 0) return `Renews TODAY — ${formatShortDate(dateValue)}`;
  if (days === 1) return `Renews tomorrow — ${formatShortDate(dateValue)}`;
  return `Renews in ${days} days — ${formatShortDate(dateValue)}`;
}

function getGenericSteps(serviceName: string): string[] {
  return [
    `Open the ${serviceName} website or app`,
    "Go to Account Settings or Profile",
    "Find Subscription or Billing section",
    "Look for Cancel or Manage subscription",
    "Follow prompts to confirm cancellation"
  ];
}

// F119: the stored price is PER BILLING CYCLE. The success card labelled it
// "Every month" whatever the cycle, so an annual $99 plan read "Every month
// +$99.00" and a weekly $5 one "Every month +$5.00".
const PER_CHARGE_LABEL: Record<BillingCycle, string> = {
  weekly: "Every week",
  monthly: "Every month",
  quarterly: "Every quarter",
  annual: "Every year",
  trial: "Each charge",
  unknown: "Each charge"
};

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function SubscriptionCancelScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useZenoTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { subscriptions, requestCancellation, updateSubscription } = useSubscriptionStore();
  const subscription = subscriptions.find((item) => item.id === id);

  const [currentStep, setCurrentStep]     = useState(0);
  const [showConfirm, setShowConfirm]     = useState(false);
  const [cancelSuccess, setCancelSuccess] = useState(false);
  const scroll = useRef<ScrollView>(null);
  const [supportOpen, setSupportOpen]     = useState(false);

  // useState (not useRef): reading a ref's .current during render is unsafe
  // under the React Compiler; Animated.Value mutates via its own setValue()
  // outside React's render cycle regardless, so this is a drop-in swap.
  const [confirmAnim]  = useState(() => new Animated.Value(0));
  const [confirmSlide] = useState(() => new Animated.Value(-10));

  useEffect(() => {
    if (showConfirm) {
      confirmAnim.setValue(0);
      confirmSlide.setValue(-10);
      Animated.spring(confirmAnim,  { toValue: 1, useNativeDriver: true }).start();
      Animated.spring(confirmSlide, { toValue: 0, useNativeDriver: true }).start();
    }
  }, [showConfirm, confirmAnim, confirmSlide]);

  // ── Not found ──
  if (!subscription) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
          <View style={styles.navBar}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" style={styles.backBtn} onPress={() => router.back()}>
              <ChevronLeft size={22} color={theme.primary} strokeWidth={2} />
              <Text style={styles.backText}>Back</Text>
            </Pressable>
          </View>
          <View style={styles.notFoundWrap}>
            <Text style={styles.notFoundText}>Subscription not found</Text>
            <Pressable accessibilityRole="button" style={styles.secondaryBtn} onPress={() => router.back()}>
              <Text style={styles.secondaryBtnText}>Go back</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </>
    );
  }

  const sub = subscription;
  const store = sub.billedThrough === "app_store" ? "Apple" : sub.billedThrough === "play_store" ? "Google Play" : undefined;
  const service = sub.billedThrough === "direct" && sub.serviceSlug ? findServiceBySlug(sub.serviceSlug) : undefined;
  const difficulty = service?.cancellationDifficulty ? getDifficultyMeta(service.cancellationDifficulty, theme) : null;
  // F117: null for a trial or an unknown cycle (src/utils/billing-label.ts).
  const annualMinor = annualAmountMinor(sub.price.amountMinor, sub.billingCycle);
  const daysRemaining = getDaysRemaining(sub.nextRenewalDate);
  const renewalLabel = getRenewalLabel(daysRemaining, sub.nextRenewalDate);
  const steps = store ? [
    `Open ${store} subscriptions with the account on your receipt.`,
    `Choose ${sub.name} and select Cancel subscription.`,
    "Follow the prompts and keep the confirmation."
  ] : service?.cancellationGuideSteps?.length ? service.cancellationGuideSteps : getGenericSteps(sub.name);
  const useWebsite = service && (!service.cancellationUrl || service.cancellationUrl === service.website ||
    isGuessedCancelUrl(service.website, service.cancellationUrl));
  const cancelUrl = store === "Apple" ? "https://apps.apple.com/account/subscriptions"
    : store === "Google Play" ? "https://play.google.com/store/account/subscriptions"
    : useWebsite ? service.website : service?.cancellationUrl;

  async function handleOpenCancelPage() {
    if (!cancelUrl) {
      // No URL to open — still guide the user to confirm once they've cancelled elsewhere.
      setCurrentStep(1);
      setShowConfirm(true);
      return;
    }
    let opened = false;
    try {
      opened = await openExternalUrl(cancelUrl);
    } catch {
      opened = false;
    }
    if (!opened) {
      Alert.alert("Couldn't open the page", store ? `Open Subscriptions in your ${store} account.` : "Open your browser and go to the service's account or billing settings to cancel.");
    }
    setCurrentStep(1);
    setShowConfirm(true);
  }

  function handleConfirmedCancel() {
    // CHANGE 4: self-report moves the sub to "pending verification", not
    // straight to "cancelled". Zeno re-checks around the next renewal date.
    requestCancellation(sub.id);
    // Let the stamp land ON SCREEN and stay there — the user dismisses it with
    // Done. Previously this fired a toast (Android) or an alert (iOS) and
    // replaced straight to the dashboard, so the stamp was never actually seen;
    // a system toast is precisely the "lazy version" the DS rejects for this
    // moment. Screen readers get the outcome announced instead.
    //
    // The stamp is set BEFORE the notification cleanup, never after it. On a
    // device where notification permission was never granted (Android 13+
    // POST_NOTIFICATIONS), expo-notifications' getAllScheduledNotificationsAsync
    // rejects or stalls; awaiting it here meant requestCancellation() persisted
    // but setCancelSuccess() never ran, so the user tapped, saw nothing, and the
    // cancellation silently went through. Verified on device. Cleanup is
    // best-effort: its failure must never hide the outcome from the user.
    //
    // The success card is rendered inside `showConfirm ? ... : null`, and until
    // now this direct path never set showConfirm - it only becomes true after
    // the user opens the cancellation page. So from "I've already cancelled",
    // setCancelSuccess(true) wrote state into an UNMOUNTED branch: the button
    // stayed, nothing rendered, and the cancellation went through silently.
    // Verified on device across three taps and two builds. Mount the branch.
    setShowConfirm(true);
    setCancelSuccess(true);
    void cancelNotificationsForSubscription(sub.id).catch(() => {
      // Reminders for a pending-verification sub are harmless if they survive;
      // the reconcile pass reschedules from store state anyway.
    });
  }

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
        <ScrollView
          ref={scroll}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          style={{ backgroundColor: theme.background }}
        >
          {/* Nav bar */}
          <View style={styles.navBar}>
            <Pressable accessibilityRole="button" accessibilityLabel="Go back" style={styles.backBtn} onPress={() => router.back()}>
              <ChevronLeft size={22} color={theme.primary} strokeWidth={2} />
              <Text style={styles.backText}>Back</Text>
            </Pressable>
            <Text style={styles.navTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>Cancel subscription</Text>
          </View>

          {/* Service hero */}
          <View style={styles.hero}>
            <View style={{ marginBottom: 16 }}>
              <ServiceAvatar name={sub.name} size={72} />
            </View>
            <Text style={styles.heroName}>{sub.name}</Text>
            <Text style={styles.heroMeta}>
              {formatMoney(sub.price.amountMinor, sub.price.currency)} · {sub.billingCycle}
            </Text>
            <Text style={[
              styles.heroRenewal,
              daysRemaining !== null && daysRemaining <= 3 ? { color: theme.dangerText }
                : daysRemaining !== null && daysRemaining <= 7 ? { color: theme.warningText }
                : null
            ]}>
              {renewalLabel}
            </Text>
          </View>

          {/* Savings card */}
          {annualMinor !== null && annualMinor > 0 ? (
            <View style={styles.savingsCard}>
              <View style={styles.savingsIcon} accessible={false} importantForAccessibility="no-hide-descendants">
                <PiggyBank size={18} color={theme.success} strokeWidth={2} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.savingsLabel}>Yearly cost at this price</Text>
              </View>
              <Text style={styles.savingsAmount}>
                {formatMoney(annualMinor, sub.price.currency)}/yr
              </Text>
            </View>
          ) : null}

          <View style={[styles.supportCard, { padding: 14, marginTop: 12 }]}>
            <Text style={styles.supportToggleText}>Who billed you?</Text>
            <BillingSource subscription={sub} onChange={route => {
              updateSubscription(sub.id, { billedThrough: route });
              setCurrentStep(0);
              setShowConfirm(false);
            }} />
          </View>

          {sub.billedThrough ? <>
          {/* Difficulty badge + plain-language note */}
          {difficulty ? (
            <View
              style={styles.difficultyCard}
              accessibilityLabel={`${difficulty.label}. ${difficulty.note}`}
            >
              <View style={styles.difficultyHeader}>
                <Text style={styles.difficultyKicker}>DIFFICULTY</Text>
                {/* DS: "difficulty as ink ticks" — three bars, filled to the tier.
                    Decorative: the container's accessibilityLabel carries it. */}
                <View style={styles.difficultyTicks} accessible={false} importantForAccessibility="no-hide-descendants">
                  {([1, 2, 3] as const).map((n) => (
                    <View key={n} style={[styles.difficultyTick, { backgroundColor: n <= difficulty.ticks ? difficulty.color : theme.ruleStrong }]} />
                  ))}
                </View>
                <Text style={[styles.difficultyText, { color: difficulty.color }]}>{difficulty.label}</Text>
              </View>
              <Text style={styles.difficultyNote}>{difficulty.note}</Text>
            </View>
          ) : null}

          {/* Steps */}
          <Text style={styles.sectionLabel}>HOW TO CANCEL</Text>
          <View style={styles.stepsList}>
            {steps.map((step, index) => {
              const state = index < currentStep ? "done" : index === currentStep ? "current" : "upcoming";
              return (
                <View key={`${index}-${step}`} style={styles.stepRow}>
                  <View style={[
                    styles.stepCircle,
                    state === "done"    && styles.stepCircleDone,
                    state === "current" && styles.stepCircleCurrent,
                    state === "upcoming"&& styles.stepCircleUpcoming
                  ]}>
                    {state === "done" ? (
                      <Check size={12} color={theme.onPrimary} strokeWidth={3} />
                    ) : (
                      <Text style={[styles.stepNumText, state === "current" ? styles.stepNumCurrent : styles.stepNumUpcoming]}>
                        {index + 1}
                      </Text>
                    )}
                  </View>
                  <Text style={[
                    styles.stepText,
                    state === "current" ? styles.stepTextCurrent : styles.stepTextMuted
                  ]} numberOfLines={0}>
                    {step}
                  </Text>
                </View>
              );
            })}
          </View>

          {/* Primary CTA: open the service's cancellation page */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={useWebsite ? `Open ${sub.name} website` : cancelUrl ? `Open ${store ?? sub.name} cancellation page` : `Review cancellation for ${sub.name}`}
            accessibilityHint={useWebsite ? "Opens the provider website in your browser" : cancelUrl ? "Opens the service's cancellation page in your browser" : undefined}
            style={styles.ctaButton}
            onPress={() => void handleOpenCancelPage()}
          >
            {cancelUrl ? <ExternalLink size={16} color={theme.background} strokeWidth={2} /> : null}
            <Text style={styles.ctaText}>{useWebsite ? "Open provider website" : cancelUrl ? store ? `Open ${store} subscriptions` : "Open cancellation page" : "Review cancellation"}</Text>
          </Pressable>

          </> : <Text style={[styles.successBody, { paddingHorizontal: 20 }]}>Choose a billing source to see cancellation steps.</Text>}

          {/* Direct "already cancelled" path — always reachable */}
          {!showConfirm ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`I requested cancellation for ${sub.name}`}
              accessibilityHint="Records a pending cancellation and clears its renewal reminders"
              style={styles.markCancelledBtn}
              onPress={() => void handleConfirmedCancel()}
            >
              <Text style={styles.markCancelledText}>I requested cancellation</Text>
            </Pressable>
          ) : null}

          {/* Confirm / Success section */}
          {showConfirm ? (
            cancelSuccess ? (
              // The STAMP is the celebration — no check-circle, no confetti.
              // The user still needs to check their statement after renewal.
              <View
                style={styles.successCard}
                testID="cancel-outcome"
                onLayout={({ nativeEvent }) => scroll.current?.scrollTo({ y: nativeEvent.layout.y, animated: true })}
              >
                <Stamp tone="neutral" size="md" angle={-4} sub={`REPORTED ${formatShortDate(new Date().toISOString()).toUpperCase()}`} animate>
                  Pending
                </Stamp>
                <Text style={[styles.successBody, { marginTop: 14 }]}
                  accessible
                  accessibilityRole="summary"
                  accessibilityLiveRegion="polite"
                  accessibilityLabel={`${sub.name} cancellation pending. Check your statement after ${formatShortDate(sub.cancellationVerifyBy ?? sub.nextRenewalDate, "the next renewal")}. If it stops, you keep ${annualMinor !== null ? `${formatMoney(annualMinor, sub.price.currency)} a year` : `${formatMoney(sub.price.amountMinor, sub.price.currency)} each charge`}.`}
                >
                  Check your statement after {formatShortDate(sub.cancellationVerifyBy ?? sub.nextRenewalDate, "the next renewal")}. If payments stop, you could save:
                </Text>
                <View style={{ alignSelf: "stretch", borderTopWidth: 1, borderColor: theme.rule, marginTop: 12 }}>
                  <LedgerLine label={PER_CHARGE_LABEL[sub.billingCycle]} value={`+${formatMoney(sub.price.amountMinor, sub.price.currency)}`} valueColor={theme.stampVerified} />
                  {annualMinor !== null && sub.billingCycle !== "annual" ? (
                    <LedgerLine label="Every year" value={`+${formatMoney(annualMinor, sub.price.currency)}`} valueColor={theme.stampVerified} strong size={16} />
                  ) : null}
                </View>
                <Button variant="primary" size="lg" fullWidth onPress={() => router.replace("/dashboard")} style={{ marginTop: 20 }}>
                  Done
                </Button>
              </View>
            ) : (
              <Animated.View style={[styles.confirmCard, { opacity: confirmAnim, transform: [{ translateY: confirmSlide }] }]}>
                <Text style={styles.confirmTitle}>Did you cancel it?</Text>
                <View style={styles.confirmButtons}>
                  <Pressable accessibilityRole="button" style={styles.yesBtn} onPress={() => void handleConfirmedCancel()}>
                    <Text style={styles.yesBtnText}>Yes, I cancelled</Text>
                  </Pressable>
                  <Pressable accessibilityRole="button" style={styles.notYetBtn} onPress={() => setShowConfirm(false)}>
                    <Text style={styles.notYetBtnText}>Not yet</Text>
                  </Pressable>
                </View>
              </Animated.View>
            )
          ) : null}

          {/* Support section */}
          <View style={styles.supportCard}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: supportOpen }}
              style={styles.supportToggle}
              onPress={() => setSupportOpen((o) => !o)}
            >
              <Text style={styles.supportToggleText}>Having trouble?</Text>
              {supportOpen ? <ChevronUp size={16} color={theme.quietText} strokeWidth={2} /> : <ChevronDown size={16} color={theme.quietText} strokeWidth={2} />}
            </Pressable>

            {supportOpen ? (
              <View>
                <View style={styles.supportSep} />
                {service?.supportContact?.email ? (
                  <Pressable accessibilityRole="button" style={styles.supportRow} onPress={() => void openExternalUrl(`mailto:${service.supportContact?.email}`)}>
                    <View style={styles.supportRowInner}>
                      <Mail size={16} color={theme.primary} strokeWidth={2} />
                      <Text style={styles.supportRowText}>Email support</Text>
                    </View>
                  </Pressable>
                ) : null}
                {service?.supportContact?.phone ? (
                  <>
                    {service.supportContact.email ? <View style={styles.supportSep} /> : null}
                    <Pressable accessibilityRole="button" style={styles.supportRow} onPress={() => void openExternalUrl(`tel:${service.supportContact?.phone}`)}>
                      <View style={styles.supportRowInner}>
                        <Phone size={16} color={theme.primary} strokeWidth={2} />
                        <Text style={styles.supportRowText}>Call support</Text>
                      </View>
                    </Pressable>
                  </>
                ) : null}
                <View style={styles.supportSep} />
                <Pressable
                  accessibilityRole="button"
                  style={styles.supportRow}
                  onPress={() => void openExternalUrl(`https://www.google.com/search?q=${encodeURIComponent(`how to cancel ${sub.name}`)}`)}
                >
                  <View style={styles.supportRowInner}>
                    <Search size={16} color={theme.primary} strokeWidth={2} />
                    <Text style={styles.supportRowText}>Search how to cancel {sub.name}</Text>
                  </View>
                </Pressable>
              </View>
            ) : null}
          </View>

        </ScrollView>
      </SafeAreaView>
    </>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

function createStyles(theme: ThemeTokens) {
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.background },
    scrollContent: { paddingBottom: 120, backgroundColor: theme.background },

    // Nav bar
    navBar: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: spacing.screenH,
      paddingTop: 16,
      paddingBottom: 12,
      borderBottomWidth: 0.5,
      borderBottomColor: theme.border
    },
    backBtn: { flexDirection: "row", alignItems: "center", gap: 4, minWidth: 60, minHeight: 44 },
    backChevron: { color: theme.primary, fontSize: 22, lineHeight: 22 },
    backText: { color: theme.primary, fontSize: 17 },
    navTitle: {
      ...typography.headline,
      color: theme.text,
      position: "absolute",
      // 96, not 60: with large system text "Back" is wider than 60 and the
      // title printed over it (device sweep, 2026-12-24).
      left: 96, right: 96,
      textAlign: "center"
    },

    // Not found
    notFoundWrap: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
    notFoundText: { ...typography.title3, color: theme.text, marginBottom: 16 },
    secondaryBtn: { borderRadius: 14, paddingVertical: 12, paddingHorizontal: 24, backgroundColor: theme.surfaceAlt },
    secondaryBtnText: { ...typography.callout, fontWeight: "600", color: theme.text },

    // Hero
    hero: { alignItems: "center", paddingTop: 24, paddingBottom: 20, paddingHorizontal: spacing.screenH },
    heroAvatar: { width: 72, height: 72, borderRadius: 18, alignItems: "center", justifyContent: "center", marginBottom: 16 },
    heroAvatarText: { fontSize: 28, fontWeight: "800" },
    heroName: { ...typography.title2, color: theme.text, letterSpacing: -0.5, textAlign: "center", marginBottom: 4 },
    heroMeta: { ...typography.footnote, color: theme.mutedText, textAlign: "center" },
    heroRenewal: { ...typography.footnote, fontWeight: "600", color: theme.text, textAlign: "center", marginTop: 4 },

    // Savings card
    savingsCard: { marginHorizontal: spacing.screenH, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10, borderBottomWidth: 1, borderColor: theme.rule },
    savingsIcon: { display: "none" },
    savingsIconText: { fontSize: 18, textAlign: "center", lineHeight: 36 },
    savingsLabel: { fontSize: 13, color: theme.successText },
    savingsAmount: { marginLeft: 8, fontSize: 17, fontWeight: "700", color: theme.successText, fontVariant: ["tabular-nums"], letterSpacing: -0.5 },

    // Difficulty card
    difficultyCard: { marginHorizontal: spacing.screenH, paddingVertical: 10, gap: 4, borderBottomWidth: 1, borderColor: theme.ruleStrong },
    difficultyHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
    difficultyKicker: { flex: 1, fontFamily: fonts.mono.bold, fontSize: 10, letterSpacing: 1.6, color: theme.quietText },
    difficultyTicks: { flexDirection: "row", gap: 3 },
    difficultyTick: { width: 14, height: 4 },
    difficultyText: { fontFamily: fonts.mono.bold, fontSize: 12, letterSpacing: 1.6, textTransform: "uppercase" },
    difficultyNote: { fontSize: 12.5, lineHeight: 18, color: theme.quietText },

    // Steps
    sectionLabel: { fontFamily: fonts.mono.bold, fontSize: 10.5, letterSpacing: 1.8, color: theme.quietText, paddingHorizontal: spacing.screenH, paddingTop: 6, paddingBottom: 8 },
    stepsList: { paddingHorizontal: spacing.screenH },
    stepRow: { flexDirection: "row", gap: 14, paddingVertical: 12, alignItems: "flex-start", borderBottomWidth: 1, borderColor: theme.rule },
    stepCircle: { width: 26, alignItems: "flex-start", flexShrink: 0, marginTop: 1 },
    stepCircleDone:    { backgroundColor: theme.success },
    stepCircleCurrent: { borderWidth: 0 },
    stepCircleUpcoming:{ borderWidth: 0 },
    stepCheckText: { fontSize: 11, fontWeight: "700", color: theme.onPrimary, textAlign: "center", lineHeight: 26 },
    stepNumText: { fontFamily: fonts.mono.bold, fontSize: 12, textAlign: "left", lineHeight: 20 },
    stepNumCurrent: { color: theme.text },
    stepNumUpcoming: { color: theme.quietText },
    stepText: { flex: 1, fontSize: 14.5, lineHeight: 21 },
    stepTextCurrent: { color: theme.text },
    stepTextMuted: { color: theme.mutedText },

    // CTA button
    ctaButton: {
      marginHorizontal: 16,
      marginTop: 20,
      marginBottom: 8,
      backgroundColor: theme.text,
      borderRadius: 16,
      paddingVertical: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8
    },
    ctaArrow: { fontSize: 16, color: theme.background, lineHeight: 18 },
    ctaText: { fontSize: 16, fontWeight: "600", color: theme.background, letterSpacing: -0.2 },

    // Mark-as-cancelled (secondary path)
    markCancelledBtn: { marginHorizontal: spacing.screenH, marginTop: 10, paddingVertical: 14, borderRadius: 12, borderWidth: 1, borderColor: theme.ruleStrong, alignItems: "center" },
    markCancelledText: { fontSize: 15, fontWeight: "600", color: theme.text, textAlign: "center" },

    // Confirm card
    confirmCard: {
      marginHorizontal: 16,
      marginBottom: 12,
      backgroundColor: theme.card,
      borderRadius: 16,
      padding: 16
    },
    confirmTitle: { fontSize: 16, fontWeight: "600", color: theme.text, marginBottom: 16 },
    confirmButtons: { flexDirection: "row", gap: 12 },
    yesBtn: { flex: 1, minHeight: 44, justifyContent: "center", backgroundColor: theme.success, borderRadius: 12, paddingVertical: 13, alignItems: "center" },
    yesBtnText: { fontSize: 15, fontWeight: "600", color: theme.onPrimary, textAlign: "center" },
    notYetBtn: { flex: 1, minHeight: 44, justifyContent: "center", backgroundColor: theme.surfaceAlt, borderRadius: 12, paddingVertical: 13, alignItems: "center" },
    notYetBtnText: { fontSize: 15, fontWeight: "500", color: theme.mutedText, textAlign: "center" },

    // Success card
    // Paper, not a green tint — the stamp carries the emphasis on its own.
    successCard: {
      marginHorizontal: 16,
      marginBottom: 12,
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.rule,
      borderRadius: 12,
      paddingVertical: 24,
      paddingHorizontal: 16,
      alignItems: "center"
    },
    successBody: { fontSize: 14, color: theme.mutedText, textAlign: "center", lineHeight: 20 },

    // Support section
    supportCard: {
      marginHorizontal: 16,
      marginTop: 4,
      backgroundColor: theme.card,
      borderRadius: 16,
      overflow: "hidden"
    },
    supportToggle: {
      paddingHorizontal: 16,
      paddingVertical: 14,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between"
    },
    supportToggleText: { fontSize: 15, color: theme.mutedText },
    supportToggleChevron: { fontSize: 14, color: theme.quietText },
    supportSep: { height: 0.5, backgroundColor: theme.border },
    supportRow: { paddingHorizontal: 16, paddingVertical: 14 },
    supportRowInner: { flexDirection: "row", alignItems: "center", gap: 8 },
    supportRowText: { fontSize: 14, color: theme.primary }
  });
}

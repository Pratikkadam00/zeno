import { BillingSource } from "../../src/components/BillingSource";
import { findServiceBySlug } from "@zeno/service-catalog";
import { CURRENCY_CODES, monthlyAmount, withEntryCurrencies, type BillingCycle, type CurrencyCode, type Subscription } from "@zeno/shared";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { ActionSheetIOS, Alert, Share, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { useMemo, useState } from "react";
import { AppModal } from "../../src/security/AppModal";
import { useSubscriptionStore, type SubscriptionNotificationSettings } from "../../src/data/subscription-store";
import { cancelNotificationsForSubscription } from "../../src/notifications/notificationService";
import { currencySymbol, formatMoney } from "../../src/utils/format";
import { clientExport } from "../../src/utils/csv-export";
import { isIsoDay } from "../../src/utils/iso-day";
import { amountTextToMinor, minorToAmountText, parseRenewalDay } from "../../src/utils/manual-entry";
import { projectHandoffReview } from "../../src/utils/project-handoff";
import { formatDaysLabel, formatShortDate, getDaysRemaining } from "../../src/utils/subscription-ui";
import { useCancellationCheckDue } from "../../src/utils/use-cancellation-check-due";
import { AlertTriangle, Bell, BellOff, ChevronLeft, CircleCheck, Clock, MoreHorizontal } from "lucide-react-native";
import { Button, Card, ColumnHeads, Input, LedgerLine, SectionHead, ServiceAvatar, Stamp } from "../../src/components/zeno";
import { useZenoTheme } from "../../src/theme/theme-provider";
import type { ThemeTokens } from "../../src/theme/tokens";
import { type as typography } from "../../src/theme/typography";
import { fonts } from "../../src/theme/zeno";
import { spacing } from "../../src/theme/spacing";
import { billingSuffix } from "../../src/utils/billing-label";

// ─── Pure helpers (logic unchanged) ──────────────────────────────────────────

/** Cycle as a standalone noun for a ledger line ("Monthly"), not the "/month"
 *  suffix getBillingLabel renders next to an amount. */
function getCycleName(cycle: BillingCycle): string {
  const names: Record<BillingCycle, string> = {
    weekly: "Weekly",
    monthly: "Monthly",
    quarterly: "Quarterly",
    annual: "Yearly",
    trial: "Free trial",
    unknown: "—"
  };
  return names[cycle];
}

// F117: null for a trial or an unknown cycle. There is no recurring yearly
// figure to state (the same rule as @zeno/shared's monthlyAmount, which gives
// those cycles no recurring amount); this used to multiply them by 12.
function formatAnnualEquivalent(amountMinor: number, cycle: BillingCycle): number | null {
  if (cycle === "annual") return amountMinor;
  if (cycle === "weekly") return amountMinor * 52;
  if (cycle === "quarterly") return amountMinor * 4;
  if (cycle === "monthly") return amountMinor * 12;
  return null;
}

// CHANGE 6: charge history derived from the subscription's billing cadence,
// stepping back from its most recent charge — lastChargedDate when known from a
// receipt, else the renewal date — to when Zeno started tracking it (createdAt).
// Honestly empty when there's no basis (brand-new sub, trial, unknown cycle).
// The screen labels it "estimated" when we only have the cadence, not a receipt.
const DAY_MS = 24 * 60 * 60 * 1000;

// F116: the k-th charge before `ref`, counted from ref itself with the day
// clamped to the target month. Stepping from the previous result with
// Date.UTC(y, m - 1, d) rolled "31 February" into 3 March, so a charge on the
// 31st listed 31 Mar, 3 Mar, 3 Feb, 3 Jan (measured) instead of 31 Mar, 28 Feb, 31 Jan.
function chargeBefore(ref: Date, cycle: BillingCycle, k: number): Date {
  if (cycle === "weekly") return new Date(ref.getTime() - 7 * k * DAY_MS);
  const months = (cycle === "annual" ? 12 : cycle === "quarterly" ? 3 : 1) * k;
  const firstOfTarget = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() - months, 1));
  const daysInTarget = new Date(Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(firstOfTarget.getUTCFullYear(), firstOfTarget.getUTCMonth(), Math.min(ref.getUTCDate(), daysInTarget), ref.getUTCHours(), ref.getUTCMinutes(), ref.getUTCSeconds()));
}

function buildChargeHistory(sub: Subscription): { date: string; amountMinor: number }[] {
  if (sub.price.amountMinor <= 0 || sub.billingCycle === "trial" || sub.billingCycle === "unknown") return [];
  const ref = sub.lastChargedDate ?? sub.nextRenewalDate;
  if (!ref) return [];
  const refDate = new Date(ref);
  if (Number.isNaN(refDate.getTime())) return [];
  const createdMs = Date.parse(sub.createdAt);
  const nowMs = Date.now();

  // A receipt can predate setup. Only inferred entries need the tracking cutoff.
  if (sub.lastChargedDate) {
    if (refDate.getTime() > nowMs) return [];
    if (refDate.getTime() < createdMs) {
      return [{ date: formatShortDate(ref), amountMinor: sub.price.amountMinor }];
    }
  }

  // Walk back to the most recent charge on or before today.
  let k = 0;
  while (chargeBefore(refDate, sub.billingCycle, k).getTime() > nowMs && k < 120) k += 1;

  const entries: { date: string; amountMinor: number }[] = [];
  for (let cursor = chargeBefore(refDate, sub.billingCycle, k); cursor.getTime() >= createdMs && cursor.getTime() <= nowMs && entries.length < 12 && k < 240; cursor = chargeBefore(refDate, sub.billingCycle, ++k)) {
    entries.push({ date: formatShortDate(cursor.toISOString()), amountMinor: sub.price.amountMinor });
  }
  return entries;
}

const billingCycleOptions: BillingCycle[] = ["weekly", "monthly", "quarterly", "annual", "trial", "unknown"];

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function SubscriptionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { theme } = useZenoTheme();
  // The fixed bar at the bottom sits ABOVE the system navigation bar: with the
  // three-button bar a fixed 40 left the button half under it.
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const {
    subscriptions,
    priceHistory,
    notificationSettings,
    updateNotificationSettings,
    updateSubscription,
    deleteSubscription,
    pauseSubscription,
    resumeSubscription,
    markVerifiedCancelled,
    markStillCharging
  } = useSubscriptionStore();

  const subscription = subscriptions.find((item) => item.id === id);
  const checkDue = useCancellationCheckDue(subscription);
  const [deferredRenewal, setDeferredRenewal] = useState<string>();
  const [menuVisible, setMenuVisible]         = useState(false);
  const [isEditing, setIsEditing]             = useState(false);
  const [notesModalVisible, setNotesModal]    = useState(false);
  const [draftNote, setDraftNote]             = useState("");
  const [clientOnly, setClientOnly] = useState(false);
  const [client, setClient] = useState("");
  const [projectEnd, setProjectEnd] = useState("");
  const [reimbursable, setReimbursable] = useState(false);
  const [editedName, setEditedName]           = useState(subscription?.name ?? "");
  const [amount, setAmountText]               = useState(subscription ? minorToAmountText(subscription.price.amountMinor) : "0.00");
  // C01: the currency can be corrected here (an older entry may have been
  // saved as dollars when it was rupees). The amount is never converted: after
  // a currency change the person confirms the number, or types the real one.
  const [editCurrency, setEditCurrency]       = useState<CurrencyCode>(subscription?.price.currency ?? "USD");
  const [amountNeedsCheck, setAmountNeedsCheck] = useState(false);
  const [billingCycle, setBillingCycle]       = useState<BillingCycle>(subscription?.billingCycle ?? "monthly");
  const [renewalDate, setRenewalDate]         = useState(subscription?.nextRenewalDate?.slice(0, 10) ?? "");
  // Set by a save the date blocked, so its reason then shows under the field too.
  const [renewalDateTried, setRenewalDateTried] = useState(false);

  // ── Not found ──
  if (!subscription) {
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <SafeAreaView style={styles.safeArea} edges={["top"]}>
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
  const service = sub.serviceSlug ? findServiceBySlug(sub.serviceSlug) : undefined;
  const daysRemaining = getDaysRemaining(sub.nextRenewalDate);
  const settings = notificationSettings[sub.id] ?? { sevenDay: true, threeDay: true, dayOf: true };
  const chargeHistory = buildChargeHistory(sub);
  const annualMinor = formatAnnualEquivalent(sub.price.amountMinor, sub.billingCycle);
  // Each recorded price in the currency it was recorded in (a correction from
  // USD to INR must not repaint the old dollar row as rupees).
  const prices = withEntryCurrencies(priceHistory[sub.id] ?? [], sub.price.currency);
  // C01: what a non-monthly plan averages per month. A planning figure, shown
  // beside the real charge and labelled as an average: ₹499 a year is ₹499 on
  // the renewal date, not ₹41.58 twelve times.
  const monthlyEquivalentMinor = annualMinor !== null && sub.billingCycle !== "monthly" ? monthlyAmount(sub) : null;
  const annualSaving = annualMinor !== null && service?.defaultAnnualPrice && service.defaultAnnualPrice.currency === sub.price.currency && sub.billingCycle === "monthly"
    ? annualMinor - service.defaultAnnualPrice.amountMinor
    : null;

  const urgencyColor = daysRemaining !== null && daysRemaining <= 3 ? theme.danger : theme.warning;
  const [amountWhole, amountDecimal] = (sub.price.amountMinor / 100).toFixed(2).split(".");

  // ── Handlers (logic unchanged) ──
  function handleDelete() {
    setMenuVisible(false);
    Alert.alert("Delete subscription?", `${sub.name} will be removed from Zeno.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void cancelNotificationsForSubscription(sub.id);
          deleteSubscription(sub.id);
          router.replace("/dashboard");
        }
      }
    ]);
  }

  // F118: the form is filled from the subscription AS IT IS NOW, when editing
  // starts. The fields used to be seeded once by useState on the first render,
  // which came before storage had loaded when the page was opened at a cold
  // start (a notification, a link): the form then showed no name, $0.00 and
  // no date for a subscription that had all three.
  function startEditing(projectOnly = false) {
    setClientOnly(projectOnly);
    setClient(sub.project?.client ?? "");
    setProjectEnd(sub.project?.endDate ?? "");
    setReimbursable(sub.project?.reimbursable ?? false);
    setEditedName(sub.name);
    setAmountText(minorToAmountText(sub.price.amountMinor));
    setEditCurrency(sub.price.currency);
    setAmountNeedsCheck(false);
    setBillingCycle(sub.billingCycle);
    setRenewalDate(sub.nextRenewalDate?.slice(0, 10) ?? "");
    setRenewalDateTried(false);
    setIsEditing(true);
  }

  /** Typing an amount is the person stating it in the currency shown. */
  function setAmount(text: string) {
    setAmountText(text);
    setAmountNeedsCheck(false);
  }

  function chooseCurrency(next: CurrencyCode) {
    if (next === editCurrency) return;
    setEditCurrency(next);
    // Back to the saved currency with the saved amount: nothing to confirm.
    setAmountNeedsCheck(!(next === sub.price.currency && amountTextToMinor(amount) === sub.price.amountMinor));
  }

  // F160: a paused plan's menu offers Resume (the pause used to be one-way).
  const paused = sub.status === "paused";
  const pauseLabel = paused ? "Resume subscription" : "Pause subscription";
  const togglePause = () => (paused ? resumeSubscription(sub.id) : pauseSubscription(sub.id));

  function openMenu() {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          options: ["Edit", pauseLabel, "Delete", "Cancel"],
          cancelButtonIndex: 3,
          destructiveButtonIndex: 2
        },
        (index) => {
          if (index === 0) startEditing();
          else if (index === 1) { togglePause(); }
          else if (index === 2) handleDelete();
        }
      );
    } else {
      setMenuVisible(true);
    }
  }

  // Offered only on a plan that has client details, which the caller passes in.
  function shareClient(clientName: string) {
    const { count, csv } = clientExport(subscriptions, clientName);
    Alert.alert("Share client CSV?", `${clientName} · ${count} plan(s). Includes prices, dates and reimbursement flags. Personal notes are excluded.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Share CSV", onPress: () => {
        void Share.share({ message: csv, title: "Zeno client subscriptions" })
          .catch(() => Alert.alert("Couldn’t share the CSV", "Try again from this subscription."));
      } }
    ]);
  }

  /** Why the edited renewal date can't be saved, or null. Only a changed date is checked. */
  function renewalDateProblem(): string | null {
    const savedRenewalDay = sub.nextRenewalDate?.slice(0, 10) ?? "";
    if (renewalDate.trim() === savedRenewalDay) return null;
    const check = parseRenewalDay(renewalDate);
    if (check.ok) return null;
    if (check.problem === "missing") {
      return `Zeno can't remove a renewal date. Type the next renewal, or cancel the edit to keep ${savedRenewalDay}.`;
    }
    if (check.problem === "in_the_past") return "The next renewal can't be in the past. Use today or a later date.";
    return "Use a real date in the YYYY-MM-DD format, e.g. 2026-08-01.";
  }

  function saveEdit() {
    if (clientOnly && projectEnd && !isIsoDay(projectEnd)) {
      Alert.alert("Check the project end date", "Enter a real date in YYYY-MM-DD format.");
      return;
    }
    if (clientOnly && !client.trim() && (projectEnd || reimbursable)) {
      Alert.alert("Enter a client name", "Add a client or clear the project details.");
      return;
    }
    if (clientOnly) {
      updateSubscription(sub.id, {
        project: client.trim() ? { client: client.trim(), endDate: projectEnd || undefined, reimbursable } : null
      });
      setIsEditing(false);
      return;
    }
    // Read from the text exactly; parseFloat took "1,99" as 1 and rounded through a float.
    const amountMinorValue = amountTextToMinor(amount);
    if (amountMinorValue === null) {
      Alert.alert("Enter a price", `Type the amount in ${editCurrency} as a number greater than zero, like 499 or 19.99.`);
      return;
    }
    if (amountNeedsCheck) {
      Alert.alert("Check the amount", `You changed the currency to ${editCurrency}. Confirm that ${amount.trim()} is what you pay in ${editCurrency}, or type the real amount. Zeno does not convert it.`);
      return;
    }
    // C01 review 04/05: a CHANGED date passes the add screen's rules (a real
    // day, today or later in the person's own day); an unchanged one, even an
    // older record's past date, is left exactly as stored. A blank date is
    // refused: the update keeps the old date for a missing one, so a cleared
    // field used to save silently with the old schedule still in place.
    // Stored as a UTC day (F115, F182), like the add screen and imports.
    const renewalProblem = renewalDateProblem();
    if (renewalProblem) {
      setRenewalDateTried(true);
      Alert.alert("Check the renewal date", renewalProblem);
      return;
    }
    // Only a date the person changed is written. The form shows the display
    // copy (an old date rolled forward to its next occurrence), and saving that
    // back used to overwrite the stored date on an unrelated edit.
    const renewalCheck = renewalDate.trim() !== (sub.nextRenewalDate?.slice(0, 10) ?? "") ? parseRenewalDay(renewalDate) : null;
    updateSubscription(sub.id, {
      name: editedName.trim() || sub.name,
      amountMinor: amountMinorValue,
      ...(editCurrency !== sub.price.currency ? { currency: editCurrency } : {}),
      billingCycle,
      ...(renewalCheck?.ok ? { nextRenewalDate: renewalCheck.iso } : {})
    });
    setIsEditing(false);
  }

  function toggleNotification(key: Exclude<keyof SubscriptionNotificationSettings, "keptRenewal">, value: boolean) {
    // The root scheduler applies the master switch, quiet hours and per-item preferences together.
    updateNotificationSettings(sub.id, { [key]: value });
  }

  function saveNote() {
    updateSubscription(sub.id, { notes: draftNote.trim() });
    setNotesModal(false);
  }

  // ── JSX ──
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          style={{ backgroundColor: theme.background }}
        >
          {/* Nav bar */}
          <View style={styles.navBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isEditing ? "Stop editing" : "Go back"}
              style={styles.backBtn}
              onPress={() => isEditing ? setIsEditing(false) : router.back()}
            >
              <ChevronLeft size={22} color={theme.primary} strokeWidth={2} />
              <Text style={styles.backText}>Back</Text>
            </Pressable>
            <Text style={styles.navTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{isEditing ? clientOnly ? "Client work" : "Edit subscription" : sub.name}</Text>
            {isEditing ? (
              // Spacer balancing the back button so the title stays centered —
              // the single save affordance is the button at the form's end.
              <View style={{ minWidth: 60 }} />
            ) : (
              <Pressable accessibilityRole="button" accessibilityLabel="More options" hitSlop={8} onPress={openMenu} style={{ minWidth: 60, alignItems: "flex-end" }}>
                <MoreHorizontal size={22} color={theme.primary} strokeWidth={2} />
              </Pressable>
            )}
          </View>

          {isEditing ? (
            /* ── Edit mode — assembled from the Zeno design-system primitives.
                 Catalog smart-search deliberately absent: the service link is
                 fixed at creation; editing changes this subscription's own
                 fields only. ── */
            <View style={{ paddingHorizontal: 16, paddingBottom: 40, rowGap: 12 }}>
              {!clientOnly ? <>
              <Card>
                <Input
                  label="Name"
                  value={editedName}
                  onChangeText={setEditedName}
                  placeholder="Subscription name"
                />
              </Card>

              <Card>
                <Input
                  label="Price"
                  prefix={currencySymbol(editCurrency)}
                  mono
                  keyboardType="decimal-pad"
                  value={amount}
                  onChangeText={setAmount}
                />
                <Text style={[styles.editLabel, { marginTop: 12 }]}>Currency</Text>
                <View style={styles.cycleRow} accessibilityRole="radiogroup">
                  {CURRENCY_CODES.map((code) => (
                    <Pressable
                      key={code}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: editCurrency === code }}
                      accessibilityLabel={`Currency ${code}`}
                      onPress={() => chooseCurrency(code)}
                      style={[styles.cyclePill, editCurrency === code && styles.cyclePillActive]}
                    >
                      <Text style={[styles.cycleText, editCurrency === code && styles.cycleTextActive]}>{code}</Text>
                    </Pressable>
                  ))}
                </View>
                {amountNeedsCheck ? (
                  <View style={{ marginTop: 12, gap: 8 }} accessibilityLiveRegion="polite">
                    <Text style={styles.urgencySub}>
                      You changed the currency to {editCurrency}. Zeno does not convert amounts. Is {amount.trim()} what you pay in {editCurrency}?
                    </Text>
                    <Button variant="secondary" size="md" accessibilityLabel={`Yes, the amount is in ${editCurrency}`} onPress={() => setAmountNeedsCheck(false)}>
                      {`Yes, ${amountTextToMinor(amount) !== null ? formatMoney(amountTextToMinor(amount)!, editCurrency) : `${amount.trim()} ${editCurrency}`}`}
                    </Button>
                    <Text style={styles.urgencySub}>Or type the amount you pay in {editCurrency}.</Text>
                  </View>
                ) : null}
              </Card>

              <Card>
                <Text style={styles.editLabel}>Billing cycle</Text>
                <View style={styles.cycleRow}>
                  {billingCycleOptions.map((option) => (
                    <Pressable
                      key={option}
                      accessibilityRole="button"
                      accessibilityState={{ selected: billingCycle === option }}
                      accessibilityLabel={`Billing cycle ${option}`}
                      onPress={() => setBillingCycle(option)}
                      style={[styles.cyclePill, billingCycle === option && styles.cyclePillActive]}
                    >
                      <Text style={[styles.cycleText, billingCycle === option && styles.cycleTextActive]}>{option}</Text>
                    </Pressable>
                  ))}
                </View>
              </Card>

              <Card>
                <Input
                  label="Next renewal"
                  hint="YYYY-MM-DD"
                  value={renewalDate}
                  onChangeText={setRenewalDate}
                  error={renewalDateTried ? renewalDateProblem() ?? undefined : undefined}
                  placeholder="2026-08-01"
                />
              </Card>

              </> : (
              <Card>
                <View style={{ gap: 12 }}>
                  <Text style={styles.urgencyTitle}>Project details</Text>
                  <Input label="Client name" value={client} onChangeText={setClient} placeholder="Studio North" />
                  <Input label="Project end date" value={projectEnd} onChangeText={setProjectEnd} placeholder="YYYY-MM-DD" />
                  <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                    <Text style={styles.urgencyTitle}>Reimbursable</Text>
                    <Switch accessibilityLabel="Mark as reimbursable" value={reimbursable} onValueChange={setReimbursable} />
                  </View>
                  <Text style={styles.urgencySub}>The end date is for review only. Renewals and budget totals stay unchanged.</Text>
                  {sub.project ? <Button variant="ghost" size="md" onPress={() => {
                    setClient(""); setProjectEnd(""); setReimbursable(false);
                  }}>Remove client details</Button> : null}
                </View>
              </Card>

              )}
              <Button variant="primary" size="lg" fullWidth onPress={saveEdit}>
                Save changes
              </Button>
            </View>
          ) : (
            /* ── Detail view ── */
            <>
              {/* Hero */}
              <View style={styles.hero}>
                <ServiceAvatar name={sub.name} size={72} />

                <Text style={[styles.heroName, { marginTop: 16 }]}>{sub.name}</Text>

                <View style={styles.chipRow}>
                  <View style={styles.categoryChip}>
                    <Text style={styles.categoryChipText}>{sub.category.replace("_", " ")}</Text>
                  </View>
                  {service?.cancellationDifficulty === "dark_pattern" ? (
                    <View style={styles.dangerChip}>
                      <AlertTriangle size={12} color={theme.danger} strokeWidth={2} />
                      <Text style={styles.dangerChipText}>Dark pattern</Text>
                    </View>
                  ) : null}
                  {sub.status === "trial" || sub.billingCycle === "trial" ? (
                    <View style={styles.trialChip}>
                      <Text style={styles.trialChipText}>Free Trial</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.amountRow}>
                  <Text style={[styles.amountCurrency, sub.status === "cancelled" ? styles.amountVoided : null]}>{currencySymbol(sub.price.currency)}</Text>
                  <Text style={[styles.amountWhole, sub.status === "cancelled" ? styles.amountVoided : null]}>{amountWhole}</Text>
                  <Text style={[styles.amountDecimal, sub.status === "cancelled" ? styles.amountVoided : null]}>.{amountDecimal}</Text>
                </View>
                <Text style={styles.amountPeriod}>{billingSuffix(sub.billingCycle)}</Text>

                {sub.status === "cancelled" ? (
                  <View style={{ marginTop: 14 }}>
                    <Stamp tone="neutral" size="md" angle={7} animate>
                      Cancelled
                    </Stamp>
                  </View>
                ) : null}
              </View>

              {/* Cancellation verification lifecycle (CHANGE 4) */}
              {sub.status === "pending" ? (
                <View style={[styles.verifyBanner, { backgroundColor: theme.surfaceAlt }]}>
                  <View style={styles.verifyTop}>
                    <Clock size={20} color={theme.secondary} strokeWidth={2} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.verifyTitle}>{checkDue ? "Check your statement" : "Cancellation pending"}</Text>
                      <Text style={styles.verifyBody}>
                        {checkDue
                          ? "Did you find another charge? If you’re unsure, leave this pending and check again later."
                          : `Check your statement after ${formatShortDate(sub.cancellationVerifyBy ?? sub.nextRenewalDate)} and record the result here.`}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.verifyActions}>
                    {checkDue ? (
                      <Pressable accessibilityRole="button" style={[styles.verifyBtn, { backgroundColor: theme.success }]} onPress={() => markVerifiedCancelled(sub.id)}>
                        <Text style={[styles.verifyBtnText, { color: theme.onPrimary }]}>I found no charge</Text>
                      </Pressable>
                    ) : null}
                    <Pressable accessibilityRole="button" style={[styles.verifyBtn, { backgroundColor: theme.dangerSurface }]} onPress={() => markStillCharging(sub.id)}>
                      <Text style={[styles.verifyBtnText, { color: theme.dangerText }]}>I was charged again</Text>
                    </Pressable>
                  </View>
                </View>
              ) : sub.status === "attention" ? (
                <View style={[styles.verifyBanner, { backgroundColor: theme.dangerSurface }]}>
                  <View style={styles.verifyTop}>
                    <AlertTriangle size={20} color={theme.danger} strokeWidth={2} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.verifyTitle}>Still being charged</Text>
                      <Text style={styles.verifyBody}>A charge appeared after you cancelled. Let&apos;s stop it.</Text>
                    </View>
                  </View>
                  <View style={styles.verifyActions}>
                    <Pressable accessibilityRole="button" style={[styles.verifyBtn, { backgroundColor: theme.danger }]} onPress={() => router.push(`/subscription/cancel/${sub.id}` as never)}>
                      <Text style={[styles.verifyBtnText, { color: theme.onPrimary }]}>Re-open cancellation help</Text>
                    </Pressable>
                  </View>
                </View>
              ) : sub.status === "cancelled" ? (
                <View style={[styles.verifyBanner, { backgroundColor: theme.successSurface }]}>
                  <View style={styles.verifyTop}>
                    <CircleCheck size={20} color={theme.success} strokeWidth={2} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.verifyTitle}>Marked cancelled</Text>
                      <Text style={styles.verifyBody}>Check your statement or billing account to confirm payments stopped.</Text>
                    </View>
                  </View>
                </View>
              ) : null}

              {/* Urgency banner */}
              {(sub.status === "active" || sub.status === "trial") && daysRemaining !== null && daysRemaining <= 7 ? (
                <View style={styles.urgencyCard}>
                  <View style={[styles.urgencyTopBar, { backgroundColor: urgencyColor }]} />
                  <View style={styles.urgencyBody}>
                    <View
                      style={[styles.urgencyIconWrap, {
                        backgroundColor: daysRemaining <= 3 ? theme.dangerSurface : theme.warningSurface
                      }]}
                      accessible={false}
                      importantForAccessibility="no-hide-descendants"
                    >
                      {daysRemaining <= 3
                        ? <AlertTriangle size={18} color={theme.danger} strokeWidth={2} />
                        : <Bell size={18} color={theme.warning} strokeWidth={2} />}
                    </View>
                    <View style={styles.urgencyTextWrap}>
                      <Text style={styles.urgencyTitle}>
                        Renews {daysRemaining === 0 ? "" : "in "}{formatDaysLabel(daysRemaining)}
                      </Text>
                      <Text style={styles.urgencySub}>
                        {formatMoney(sub.price.amountMinor, sub.price.currency)} expected on {formatShortDate(sub.nextRenewalDate)}
                      </Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Cancel ${sub.name}`}
                      style={styles.urgencyCancelBtn}
                      onPress={() => router.push(`/subscription/cancel/${sub.id}` as never)}
                    >
                      <Text style={styles.urgencyCancelText}>Cancel</Text>
                    </Pressable>
                  </View>
                  {sub.nextRenewalDate && settings.keptRenewal !== sub.nextRenewalDate && deferredRenewal !== sub.nextRenewalDate ? (
                    <View style={{ gap: 8, padding: 14 }}>
                      <Text style={styles.urgencyTitle}>Would you renew {sub.name}?</Text>
                      <Text style={styles.urgencySub}>Keep dismisses this review for one renewal. Your reminders stay the same.</Text>
                      <Button variant="secondary" size="md" onPress={() => updateNotificationSettings(sub.id, { keptRenewal: sub.nextRenewalDate })}>Keep</Button>
                      <Button variant="ghost" size="md" onPress={() => setDeferredRenewal(sub.nextRenewalDate)}>Review later</Button>
                    </View>
                  ) : null}
                </View>
              ) : null}

              {/* The facts, as ledger lines. The DS deletes the stat-card trio:
                  rules and type carry these, not three little tiles. */}
              <View style={{ paddingHorizontal: 20, paddingTop: 10 }}>
                <LedgerLine
                  label="Next payment"
                  sub={formatShortDate(sub.nextRenewalDate).toUpperCase()}
                  value={formatDaysLabel(daysRemaining)}
                  valueColor={
                    daysRemaining === null ? theme.text : daysRemaining <= 3 ? theme.danger : daysRemaining <= 7 ? theme.warning : theme.text
                  }
                />
                <LedgerLine label="Billing cycle" value={getCycleName(sub.billingCycle)} />
                <LedgerLine label="Per year" sub={annualMinor !== null ? "AT CURRENT RATE" : "NO SET CYCLE"} value={annualMinor !== null ? formatMoney(annualMinor, sub.price.currency) : "—"} />
                {monthlyEquivalentMinor !== null ? (
                  <LedgerLine label="Monthly equivalent" sub="AN AVERAGE, NOT A CHARGE" value={formatMoney(monthlyEquivalentMinor, sub.price.currency)} />
                ) : null}
                {annualSaving !== null && annualSaving > 0 ? (
                  // money-positive — the one green figure on this page
                  <LedgerLine
                    label="Yearly difference"
                    sub="CATALOG ESTIMATE"
                    value={formatMoney(annualSaving, sub.price.currency)}
                    valueColor={theme.stampVerified}
                    strong
                  />
                ) : null}
              </View>

              {prices.length > 1 ? (
                <>
                  <SectionHead>Recorded prices</SectionHead>
                  <View style={{ paddingHorizontal: 20 }}>
                    <Text style={styles.urgencySub}>Latest {Math.min(5, prices.length)} entries in Zeno. Dates show when you recorded a price.</Text>
                    {prices.slice(-5).reverse().map((point, index) => (
                      <LedgerLine key={point.at + index} label={point.at.slice(0, 10)}
                        sub={point.currencyChanged ? "CURRENCY CORRECTED" : point.cycleChanged ? "CYCLE CHANGED" : undefined}
                        value={formatMoney(point.amountMinor, point.currency)} />
                    ))}
                  </View>
                </>
              ) : null}
              {/* CHARGE HISTORY — the ledger table */}
              <SectionHead
                right={
                  chargeHistory.length > 0 ? (
                    <Text style={{ fontFamily: fonts.mono.regular, fontSize: 9.5, letterSpacing: 1, color: theme.quietText }}>
                      {chargeHistory.length} {chargeHistory.length === 1 ? "ENTRY" : "ENTRIES"}
                    </Text>
                  ) : undefined
                }
              >
                Charge history
              </SectionHead>
              {chargeHistory.length === 0 ? (
                <View style={{ paddingHorizontal: 20, paddingTop: 6 }}>
                  <Text style={{ fontFamily: fonts.sans.regular, fontSize: 13.5, color: theme.quietText, lineHeight: 20 }}>
                    No charges logged yet. Estimates start when you begin tracking this subscription.
                  </Text>
                </View>
              ) : (
                <View style={{ paddingHorizontal: 20 }}>
                  {sub.lastChargedDate ? (
                    <Text style={styles.urgencySub}>Last recorded charge on {sub.lastChargedDate.slice(0, 10)}. Earlier dates are estimates. Amounts use your current price.</Text>
                  ) : (
                    <Text style={{ fontFamily: fonts.mono.regular, fontSize: 9.5, letterSpacing: 0.8, color: theme.quietText, paddingBottom: 6 }}>
                      ESTIMATED FROM YOUR BILLING CYCLE
                    </Text>
                  )}
                  <ColumnHeads left="DATE" right="AMOUNT" style={{ paddingHorizontal: 0, paddingBottom: 6 }} />
                  {chargeHistory.map((entry, index) => (
                    <LedgerLine
                      key={`${index}-${entry.date}`}
                      label={entry.date.toUpperCase()}
                      value={formatMoney(entry.amountMinor, sub.price.currency)}
                    />
                  ))}
                </View>
              )}

              <Text style={styles.sectionLabel}>BILLED THROUGH</Text>
              <View style={[styles.groupCard, { padding: 16 }]}>
                <BillingSource subscription={sub} onChange={route => updateSubscription(sub.id, { billedThrough: route })} />
              </View>

              <Text style={styles.sectionLabel}>CLIENT WORK</Text>
              <View style={[styles.groupCard, { padding: 16, gap: 10 }]}>
                {sub.project ? <>
                  <Text style={styles.urgencyTitle}>{sub.project.client}</Text>
                  <Text style={styles.urgencySub}>{sub.project.reimbursable ? "Reimbursable" : "Not reimbursable"}{sub.project.endDate ? ` · Ends ${sub.project.endDate}` : ""}</Text>
                  {projectHandoffReview(sub) ? (
                    <Text style={styles.urgencyTitle}>{projectHandoffReview(sub)!.message}</Text>
                  ) : null}
                  <Button variant="secondary" size="md" onPress={() => shareClient(sub.project!.client)}>Export client CSV</Button>
                </> : null}
                <Button variant="ghost" size="md" onPress={() => startEditing(true)}>{sub.project ? "Edit client details" : "Add client details"}</Button>
              </View>

              {/* Notifications */}
              <Text style={styles.sectionLabel}>NOTIFICATIONS</Text>
              <View style={styles.groupCard}>
                {[
                  { label: "7-day reminder", sub2: "Reminder before renewal week", key: "sevenDay" as const, value: settings.sevenDay },
                  { label: "3-day reminder", sub2: "Final warning before charge",  key: "threeDay" as const, value: settings.threeDay },
                  { label: "Charge day alert", sub2: "Reminder on the expected renewal date",  key: "dayOf"    as const, value: settings.dayOf }
                ].map((row, i, arr) => (
                  <View key={row.key}>
                    <View style={styles.notifRow}>
                      <View style={styles.notifIconWrap} accessible={false} importantForAccessibility="no-hide-descendants">
                        {row.value ? <Bell size={18} color={theme.warning} strokeWidth={2} /> : <BellOff size={18} color={theme.mutedText} strokeWidth={2} />}
                      </View>
                      <View style={styles.notifTextWrap}>
                        <Text style={styles.notifLabel}>{row.label}</Text>
                        <Text style={styles.notifSub}>{row.sub2}</Text>
                      </View>
                      <Switch
                        accessibilityRole="switch"
                        accessibilityLabel={row.label}
                        value={row.value}
                        onValueChange={(val) => void toggleNotification(row.key, val)}
                        trackColor={{ false: theme.surfaceAlt, true: theme.success }}
                        thumbColor={theme.onPrimary}
                      />
                    </View>
                    {i < arr.length - 1 ? <View style={styles.fullSep} /> : null}
                  </View>
                ))}
              </View>

              {/* Notes */}
              <Text style={styles.sectionLabel}>NOTES</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={sub.notes ? "Edit note" : "Add a note"}
                style={styles.noteCard}
                onPress={() => { setDraftNote(sub.notes ?? ""); setNotesModal(true); }}
              >
                {sub.notes ? (
                  <Text style={styles.noteText}>{sub.notes}</Text>
                ) : (
                  <Text style={styles.noteAdd}>+ Add a note</Text>
                )}
              </Pressable>
            </>
          )}
        </ScrollView>

        {/* Fixed bottom button */}
        {!isEditing && (sub.status === "active" || sub.status === "trial" || sub.status === "paused") ? (
          <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom + 12, 24) }]}>
            {sub.status === "paused" ? (
              <View style={styles.pausedBtn}>
                <Text style={styles.pausedBtnText}>Subscription Paused</Text>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                style={styles.dangerBtn}
                onPress={() => router.push(`/subscription/cancel/${sub.id}` as never)}
              >
                <Text style={styles.dangerBtnText}>Cancel Subscription</Text>
              </Pressable>
            )}
          </View>
        ) : null}
      </SafeAreaView>

      {/* Android action menu */}
      <AppModal transparent visible={menuVisible} animationType="fade" onRequestClose={() => setMenuVisible(false)}>
        <Pressable accessibilityRole="button" accessibilityLabel="Close menu" style={styles.menuBackdrop} onPress={() => setMenuVisible(false)}>
          <View style={styles.menuCard}>
            <Pressable accessibilityRole="button" style={styles.menuItem} onPress={() => { setMenuVisible(false); startEditing(); }}>
              <Text style={styles.menuItemText}>Edit</Text>
            </Pressable>
            <View style={styles.menuSep} />
            <Pressable accessibilityRole="button" style={styles.menuItem} onPress={() => { togglePause(); setMenuVisible(false); }}>
              <Text style={styles.menuItemText}>{pauseLabel}</Text>
            </Pressable>
            <View style={styles.menuSep} />
            <Pressable accessibilityRole="button" style={styles.menuItem} onPress={handleDelete}>
              <Text style={[styles.menuItemText, { color: theme.dangerText }]}>Delete</Text>
            </Pressable>
          </View>
        </Pressable>
      </AppModal>

      {/* Notes modal */}
      <AppModal transparent visible={notesModalVisible} animationType="slide" onRequestClose={() => setNotesModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.notesModalCard}>
            <Text style={styles.notesModalTitle}>Edit note</Text>
            <TextInput
              value={draftNote}
              onChangeText={setDraftNote}
              multiline
              placeholder="Add renewal details, cancellation context, or why you keep it."
              placeholderTextColor={theme.quietText}
              style={styles.notesInput}
              selectionColor={theme.primary}
              accessibilityLabel="Note"
            />
            <View style={styles.notesActions}>
              <Pressable accessibilityRole="button" style={styles.secondaryBtn} onPress={() => setNotesModal(false)}>
                <Text style={styles.secondaryBtnText}>Cancel</Text>
              </Pressable>
              <Pressable accessibilityRole="button" style={styles.primaryBtn} onPress={saveNote}>
                <Text style={styles.primaryBtnText}>Save</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </AppModal>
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
      // The title is laid over the bar, so without this the "More options"
      // button sat right after Back, beside the title, instead of at the edge.
      justifyContent: "space-between",
      paddingHorizontal: spacing.screenH,
      paddingTop: 16,
      paddingBottom: 12,
      borderBottomWidth: 0.5,
      borderBottomColor: theme.border
    },
    backBtn: { flexDirection: "row", alignItems: "center", gap: 4, minWidth: 60 },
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
    dotsText: { fontSize: 22, color: theme.primary, letterSpacing: 2, textAlign: "right", minWidth: 60 },

    // Not found
    notFoundWrap: { flex: 1, alignItems: "center", justifyContent: "center", padding: 24 },
    notFoundText: { ...typography.title3, color: theme.text, marginBottom: 16 },

    // Hero
    hero: { alignItems: "center", paddingTop: 28, paddingBottom: 28, paddingHorizontal: spacing.screenH },
    heroAvatar: { width: 72, height: 72, borderRadius: 18, alignItems: "center", justifyContent: "center", marginBottom: 16 },
    heroAvatarText: { fontSize: 28, fontWeight: "800" },
    heroName: { ...typography.title2, color: theme.text, letterSpacing: -0.5, textAlign: "center", marginBottom: 8 },

    chipRow: { flexDirection: "row", gap: 8, justifyContent: "center", marginBottom: 24 },
    categoryChip: { paddingBottom: 3, borderBottomWidth: 2.5, borderBottomColor: theme.ruleStrong },
    categoryChipText: { ...typography.caption1, fontWeight: "500", color: theme.mutedText },
    dangerChip: { flexDirection: "row", alignItems: "center", gap: 4, paddingBottom: 3, borderBottomWidth: 2.5, borderBottomColor: theme.stampAlert },
    dangerChipText: { ...typography.caption1, fontFamily: fonts.sans.semibold, color: theme.dangerText },
    trialChip: { paddingBottom: 3, borderBottomWidth: 2.5, borderBottomColor: theme.warning },
    trialChipText: { ...typography.caption1, fontWeight: "600", color: theme.warningText },

    amountRow: { flexDirection: "row", alignItems: "baseline", gap: 2, justifyContent: "center" },
    amountCurrency: { fontSize: 22, fontWeight: "300", color: theme.mutedText, marginTop: 8 },
    amountWhole: { fontSize: 44, fontWeight: "700", color: theme.text, letterSpacing: -2 },
    amountDecimal: { fontSize: 22, fontWeight: "300", color: theme.mutedText },
    amountPeriod: { ...typography.footnote, color: theme.mutedText, marginTop: 4, textAlign: "center" },
    // A cancelled entry's amount is struck from the books, not deleted.
    amountVoided: { color: theme.quietText, textDecorationLine: "line-through" as const },

    // Urgency banner
    urgencyCard: { marginHorizontal: 16, marginBottom: 8, backgroundColor: theme.card, borderWidth: 1, borderColor: theme.rule, borderRadius: 12, overflow: "hidden" },
    urgencyTopBar: { height: 3 },
    urgencyBody: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
    urgencyIconWrap: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
    urgencyIconText: { fontSize: 18 },
    urgencyTextWrap: { flex: 1 },
    urgencyTitle: { ...typography.subheadline, color: theme.text },
    urgencySub: { ...typography.caption1, color: theme.mutedText, marginTop: 2 },
    urgencyCancelBtn: { backgroundColor: theme.card, borderWidth: 1.5, borderColor: theme.stampAlert, borderRadius: 8, paddingHorizontal: 14, paddingVertical: 7 },
    urgencyCancelText: { fontSize: 12, fontWeight: "700", color: theme.stampAlert },

    // Verification lifecycle banner (CHANGE 4)
    verifyBanner: { marginHorizontal: 16, marginBottom: 8, borderWidth: 1, borderColor: theme.rule, borderRadius: 12, padding: 16, gap: 12 },
    verifyTop: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
    verifyTitle: { ...typography.subheadline, fontFamily: fonts.sans.bold, color: theme.text },
    verifyBody: { ...typography.caption1, color: theme.mutedText, marginTop: 2, lineHeight: 18 },
    verifyActions: { flexDirection: "row", gap: 8 },
    verifyBtn: { flex: 1, borderRadius: 12, paddingVertical: 11, alignItems: "center", justifyContent: "center" },
    verifyBtnText: { fontSize: 14, fontFamily: fonts.sans.semibold },

    // Stats
    // Section label + grouped card
    sectionLabel: { ...typography.sectionHeader, color: theme.mutedText, paddingHorizontal: spacing.screenH, paddingBottom: 8, marginTop: 20 },
    groupCard: { marginHorizontal: 16, backgroundColor: theme.card, borderRadius: spacing.groupRadius, overflow: "hidden" },

    // History
    fullSep: { height: 0.5, backgroundColor: theme.border },
    // Notifications
    notifRow: { paddingHorizontal: 16, paddingVertical: 13, flexDirection: "row", alignItems: "center", gap: 14 },
    notifIconWrap: { width: 34, height: 34, borderRadius: 10, backgroundColor: theme.warningSurface, alignItems: "center", justifyContent: "center" },
    notifIcon: { fontSize: 18 },
    notifTextWrap: { flex: 1 },
    notifLabel: { ...typography.subheadline, color: theme.text },
    notifSub: { ...typography.caption1, color: theme.mutedText, marginTop: 1 },

    // Notes
    noteCard: { marginHorizontal: 16, backgroundColor: theme.card, borderWidth: 1, borderColor: theme.rule, borderRadius: 12, padding: 16 },
    noteText: { ...typography.subheadline, color: theme.text, lineHeight: 22 },
    noteAdd: { ...typography.subheadline, color: theme.primary },

    // Bottom bar
    bottomBar: {
      position: "absolute", bottom: 0, left: 0, right: 0, zIndex: 10, elevation: 8,
      backgroundColor: theme.background, paddingHorizontal: 16,
      paddingBottom: 24, paddingTop: 12,
      borderTopWidth: 0.5, borderTopColor: theme.border
    },
    dangerBtn: { backgroundColor: theme.background, borderWidth: 1.5, borderColor: theme.stampAlert, borderRadius: 12, paddingVertical: 16, alignItems: "center" },
    dangerBtnText: { fontSize: 17, fontWeight: "700", color: theme.stampAlert },
    cancelledBtn: { backgroundColor: theme.surfaceAlt, borderRadius: 14, paddingVertical: 17, alignItems: "center" },
    cancelledBtnText: { fontSize: 17, fontWeight: "500", color: theme.mutedText },
    pausedBtn: { backgroundColor: theme.warningSurface, borderRadius: 14, paddingVertical: 17, alignItems: "center" },
    pausedBtnText: { fontSize: 17, fontWeight: "500", color: theme.warningText },

    // Android menu
    menuBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: theme.overlay, padding: 16 },
    menuCard: { backgroundColor: theme.card, borderRadius: 16, overflow: "hidden" },
    menuItem: { paddingHorizontal: 20, paddingVertical: 16 },
    menuItemText: { ...typography.body, color: theme.text },
    menuSep: { height: 0.5, backgroundColor: theme.border },

    // Notes modal
    modalBackdrop: { flex: 1, backgroundColor: theme.overlay, justifyContent: "center", alignItems: "center", padding: 24 },
    notesModalCard: { width: "100%", backgroundColor: theme.card, borderRadius: 20, padding: 20 },
    notesModalTitle: { ...typography.headline, color: theme.text, marginBottom: 16 },
    notesInput: { ...typography.subheadline, color: theme.text, backgroundColor: theme.surfaceAlt, borderRadius: 12, padding: 14, minHeight: 100, textAlignVertical: "top" },
    notesActions: { flexDirection: "row", gap: 12, marginTop: 16 },
    secondaryBtn: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: "center", backgroundColor: theme.surfaceAlt },
    secondaryBtnText: { ...typography.callout, fontWeight: "600", color: theme.text },
    primaryBtn: { flex: 1, borderRadius: 14, paddingVertical: 12, alignItems: "center", backgroundColor: theme.primary },
    primaryBtnText: { ...typography.callout, fontWeight: "600", color: theme.onPrimary },

    // Edit mode — matches the design-system Input's own label typography so
    // the billing-cycle section reads like the Input-labelled sections.
    editLabel: { fontFamily: fonts.sans.semibold, fontSize: 14, color: theme.mutedText, marginBottom: 10 },
    cycleRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    cyclePill: { borderRadius: 20, borderWidth: 0.5, borderColor: theme.border, paddingHorizontal: 12, paddingVertical: 8 },
    cyclePillActive: { borderColor: theme.primary, backgroundColor: theme.primarySurface },
    cycleText: { ...typography.caption1, color: theme.mutedText, textTransform: "uppercase", fontWeight: "600" },
    cycleTextActive: { color: theme.primary }
  });
}

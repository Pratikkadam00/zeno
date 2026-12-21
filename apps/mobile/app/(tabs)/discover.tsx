import { services } from "@zeno/service-catalog";
import { todayLabel, type BillingCycle, type Subscription, type SubscriptionCategory } from "@zeno/shared";
import { ResponseType } from "expo-auth-session";
import * as Google from "expo-auth-session/providers/google";
import * as DocumentPicker from "expo-document-picker";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, ToastAndroid, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AppModal } from "../../src/security/AppModal";
import { useAuthStore } from "../../src/auth/authStore";
import { useSubscriptionStore } from "../../src/data/subscription-store";
import { importOutcomeMessage, parseCSV, StatementCurrencyError, AmbiguousStatementDate, StatementDateError } from "../../src/discovery/csvParser";
import { summarizeFoundMoney, toCurrencyCode } from "../../src/discovery/discovery-helpers";
import {
  connectGmail,
  disconnectGmailAccount,
  listConnectedGmailAccounts,
  scanAllGmailAccounts,
  type GmailAccount,
  type ParsedSubscription
} from "../../src/discovery/emailScanner";
import { useZenoTheme } from "../../src/theme/theme-provider";
import type { ThemeTokens } from "../../src/theme/tokens";
import { type as typography } from "../../src/theme/typography";
import { spacing } from "../../src/theme/spacing";
import { rollRenewalForward, withAlpha } from "../../src/utils/subscription-ui";
import { isAmountText } from "../../src/utils/amount-text";
import { formatMoney } from "../../src/utils/format";
import { isIsoDay } from "../../src/utils/iso-day";
import { shareText } from "../../src/utils/share";
import { recordFunnelEvent } from "../../src/api/client";
import { Check, ChevronDown, ChevronUp, FileSpreadsheet, MailSearch, Plus, Search, Share2, Upload } from "lucide-react-native";
import { ColumnHeads, ScanLine, ServiceAvatar, TearEdge } from "../../src/components/zeno";
import { askForRemindersAfterSave } from "../../src/notifications/reminder-ask";
import { fonts } from "../../src/theme/zeno";

// ─── Types ────────────────────────────────────────────────────────────────────

type DetectionSource = "Gmail" | "Bank import";
type ScanStatus = "idle" | "connecting" | "scanning" | "parsing";
type DetectedSubscription = ParsedSubscription & {
  localId: string;
  source: DetectionSource;
  selected: boolean;
  alreadyTracked?: boolean;
  scannedAt: number;
  renewalConfirmed?: boolean;
};

// ─── Constants ────────────────────────────────────────────────────────────────

const gmailScopes = ["https://www.googleapis.com/auth/gmail.readonly"];
// Google brand mark color — intentionally theme-invariant.
const GOOGLE_BRAND_BLUE = "#4285F4";

function getConfidenceColor(confidence: ParsedSubscription["confidence"], theme: ThemeTokens): string {
  if (confidence === "high") return theme.success;
  if (confidence === "medium") return theme.warning;
  return theme.quietText;
}

// D2 (locked): free tier tracks up to 10 subscriptions. Discovery results
// themselves are NEVER truncated (see handleImportCSV/handleScan below) — the
// cap applies only when selected results become actively tracked, so the
// rage-moment of a mid-scan paywall never coincides with the first-value
// moment of seeing everything a CSV/Gmail scan found.
const FREE_LIMIT = 10;

const exportGuides = [
  ["Chase", "Settings → Download Account Activity → CSV"],
  ["Bank of America", "Accounts → Download → CSV format"],
  ["Wells Fargo", "Accounts → Download Activity → Spreadsheet"],
  ["Other banks", "Look for Download or Export in statements section"]
];

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function DiscoverScreen() {
  const { theme } = useZenoTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { addSubscription, updateSubscription, subscriptions: tracked, homeCurrency, setRemindersEnabled } = useSubscriptionStore();
  const plan = useAuthStore((state) => state.plan);
  const trackedCount = tracked.filter((subscription) => subscription.status !== "cancelled").length;
  const remainingFreeSlots = plan === "free" ? Math.max(0, FREE_LIMIT - trackedCount) : Infinity;

  function matchesFor(item: DetectedSubscription) {
    const slug = services.find(service => service.id === item.serviceId)?.slug ?? item.serviceId;
    return tracked.filter(existing => existing.status !== "cancelled"
      && existing.price.currency === item.currency
      && (!item.billedThrough || !existing.billedThrough || item.billedThrough === existing.billedThrough)
      && ((slug && existing.serviceSlug === slug) || existing.name.trim().toLowerCase() === item.name.trim().toLowerCase()));
  }

  function annotateTracked(items: DetectedSubscription[]): DetectedSubscription[] {
    return items.map(item => matchesFor(item).length ? { ...item, alreadyTracked: true, selected: false } : item);
  }

  function reviewCharge(item: DetectedSubscription, existing: Subscription) {
    const charged = Date.parse(item.lastCharged);
    const afterRequest = existing.status === "pending" && existing.cancellationRequestedAt
      && charged > Date.parse(existing.cancellationRequestedAt);
    Alert.alert("Update tracked charge?",
      `${existing.name} · ${formatAmount(item.amount, item.currency)} on ${item.lastCharged.slice(0, 10)}. Only the latest charge date and known billing route will be updated.${afterRequest ? " This payment will be flagged for review." : ""}`,
      [{ text: "Back", style: "cancel" }, { text: "Update charge", onPress: () => {
        updateSubscription(existing.id, {
          lastChargedDate: item.lastCharged,
          billedThrough: item.billedThrough,
          source: item.source === "Gmail" ? "email" : existing.source,
          status: afterRequest ? "attention" : undefined
        });
        setResults(current => current.filter(row => row.localId !== item.localId));
      }}]);
  }
  const [accounts, setAccounts]           = useState<GmailAccount[]>([]);
  const [scanStatus, setScanStatus]       = useState<ScanStatus>("idle");
  const [scanProgress, setScanProgress]   = useState({ current: 0, total: 0 });
  const [results, setResults]             = useState<DetectedSubscription[]>([]);
  const [guidesOpen, setGuidesOpen]       = useState(false);
  const [editing, setEditing]             = useState<DetectedSubscription | null>(null);
  const [error, setError]                 = useState<string | null>(null);
  const lastHandledAuthUrl                = useRef<string | null>(null);
  const scanCancelled                     = useRef(false);
  const googleClientId                    = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? "";
  const googleIosClientId                 = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const googleAndroidClientId             = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
  const platformClientId = Platform.select({ ios: googleIosClientId, android: googleAndroidClientId });
  const gmailAvailable = Boolean((platformClientId ?? googleClientId).trim());

  const [request, response, promptAsync] = Google.useAuthRequest({
    clientId: googleClientId,
    // Native (public) OAuth clients per platform — NO client secret (PKCE below).
    // A secret must never ship in a mobile bundle (extractable from the APK/IPA).
    // On a native build these platform client IDs are used; see SECURITY.md.
    iosClientId: googleIosClientId,
    androidClientId: googleAndroidClientId,
    responseType: ResponseType.Code,
    scopes: gmailScopes,
    usePKCE: true,
    shouldAutoExchangeCode: false,
    extraParams: { access_type: "offline", prompt: "consent" }
  });

  const selectedCount = results.filter((r) => r.selected).length;
  const isBusy = scanStatus !== "idle";

  // F244: the tab bar's quick-pick arc lands here with what it picked. The
  // action runs once, when nothing else is running, and the param is cleared
  // so that coming back to this tab does not run it again.
  const { action } = useLocalSearchParams<{ action?: string }>();
  // Each arrival is handled once, remembered here rather than inferred from
  // the param: the test harness's router keeps params as given, and a screen
  // that re-ran the import every time the picker closed would loop.
  const handledAction = useRef<string | null>(null);
  useEffect(() => {
    if (action !== "csv" && action !== "email") return;
    if (isBusy || handledAction.current === action) return;
    handledAction.current = action;
    router.setParams({ action: undefined });
    if (action === "csv") {
      void handleImportCSV();
    } else {
      void handleConnectGmail();
    }
  }, [action, isBusy]); // eslint-disable-line react-hooks/exhaustive-deps -- the two handlers read current state when they run

  useEffect(() => {
    let mounted = true;
    void listConnectedGmailAccounts()
      .then((connected) => { if (mounted) setAccounts(connected); })
      .catch(() => undefined);
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (!response || response.type !== "success" || !request || response.url === lastHandledAuthUrl.current) return;
    lastHandledAuthUrl.current = response.url;
    void handleGmailResponse(request, response);
  }, [request, response]); // eslint-disable-line react-hooks/exhaustive-deps

  // Called only from the effect above, which has already checked both.
  async function handleGmailResponse(authRequest: NonNullable<typeof request>, authResponse: NonNullable<typeof response>) {
    setError(null);
    setScanStatus("connecting");
    try {
      const account = await connectGmail(authRequest, authResponse);
      setAccounts((prev) => prev.some((a) => a.address === account.address) ? prev : [...prev, account]);
      await runGmailScan();
    } catch {
      setError("Couldn’t connect Gmail. Try again or import a CSV statement.");
      setScanStatus("idle");
    }
  }

  async function handleConnectGmail() {
    if (!gmailAvailable) { setError("Gmail is unavailable in this build. Try a CSV statement instead."); return; }
    if (!request) { setError("Gmail is still loading. Try again in a moment."); return; }
    setError(null);
    try {
      const result = await promptAsync();
      if (result?.type === "error") setError("Google didn’t authorize this inbox. Try again or choose a CSV file.");
    } catch {
      setError("Couldn’t open Google sign-in. Try again or choose a CSV file.");
    }
  }

  async function runGmailScan() {
    scanCancelled.current = false;
    setScanStatus("scanning");
    setScanProgress({ current: 0, total: 0 });
    setError(null);
    try {
      const found = await scanAllGmailAccounts((current, total) => {
        if (!scanCancelled.current) setScanProgress({ current, total });
      });
      if (!scanCancelled.current) {
        setResults(annotateTracked(toDetected(found, "Gmail")));
        if (!found.length) setError("No recurring receipts found. Try another inbox, import a CSV or add a subscription manually.");
      }
    } catch {
      if (!scanCancelled.current) setError("Couldn’t scan Gmail. Try again later or reconnect your inbox.");
    } finally {
      setScanStatus("idle");
      scanCancelled.current = false;
    }
  }

  async function handleDisconnect(address: string) {
    setError(null);
    await disconnectGmailAccount(address).catch(() => undefined);
    setAccounts((prev) => prev.filter((a) => a.address !== address));
  }

  async function handleImportCSV() {
    setError(null);
    setScanStatus("parsing");
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: ["text/csv", "text/comma-separated-values", "application/csv"],
        copyToCacheDirectory: true,
        multiple: false
      });
      if (picked.canceled) return;
      const asset = picked.assets[0];
      const csvContent = await readPickedText(asset);
      let parsed;
      try {
        parsed = parseCSV(csvContent, homeCurrency);
      } catch (error) {
        if (!(error instanceof AmbiguousStatementDate)) throw error;
        const order = await new Promise<"DMY" | "MDY" | null>(resolve => {
          Alert.alert("Which date comes first?", `Check ${error.message} in your statement. This choice applies only to this file.`, [
            { text: "Cancel", style: "cancel", onPress: () => resolve(null) },
            { text: "Day first (DD/MM)", onPress: () => resolve("DMY") },
            { text: "Month first (MM/DD)", onPress: () => resolve("MDY") }
          ], { cancelable: true, onDismiss: () => resolve(null) });
        });
        if (!order) return;
        parsed = parseCSV(csvContent, homeCurrency, order);
      }
      // Nothing found is said on the screen, with the reason, not in a toast
      // that fades in two seconds (F245).
      const nothingFound = importOutcomeMessage(parsed);
      if (nothingFound) {
        setError(nothingFound);
        return;
      }
      setResults(annotateTracked(toDetected(parsed.subscriptions, "Bank import")));
      showToast(`Found ${parsed.subscriptions.length} subscriptions from ${parsed.detectedFormat}.`);
    } catch (error) {
      setError(error instanceof StatementCurrencyError || error instanceof StatementDateError ? error.message : "Couldn’t read this file. Choose a CSV with dates, descriptions and amounts.");
    } finally {
      setScanStatus("idle");
    }
  }

  function cancelScan() { scanCancelled.current = true; setScanStatus("idle"); }
  function toggleSelected(localId: string) {
    setResults((curr) => curr.map((r) => r.localId === localId ? { ...r, selected: !r.selected } : r));
  }
  function saveEditedSubscription(updated: DetectedSubscription) {
    setResults((curr) => curr.map((r) => r.localId === updated.localId ? annotateTracked([{ ...updated, alreadyTracked: false }])[0]! : r));
    setEditing(null);
  }

  function confirmAdd() {
    if (selectedCount > remainingFreeSlots) {
      recordFunnelEvent("free_cap_hit");
      router.push("/paywall");
      return;
    }
    const uncertain = results.find(row => row.selected && !row.renewalConfirmed && (row.dateEstimated || row.billingCycle === "unknown"));
    if (uncertain) {
      setEditing(uncertain);
      return;
    }
    const selected = results.filter(row => row.selected);
    const duplicate = selected.some(row => row.alreadyTracked);
    const dates = selected.map(row =>
      row.name + " · " + row.nextRenewal.slice(0, 10) + (row.renewalConfirmed ? "" : " (estimated)")
    );
    const warning = duplicate ? "Only add a matching subscription for a separate account or plan.\n\n" : "";
    Alert.alert(duplicate ? "Add a separate subscription?" : "Confirm renewal dates",
      warning + "Check these dates against your billing account. Reminders use these dates if enabled.\n\n" + dates.join("\n"), [
        { text: "Review dates", style: "cancel" },
        { text: duplicate ? "Add separately" : "Confirm and add", onPress: addSelected }
      ]);
  }
  function addSelected() {
    // Runs from the confirmation confirmAdd() opened, with the selection and
    // the free slots that confirmAdd() already checked: what was listed in the
    // question is what is added.
    const toAdd = results.filter(row => row.selected);
    for (const result of toAdd) {
      const service = result.serviceId ? services.find((s) => s.id === result.serviceId) : undefined;
      const currency = toCurrencyCode(result.currency);
      addSubscription({
        name: result.name,
        serviceSlug: service?.slug ?? result.serviceId,
        category: mapServiceCategory(service?.category),
        amountMinor: Math.round(Number(result.amount.toFixed(2)) * 100),
        currency,
        billingCycle: mapBillingCycle(result.billingCycle),
        nextRenewalDate: result.nextRenewal,
        billedThrough: result.billedThrough,
        lastChargedDate: result.dateEstimated ? undefined : result.lastCharged,
        source: result.source === "Gmail" ? "email" : "csv"
      });
    }

    if (toAdd.length > 0) {
      // One event per distinct source actually imported (a batch can mix Gmail
      // + CSV results) — aggregate-only, no device/account id (Phase 5.3).
      const sources = new Set(toAdd.map((result) => (result.source === "Gmail" ? "email" : "csv")));
      for (const source of sources) {
        recordFunnelEvent("import_completed", source);
      }
    }

    showToast(`Added ${toAdd.length} subscription${toAdd.length === 1 ? "" : "s"}.`);
    router.replace("/dashboard");
    // C05: the reminder question, in context and once (see reminder-ask.ts).
    // At least one row is selected: the button is disabled at zero.
    void askForRemindersAfterSave(toAdd.length === 1 ? toAdd[0]!.name : "each of these", setRemindersEnabled);
  }

  const allSelected = results.length > 0 && results.every((r) => r.selected);

  const foundMoney = useMemo(() => summarizeFoundMoney(results), [results]);
  const yearlyLines = foundMoney.totals.map(({ currency, amountMinor }) =>
    `${formatMoney(amountMinor, currency)}/year${foundMoney.totals.length > 1 ? " · " + currency : ""}`);
  const coverage = `${foundMoney.includedCount} of ${results.length} matches included`;
  const exclusions = foundMoney.excludedCount ? "Check the billing schedule or currency of excluded matches." : "";

  function shareFoundMoney() {
    const invite = "I’m using Zeno to keep track of subscription renewals.";
    const preview = [invite, ...yearlyLines, coverage, exclusions].filter(Boolean).join("\n");
    const share = (text: string) => {
      recordFunnelEvent("share_card_generated", "found_money");
      void shareText(text);
    };
    Alert.alert("Share Zeno", `Only include amounts if you want to share these estimates:\n\n${preview}`, [
      { text: "Cancel", style: "cancel" },
      { text: "Share without amounts", onPress: () => share(invite) },
      { text: "Include estimates", onPress: () => share(preview) }
    ]);
  }

  // ── Results view ──────────────────────────────────────────────────────────
  if (results.length > 0) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top"]}>
        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

          {/* Results header — the scan produced a document, so it reads as one. */}
          <View style={styles.pageHeaderWrap}>
            <Text style={styles.receiptKicker}>SCAN RESULTS</Text>
            <Text style={styles.pageTitle}>Found {results.length} subscriptions</Text>
            <Text style={styles.pageSubtitle}>Review and add the ones you want to track</Text>
          </View>

          <View style={styles.foundMoneyCard}>
            <Text style={styles.foundMoneyLabel}>Estimated yearly cost</Text>
            {yearlyLines.map(line => <Text key={line} style={styles.foundMoneyAmount}>{line}</Text>)}
            <Text style={styles.foundMoneySub}>{coverage} · {selectedCount} selected</Text>
            {exclusions ? <Text style={styles.foundMoneySub}>{exclusions}</Text> : null}
            {yearlyLines.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Share what Zeno found"
                onPress={() => void shareFoundMoney()}
                style={styles.foundMoneyShareBtn}
              >
                <Share2 size={15} color={theme.onPrimary} strokeWidth={2} />
                <Text style={styles.foundMoneyShareText}>Share this</Text>
              </Pressable>
            ) : null}
          </View>

          {/* Select all row */}
          <View style={styles.selectRow}>
            <Text style={styles.selectCount}>{selectedCount} selected</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={allSelected ? "Deselect all subscriptions" : "Select all subscriptions"}
              hitSlop={8}
              onPress={() => setResults((curr) => curr.map((r) => ({ ...r, selected: !allSelected })))}
            >
              <Text style={styles.selectAllLink}>{allSelected ? "Deselect all" : "Select all"}</Text>
            </Pressable>
          </View>

          {/* Results list — a receipt torn off the roll: tear edge, column
              heads, rows, tear edge. Nobody else's results screen prints. */}
          <TearEdge flip color={theme.card} />
          <View style={styles.receiptBody}>
            <ColumnHeads left="SERVICE" right="AMOUNT" style={{ paddingHorizontal: 0, marginBottom: 2 }} />
          </View>
          <View style={styles.groupCard}>
            {results.map((result, index) => {
              const isLast = index === results.length - 1;
              const matches = result.alreadyTracked ? matchesFor(result) : [];
              const existing = matches.length === 1 ? matches[0] : undefined;
              const chargeTime = Date.parse(result.lastCharged);
              const canUpdate = existing && !result.dateEstimated && chargeTime <= result.scannedAt
                && (!existing.lastChargedDate || chargeTime > Date.parse(existing.lastChargedDate));
              return (
                <View key={result.localId}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Edit ${result.name}`}
                    onPress={() => setEditing(result)}
                  >
                    <View style={styles.resultRow}>
                      {/* Checkbox */}
                      <Pressable
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: result.selected }}
                        accessibilityLabel={`${result.selected ? "Deselect" : "Select"} ${result.name}`}
                        hitSlop={10}
                        onPress={() => toggleSelected(result.localId)}
                        style={[styles.checkbox, result.selected && styles.checkboxSelected]}
                      >
                        {result.selected ? <Check size={14} color={theme.onPrimary} strokeWidth={3} /> : null}
                      </Pressable>
                      {/* Avatar */}
                      <ServiceAvatar name={result.name} size={34} />
                      {/* Middle */}
                      <View style={styles.resultMiddle}>
                        <Text style={styles.resultName} numberOfLines={1}>{result.name}</Text>
                        <View style={styles.resultMetaRow}>
                          <View style={[styles.sourcePill, result.source === "Gmail" ? styles.sourcePillGmail : styles.sourcePillBank]}>
                            <Text style={[styles.sourcePillText, { color: result.source === "Gmail" ? theme.primary : theme.success }]}>
                              {result.source}
                            </Text>
                          </View>
                          {result.billedThrough ? (
                            <View style={[styles.sourcePill, { backgroundColor: theme.warningSurface }]}>
                              <Text style={[styles.sourcePillText, { color: theme.warningText }]}>
                                {result.billedThrough === "app_store" ? "App Store" : "Play Store"}
                              </Text>
                            </View>
                          ) : null}
                          {result.alreadyTracked ? (
                            <View style={[styles.sourcePill, { backgroundColor: theme.surfaceAlt }]}>
                              <Text style={[styles.sourcePillText, { color: theme.mutedText }]}>Already tracked</Text>
                            </View>
                          ) : null}
                          <Text style={styles.resultCycle}>{result.billingCycle}</Text>
                        <Text style={styles.resultCycle}>
                          {result.renewalConfirmed ? "Confirmed renewal" : result.dateEstimated || result.billingCycle === "unknown"
                            ? "Check renewal date" : "Estimated renewal"}{result.nextRenewal ? " · " + result.nextRenewal.slice(0, 10) : ""}
                        </Text>
                        </View>
                      </View>
                      {/* Right */}
                      <View style={styles.resultRight}>
                        <Text style={styles.resultAmount}>{formatAmount(result.amount, result.currency)}</Text>
                        <View style={styles.confidenceRow}>
                          <View style={[styles.confidenceDot, { backgroundColor: getConfidenceColor(result.confidence, theme) }]} />
                          <Text style={styles.confidenceText}>{result.confidence}</Text>
                        </View>
                      </View>
                    </View>
                  </Pressable>
                {canUpdate && existing ? (
                  <Pressable accessibilityRole="button" accessibilityLabel={`Review charge for ${existing.name}`}
                    style={styles.textLink} onPress={() => reviewCharge(result, existing)}>
                    <Text style={styles.textLinkLabel}>Review charge from {result.lastCharged.slice(0, 10)}</Text>
                  </Pressable>
                ) : null}
                {!isLast ? <View style={styles.rowSep} /> : null}
                </View>
              );
            })}
          </View>
          {/* torn off the roll */}
          <TearEdge color={theme.card} />

          <Pressable accessibilityRole="button" onPress={() => setResults([])} style={styles.textLink}>
            <Text style={styles.textLinkLabel}>Start over</Text>
          </Pressable>
        </ScrollView>

        {/* Fixed bottom add button */}
        <View style={styles.bottomBar}>
          {plan === "free" && selectedCount > remainingFreeSlots ? (
            <Text style={styles.capNotice}>
              {remainingFreeSlots > 0
                ? `Choose up to ${remainingFreeSlots} of these ${selectedCount} for free. Uncheck the others or review Pro. Nothing has been added yet.`
                : `You’re tracking ${FREE_LIMIT} subscriptions free. Pro lets you track more.`}
            </Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: selectedCount === 0 }}
            onPress={confirmAdd}
            disabled={selectedCount === 0}
            style={[styles.primaryButton, { backgroundColor: selectedCount === 0 ? withAlpha(theme.primary, 0.3) : theme.primary }]}
          >
            <Text style={styles.primaryButtonText}>
              {selectedCount === 0
                ? "Select subscriptions to add"
                : plan !== "free" || selectedCount <= remainingFreeSlots
                  ? `Add ${selectedCount} subscription${selectedCount === 1 ? "" : "s"}`
                  : "See Pro prices"}
            </Text>
          </Pressable>
        </View>

        <EditSubscriptionModal candidate={editing} onClose={() => setEditing(null)} onSave={saveEditedSubscription} />
      </SafeAreaView>
    );
  }

  // ── Connect view ──────────────────────────────────────────────────────────
  const isScanning = scanStatus === "scanning";
  const isParsing  = scanStatus === "parsing";
  const progress   = scanProgress.total > 0 ? Math.min(1, scanProgress.current / scanProgress.total) : 0;

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>

        {/* Page header */}
        <View style={styles.pageHeaderWrap}>
          <Text style={styles.pageTitle}>Discover</Text>
          <Text style={styles.pageSubtitleSmall}>Review recurring payments without a bank login. Scans run when you start them.</Text>
        </View>

        {/* Error */}
        {error ? (
          <View style={styles.errorCard}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {/* ── Bank import card (primary: catches everything that hits the card) ── */}
        <View style={styles.discoverCard}>
          {/* Icon + title */}
          <View style={styles.cardTop}>
            <View style={[styles.cardIconWrap, styles.cardIconWrapBank]} accessible={false} importantForAccessibility="no-hide-descendants">
              <FileSpreadsheet size={24} color={theme.mutedText} strokeWidth={2} />
            </View>
            <View style={styles.cardTitleWrap}>
              <View style={styles.titleWithBadge}>
                <Text style={styles.cardTitle}>Import bank statement</Text>
                <View style={styles.recommendedBadge}>
                  <Text style={styles.recommendedBadgeText}>RECOMMENDED</Text>
                </View>
              </View>
              <Text style={styles.cardSub}>Choose a CSV with dates, descriptions and amounts. Include several billing cycles to help find repeat payments.</Text>
            </View>
          </View>

          {/* Guide toggle */}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: guidesOpen }}
            style={styles.guideToggleRow}
            onPress={() => setGuidesOpen((o) => !o)}
          >
            <Text style={styles.guideToggleText}>How to export from your bank</Text>
            {guidesOpen ? <ChevronUp size={16} color={theme.quietText} strokeWidth={2} /> : <ChevronDown size={16} color={theme.quietText} strokeWidth={2} />}
          </Pressable>

          {guidesOpen ? (
            <View style={styles.guidesBox}>
              {exportGuides.map(([bank, guide]) => (
                <View key={bank} style={styles.guideItem}>
                  <Text style={styles.guideBank}>{bank}</Text>
                  <Text style={styles.guideInstr}>{guide}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {/* Import button or parsing */}
          {isParsing ? (
            <View style={styles.parsingWrap}>
              <Text style={styles.parsingText}>Analysing transactions...</Text>
              <ActivityIndicator color={theme.primary} style={{ marginTop: 8 }} />
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Import CSV file"
              accessibilityState={{ disabled: isBusy }}
              disabled={isBusy}
              onPress={() => void handleImportCSV()}
              style={[styles.importCsvBtn, isBusy && styles.dimmed]}
            >
              <Upload size={18} color={theme.text} strokeWidth={2} />
              <Text style={styles.importCsvText}>Import CSV File</Text>
            </Pressable>
          )}

          {/* Bottom accent bar */}
          <View style={styles.accentBar}>
            <View style={[styles.accentHalf, { backgroundColor: theme.success }]} />
            <View style={[styles.accentHalf, { backgroundColor: withAlpha(theme.success, 0.3) }]} />
          </View>
        </View>

        {/* ── Gmail scan card (secondary: good for mainstream subs) ── */}
        <View style={[styles.discoverCard, { marginTop: 8 }]}>
          {/* Icon + title */}
          <View style={styles.cardTop}>
            <View style={[styles.cardIconWrap, styles.cardIconWrapMail]} accessible={false} importantForAccessibility="no-hide-descendants">
              <MailSearch size={24} color={theme.mutedText} strokeWidth={2} />
            </View>
            <View style={styles.cardTitleWrap}>
              <Text style={styles.cardTitle}>Scan Gmail receipts</Text>
              <Text style={styles.cardSub}>Add one or more inboxes — we scan the last 12 months</Text>
            </View>
          </View>

          {!gmailAvailable && !accounts.length ? (
            <Text style={styles.cardSub}>Gmail is unavailable in this build. Use a CSV or add a subscription manually.</Text>
          ) : accounts.length === 0 ? (
            <>
              <View style={styles.privacyPoints}>
                {[
                  "Read-only access — we cannot send or delete emails",
                  "Receipt matching happens on your device",
                  "Revoke anytime from your Google account settings"
                ].map((point) => (
                  <View key={point} style={styles.privacyPoint}>
                    <View style={styles.privacyDot} />
                    <Text style={styles.privacyPointText}>{point}</Text>
                  </View>
                ))}
              </View>

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Connect Gmail"
                accessibilityState={{ disabled: !request || isBusy }}
                disabled={!request || isBusy}
                onPress={() => void handleConnectGmail()}
                style={[styles.connectGmailBtn, (!request || isBusy) && styles.dimmed]}
              >
                {scanStatus === "connecting" ? <ActivityIndicator color={theme.buttonPrimaryText} size="small" /> : (
                  <>
                    <View style={styles.googleG} accessible={false} importantForAccessibility="no-hide-descendants">
                      <Text style={styles.googleGText}>G</Text>
                    </View>
                    <Text style={styles.connectBtnText}>Connect Gmail</Text>
                  </>
                )}
              </Pressable>
            </>
          ) : (
            <>
              {/* Connected inboxes */}
              {accounts.map((account) => (
                <View key={account.address} style={styles.connectedRow}>
                  <View style={styles.connectedDot} />
                  <Text style={styles.connectedAddr} numberOfLines={1}>{account.address}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Disconnect ${account.address}`}
                    hitSlop={8}
                    onPress={() => void handleDisconnect(account.address)}
                  >
                    <Text style={styles.disconnectLink}>Disconnect</Text>
                  </Pressable>
                </View>
              ))}

              {gmailAvailable ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Add another Gmail inbox"
                  accessibilityState={{ disabled: !request || isBusy }}
                  disabled={!request || isBusy}
                  onPress={() => void handleConnectGmail()}
                  style={[styles.addInboxBtn, { flexDirection: "row", alignItems: "center", gap: 6 }]}
                >
                  <Plus size={16} color={theme.primary} strokeWidth={2} style={(!request || isBusy) ? styles.dimmed : undefined} />
                  <Text style={[styles.addInboxText, (!request || isBusy) && styles.dimmed]}>Add another inbox</Text>
                </Pressable>
              ) : null}

              {isScanning ? (
                <View style={styles.progressWrap}>
                  {/* The scan head sweeps a ruled page — the scan is reading
                      documents, so it looks like reading, not like radar. */}
                  <ScanLine height={84} style={{ marginBottom: 12 }} />
                  <View style={styles.progressTrack}>
                    <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
                  </View>
                  <Text style={styles.progressText}>
                    Scanning {scanProgress.current} of {scanProgress.total} emails...
                  </Text>
                  <Pressable accessibilityRole="button" accessibilityLabel="Cancel scan" hitSlop={8} onPress={cancelScan} style={styles.cancelScanBtn}>
                    <Text style={styles.cancelScanText}>Cancel scan</Text>
                  </Pressable>
                </View>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={accounts.length > 1 ? "Scan all inboxes" : "Scan inbox"}
                  accessibilityState={{ disabled: isBusy }}
                  disabled={isBusy}
                  onPress={() => void runGmailScan()}
                  style={[styles.scanNowBtn, isBusy && styles.dimmed]}
                >
                  <Text style={styles.scanNowText}>{accounts.length > 1 ? "Scan all inboxes" : "Scan Now"}</Text>
                </Pressable>
              )}
            </>
          )}

          {/* Bottom accent bar */}
          <View style={styles.accentBar}>
            <View style={[styles.accentHalf, { backgroundColor: theme.primary }]} />
            <View style={[styles.accentHalf, { backgroundColor: withAlpha(theme.primary, 0.3) }]} />
          </View>
        </View>

        {/* Skip link */}
        <Pressable accessibilityRole="button" onPress={() => router.replace("/dashboard")} style={styles.textLink}>
          <Text style={styles.textLinkLabel}>Skip for now</Text>
        </Pressable>

        {/* Empty state (below cards when nothing scanned) */}
        {!isBusy && accounts.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconWrap} accessible={false} importantForAccessibility="no-hide-descendants">
              <Search size={32} color={theme.mutedText} strokeWidth={2} />
            </View>
            <Text style={styles.emptyTitle}>Find your subscriptions</Text>
            <Text style={styles.emptyBody}>
              Import a statement or add a subscription from your calendar or receipt.
            </Text>
          </View>
        ) : null}

      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function EditSubscriptionModal({ candidate, onClose, onSave }: {
  candidate: DetectedSubscription | null;
  onClose: () => void;
  onSave: (candidate: DetectedSubscription) => void;
}) {
  const { theme } = useZenoTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [draft, setDraft] = useState<DetectedSubscription | null>(candidate);
  // F113: the amount and date fields keep the TEXT the user is typing. They
  // used to be driven by the parsed value: "9." re-rendered as "9" (so "9.99"
  // typed key by key became "999"), a partial date was rewritten to another
  // date, and clearing the date (new Date("").toISOString()) threw a
  // RangeError in the change handler, a crash. The draft now takes a value
  // only when the text is a complete, valid one.
  const [amountText, setAmountText] = useState(candidate ? String(candidate.amount) : "");
  const [dateText, setDateText] = useState(candidate ? candidate.nextRenewal.slice(0, 10) : "");
  // Deliberate: re-sync the edit draft whenever a different candidate is
  // opened. This component stays mounted across edits (the Modal's `visible`
  // prop toggles instead), so a key-based remount would also unmount the
  // Modal on close and cut its slide-out animation short.
  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect */
    setDraft(candidate);
    setAmountText(candidate ? String(candidate.amount) : "");
    setDateText(candidate ? candidate.nextRenewal.slice(0, 10) : "");
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [candidate]);
  if (!draft) return null;
  const amountValid = isAmountText(amountText);
  const dateParsed = isIsoDay(dateText);
  const dateValid = dateParsed && Date.parse(dateText) >= todayLabel(new Date());

  return (
    <AppModal visible={Boolean(candidate)} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>Edit details</Text>
          <TextInput value={draft.name} onChangeText={(name) => setDraft({ ...draft, name })} placeholder="Service name" placeholderTextColor={theme.quietText} style={styles.input} accessibilityLabel="Service name" />
          <TextInput
            value={amountText}
            onChangeText={(text) => {
              setAmountText(text);
              if (isAmountText(text)) setDraft({ ...draft, amount: Number(text) });
            }}
            keyboardType="decimal-pad"
            placeholder="Amount"
            placeholderTextColor={theme.quietText}
            style={styles.input}
            accessibilityLabel="Amount"
          />
          <Text style={styles.fieldHint}>{draft.dateEstimated || draft.billingCycle === "unknown"
            ? "Check your billing account and confirm the next renewal date before setting reminders."
            : "Estimated renewal. Check the date before saving."}</Text>
          {!amountValid ? <Text style={styles.fieldHint} accessibilityLiveRegion="polite">Enter an amount like 9.99</Text> : null}
          <TextInput
            value={dateText}
            onChangeText={(text) => {
              setDateText(text);
              if (isIsoDay(text)) setDraft({ ...draft, nextRenewal: new Date(text).toISOString() });
            }}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={theme.quietText}
            style={styles.input}
            accessibilityLabel="Next renewal date"
          />
          {!dateValid ? <Text style={styles.fieldHint} accessibilityLiveRegion="polite">{dateParsed ? "Choose today or a future renewal date" : "Use YYYY-MM-DD"}</Text> : null}
          <View style={styles.cycleRow}>
            {(["weekly", "monthly", "quarterly", "annual", "unknown"] as const).map((cycle) => (
              <Pressable
                key={cycle}
                accessibilityRole="button"
                accessibilityState={{ selected: draft.billingCycle === cycle }}
                onPress={() => setDraft({ ...draft, billingCycle: cycle })}
                style={[styles.cycleChip, draft.billingCycle === cycle && styles.cycleChipActive]}
              >
                <Text style={[styles.cycleText, draft.billingCycle === cycle && styles.cycleTextActive]}>{cycle}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.modalActions}>
            <Pressable accessibilityRole="button" onPress={onClose} style={styles.modalGhostBtn}><Text style={styles.modalGhostText}>Cancel</Text></Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !amountValid || !dateValid }}
              disabled={!amountValid || !dateValid}
              onPress={() => onSave({ ...draft, renewalConfirmed: true })}
              style={[styles.modalSaveBtn, (!amountValid || !dateValid) && styles.dimmed]}
            >
              <Text style={styles.modalSaveText}>Save</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </AppModal>
  );
}

// ─── Pure helpers (logic unchanged) ──────────────────────────────────────────

async function readPickedText(asset: DocumentPicker.DocumentPickerAsset): Promise<string> {
  if (asset.file) return asset.file.text();
  const res = await fetch(asset.uri);
  return res.text();
}

function toDetected(subscriptions: ParsedSubscription[], source: DetectionSource): DetectedSubscription[] {
  return subscriptions.map((s, i) => ({
    ...s,
    nextRenewal: rollRenewalForward(s.nextRenewal, s.billingCycle) ?? s.nextRenewal,
    scannedAt: Date.now(), localId: `${source}-${s.name}-${i}`, source, selected: true }));
}

function mapBillingCycle(cycle: ParsedSubscription["billingCycle"]): BillingCycle { return cycle; }

function mapServiceCategory(category: string | undefined): SubscriptionCategory {
  if (category === "ai_tools") return "ai_tools";
  if (category === "streaming" || category === "gaming" || category === "music") return "entertainment";
  if (category === "productivity") return "productivity";
  if (category === "health") return "health";
  if (category === "finance") return "finance";
  if (category === "education") return "education";
  if (category === "cloud" || category === "security") return "developer_tools";
  return "other";
}

function formatAmount(amount: number, currency: string): string { return formatMoney(Math.round(amount * 100), currency); }

function showToast(message: string): void {
  if (Platform.OS === "android") { ToastAndroid.show(message, ToastAndroid.SHORT); return; }
  Alert.alert("Zeno", message);
}

// ─── Styles ──────────────────────────────────────────────────────────────────

function createStyles(theme: ThemeTokens) {
  return StyleSheet.create({
    safeArea:      { flex: 1, backgroundColor: theme.background },
    scrollContent: { paddingBottom: 100, backgroundColor: theme.background },

    // Page header
    pageHeaderWrap: { paddingHorizontal: spacing.screenH, paddingTop: 16, paddingBottom: 4 },
    pageTitle:      { fontSize: 28, fontFamily: fonts.display.bold, color: theme.text, letterSpacing: -1.0 },
    pageSubtitle:   { ...typography.callout, color: theme.mutedText, marginTop: 4 },
    pageSubtitleSmall: { fontSize: 15, color: theme.mutedText, letterSpacing: -0.2, marginTop: 4 },

    // Found-money share card
    foundMoneyCard:     { marginHorizontal: 16, marginTop: 14, marginBottom: 4, backgroundColor: theme.primarySurface, borderRadius: 18, padding: 18, alignItems: "center" },
    foundMoneyLabel:    { fontSize: 13, fontFamily: fonts.sans.semibold, color: theme.primary, textTransform: "uppercase", letterSpacing: 0.4 },
    foundMoneyAmount:   { fontSize: 32, fontFamily: fonts.display.bold, color: theme.text, letterSpacing: -1.0, marginTop: 6 },
    foundMoneySub:      { fontSize: 14, color: theme.mutedText, marginTop: 2 },
    foundMoneyShareBtn: { flexDirection: "row", alignItems: "center", gap: 7, backgroundColor: theme.primary, borderRadius: 12, paddingHorizontal: 18, paddingVertical: 10, marginTop: 14 },
    foundMoneyShareText:{ fontSize: 14, fontFamily: fonts.sans.semibold, color: theme.onPrimary },

    // Error
    errorCard:  { marginHorizontal: 16, marginTop: 12, borderRadius: 10, borderWidth: 0.5, borderColor: withAlpha(theme.danger, 0.2), backgroundColor: theme.dangerSurface, paddingHorizontal: 14, paddingVertical: 10 },
    errorText:  { ...typography.footnote, color: theme.dangerText },

    // Discover cards
    discoverCard: { marginHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderColor: theme.rule },
    cardTop:      { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 20, paddingTop: 20, paddingBottom: 16 },
    cardIconWrap: { width: 42, height: 42, borderRadius: 8, borderWidth: 1, borderColor: theme.ruleStrong, alignItems: "center", justifyContent: "center" },
    cardIconWrapMail: { backgroundColor: "transparent" },
    cardIconWrapBank: { backgroundColor: "transparent" },
    cardIconText: { fontSize: 24 },
    cardTitleWrap:{ flex: 1 },
    cardTitle:    { fontSize: 17, fontWeight: "600", color: theme.text, letterSpacing: -0.3 },
    cardSub:      { fontSize: 13, color: theme.mutedText, marginTop: 3 },
    titleWithBadge: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
    recommendedBadge: { paddingHorizontal: 0, paddingVertical: 0 },
    recommendedBadgeText: { fontFamily: fonts.mono.bold, fontSize: 8.5, letterSpacing: 1.6, color: theme.primary },
    addInboxBtn:  { paddingHorizontal: 20, paddingVertical: 10 },
    addInboxText: { fontSize: 14, fontWeight: "600", color: theme.primary },

    // Privacy points
    privacyPoints:   { paddingHorizontal: 20, paddingBottom: 16, gap: 10 },
    privacyPoint:    { flexDirection: "row", alignItems: "flex-start", gap: 10 },
    privacyDot:      { width: 5, height: 5, borderRadius: 3, backgroundColor: theme.primary, marginTop: 5, flexShrink: 0 },
    privacyPointText:{ fontSize: 13, color: theme.mutedText, lineHeight: 18, letterSpacing: -0.1, flex: 1 },

    // Connect Gmail button
    connectGmailBtn: { margin: 20, marginTop: 4, backgroundColor: theme.buttonPrimaryBg, borderRadius: 12, paddingVertical: 15, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 },
    googleG:         { width: 20, height: 20, borderRadius: 10, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
    googleGText:     { fontSize: 11, fontWeight: "700", color: GOOGLE_BRAND_BLUE },
    connectBtnText:  { fontSize: 16, fontWeight: "600", color: theme.buttonPrimaryText },

    // Connected state
    connectedRow:  { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 20, paddingBottom: 12 },
    connectedDot:  { width: 8, height: 8, borderRadius: 4, backgroundColor: theme.success },
    connectedAddr: { flex: 1, fontSize: 14, color: theme.mutedText },
    disconnectLink:{ fontSize: 13, color: theme.dangerText },
    scanNowBtn:    { margin: 20, marginTop: 4, backgroundColor: theme.primary, borderRadius: 14, paddingVertical: 15, alignItems: "center" },
    scanNowText:   { fontSize: 16, fontWeight: "600", color: theme.onPrimary },

    // Progress (inside card)
    progressWrap:  { paddingHorizontal: 20, paddingBottom: 16 },
    progressTrack: { height: 4, borderRadius: 2, backgroundColor: theme.surfaceAlt, overflow: "hidden", marginBottom: 10 },
    progressFill:  { height: "100%", borderRadius: 2, backgroundColor: theme.primary },
    progressText:  { fontSize: 13, color: theme.mutedText, textAlign: "center", marginBottom: 12 },
    cancelScanBtn: { alignItems: "center", paddingVertical: 8 },
    cancelScanText:{ fontSize: 14, color: theme.dangerText },

    // Bottom accent bar
    accentBar:   { height: 3, flexDirection: "row" },
    accentHalf:  { flex: 1 },

    // Guide toggle + box
    guideToggleRow:  { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingBottom: 12 },
    guideToggleText: { fontSize: 14, color: theme.primary },
    guideToggleChevron:{ fontSize: 13, color: theme.quietText },
    guidesBox:    { marginHorizontal: 20, marginBottom: 16, backgroundColor: theme.surfaceAlt, borderRadius: 12, padding: 14 },
    guideItem:    { marginBottom: 10 },
    guideBank:    { fontSize: 12, fontWeight: "600", color: theme.text, marginBottom: 2 },
    guideInstr:   { fontSize: 12, color: theme.mutedText, lineHeight: 18 },

    // Import CSV button + parsing
    importCsvBtn:  { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, margin: 20, marginTop: 4, borderRadius: 14, paddingVertical: 15, backgroundColor: theme.surfaceAlt, borderWidth: 0.5, borderColor: theme.border },
    importCsvIcon: { fontSize: 16 },
    importCsvText: { fontSize: 16, fontWeight: "600", color: theme.text },
    parsingWrap:   { alignItems: "center", paddingVertical: 16, paddingHorizontal: 20 },
    parsingText:   { fontSize: 14, color: theme.mutedText, textAlign: "center" },

    // Empty state
    emptyState:    { paddingTop: 60, alignItems: "center", paddingHorizontal: 32 },
    emptyIconWrap: { alignItems: "center", marginBottom: 8 },
    emptyIconText: { fontSize: 36 },
    emptyTitle:    { fontSize: 20, fontWeight: "600", color: theme.text, letterSpacing: -0.5, marginBottom: 8, textAlign: "center" },
    emptyBody:     { fontSize: 15, color: theme.mutedText, textAlign: "center", lineHeight: 22 },

    // Text link
    textLink:      { alignItems: "center", paddingVertical: 14 },
    textLinkLabel: { ...typography.subheadline, color: theme.mutedText },
    dimmed:        { opacity: 0.4 },

    // Results
    selectRow:     { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: spacing.screenH, marginBottom: 8 },
    selectCount:   { fontSize: 13, color: theme.mutedText },
    selectAllLink: { fontSize: 13, fontWeight: "600", color: theme.primary },
    capNotice:     { fontSize: 13, color: theme.warningText, textAlign: "center", marginBottom: 10 },
    groupCard:     { marginHorizontal: 16, backgroundColor: theme.card, overflow: "hidden" },
    // Receipt chrome: the tear edges above/below make the rows read as a
    // printed slip, so the sheet itself is square rather than a rounded card.
    receiptKicker: { fontFamily: fonts.mono.bold, fontSize: 10, letterSpacing: 1.8, color: theme.quietText, marginBottom: 4 },
    receiptBody:   { marginHorizontal: 16, backgroundColor: theme.card, paddingHorizontal: 16, paddingTop: 10 },
    resultRow:     { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14, gap: 12, minHeight: spacing.rowH + 8 },
    checkbox:      { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, borderColor: theme.border, alignItems: "center", justifyContent: "center" },
    checkboxSelected:{ borderColor: theme.primary, backgroundColor: theme.primary },
    checkmark:     { fontSize: 12, fontWeight: "700", color: theme.onPrimary, textAlign: "center", lineHeight: 22 },
    avatar:        { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: theme.surfaceAlt },
    avatarText:    { fontSize: 14, fontWeight: "700", color: theme.text },
    resultMiddle:  { flex: 1, minWidth: 0 },
    resultName:    { ...typography.subheadline, color: theme.text },
    resultMetaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3 },
    sourcePill:    { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 20 },
    sourcePillGmail: { backgroundColor: theme.primarySurface },
    sourcePillBank:  { backgroundColor: theme.successSurface },
    sourcePillText:  { fontSize: 10, fontWeight: "600" },
    resultCycle:   { fontSize: 12, color: theme.mutedText },
    resultRight:   { alignItems: "flex-end" },
    resultAmount:  { ...typography.subheadline, fontWeight: "500", color: theme.text, fontVariant: ["tabular-nums"] },
    confidenceRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3, justifyContent: "flex-end" },
    confidenceDot: { width: 6, height: 6, borderRadius: 3 },
    confidenceText:{ fontSize: 10, color: theme.quietText },
    rowSep:        { height: 0.5, backgroundColor: theme.border },

    // Fixed bottom add bar
    bottomBar:     { position: "absolute", bottom: 0, left: 0, right: 0, backgroundColor: theme.background, paddingHorizontal: 16, paddingBottom: 40, paddingTop: 12, borderTopWidth: 0.5, borderTopColor: theme.border },
    primaryButton: { borderRadius: 14, paddingVertical: 17, alignItems: "center", justifyContent: "center" },
    primaryButtonText: { fontSize: 17, fontWeight: "600", color: theme.onPrimary },

    // Modal
    modalBackdrop: { flex: 1, backgroundColor: theme.overlay, justifyContent: "flex-end" },
    modalCard:     { backgroundColor: theme.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, gap: 12 },
    modalTitle:    { ...typography.title3, color: theme.text },
    input:         { minHeight: spacing.rowH + 4, borderRadius: 12, borderWidth: 0.5, borderColor: theme.border, backgroundColor: theme.surfaceAlt, color: theme.text, paddingHorizontal: 14, ...typography.body },
    fieldHint:     { ...typography.caption1, color: theme.dangerText, marginTop: -6, marginBottom: 8 },
    cycleRow:      { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    cycleChip:     { borderRadius: 20, borderWidth: 0.5, borderColor: theme.border, paddingHorizontal: 12, paddingVertical: 8 },
    cycleChipActive: { borderColor: theme.primary, backgroundColor: theme.primarySurface },
    cycleText:     { ...typography.caption1, color: theme.mutedText, textTransform: "uppercase", fontWeight: "600" },
    cycleTextActive: { color: theme.primary },
    modalActions:  { flexDirection: "row", gap: 10, marginTop: 4 },
    modalGhostBtn: { flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center", borderRadius: 14, borderWidth: 0.5, borderColor: theme.border },
    modalGhostText:{ ...typography.callout, color: theme.mutedText, fontWeight: "600" },
    modalSaveBtn:  { flex: 1, minHeight: 46, alignItems: "center", justifyContent: "center", borderRadius: 14, backgroundColor: theme.primary },
    modalSaveText: { ...typography.callout, color: theme.onPrimary, fontWeight: "600" }
  });
}

import { router } from "expo-router";
import { Check, Infinity as InfinityIcon, PieChart, ShieldCheck, Sparkles, Users, Wallet, X } from "lucide-react-native";
import { ActivityIndicator, Alert, Platform, Pressable, ScrollView, StyleSheet, Text, ToastAndroid, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useEffect, useMemo, useState, type ComponentType } from "react";
import { useAuthStore } from "../src/auth/authStore";
import { getFeedbackMailto, getLegalUrls } from "../src/config/site";
import { openExternalUrl } from "../src/utils/external-link";
import { freeTrialOf } from "../src/billing/free-trial";
import { pendingSatisfied, readAccessPending, writeAccessPending } from "../src/billing/access-pending";
import { getOfferings, getPackagePrice, getTrialEligibility, purchaseFamily, purchaseLifetime, purchasePro, restorePurchases, type BillingPlan, type ProBillingPeriod, type ZenoOfferings } from "../src/billing/revenueCat";
import { useZenoTheme } from "../src/theme/theme-provider";
import type { ThemeTokens } from "../src/theme/tokens";
import { type as typography } from "../src/theme/typography";
import { fonts } from "../src/theme/zeno";
import { withAlpha } from "../src/utils/subscription-ui";

// ─── Constants ────────────────────────────────────────────────────────────────
// Pricing per the locked D2 decision (Pro $3.99/mo or $29.99/yr ≈ 37% off,
// Family $6.99/mo). Lifetime $79.99 confirmed with the founder 2026-07-05
// (~2.7x the annual price; still undercuts YNAB's $109/year forever — see
// ZENO_MASTER_PLAN.md Phase 2.1). These display strings must match the
// configured RevenueCat products before launch — the live price still comes
// from `getPackagePrice`.

const fallbackPrices = {
  proMonthly: "$3.99",
  proAnnual:  "$29.99",
  proLifetime: "$79.99",
  familyMonthly: "$6.99"
};

// Selection on this screen — a superset of ProBillingPeriod (the recurring
// pro period type) plus "lifetime", a one-time non-consumable purchase with no
// period/trial concept, handled by a separate purchase function.
type PaywallSelection = ProBillingPeriod | "lifetime";

type IconCmp = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

// These are the features Zeno Pro actually unlocks beyond the free tier — every
// item here is gated behind `plan === "pro"` in code (unlimited tracking past
// the 10-sub cap, category budgets, and envelope budgeting). Renewal alerts,
// cancel guides, insights and the AI coach ship free to everyone, so they are
// deliberately NOT listed as Pro unlocks (standards §14 — sell what's real).
const VALUE_PROPS: readonly { Icon: IconCmp; title: string; sub: string }[] = [
  { Icon: InfinityIcon, title: "Unlimited subscriptions", sub: "Track past the 10-subscription free limit" },
  { Icon: PieChart,     title: "Category budgets",         sub: "Set a spending cap for each category" },
  { Icon: Wallet,       title: "Envelope budgeting",       sub: "Fund envelopes and track what's left" }
];
// "No bank login" is how Zeno works for EVERYONE, free included — so it is not
// listed above (each row there renders a check, which would sell a free promise
// as a paid unlock and contradict this file's own rule). It reads as a standing
// commitment beneath the list instead.

// ─── Helpers (logic unchanged) ────────────────────────────────────────────────

function closePaywall() {
  if (router.canGoBack()) { router.back(); return; }
  router.replace("/dashboard");
}

function showSuccessToast(message: string) {
  if (Platform.OS === "android") { ToastAndroid.show(message, ToastAndroid.SHORT); return; }
  Alert.alert("Success", message);
}

function openLegalUrl(url: string) { void openExternalUrl(url); }

// F135: closing the store's own purchase sheet is a choice, not a failure.
// RevenueCat marks it with code "1" (PURCHASE_CANCELLED_ERROR).
function isPurchaseCancelled(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "1";
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Purchase failed. Please try again.";
}

function splitPrice(priceStr: string): { dollars: string; cents: string } {
  const match = priceStr.match(/\$?(\d+)\.(\d+)/);
  if (!match) return { dollars: priceStr.replace("$", ""), cents: "00" };
  return { dollars: match[1], cents: match[2] };
}

// Derive the annual plan's monthly-equivalent big number from the LIVE annual
// price, but only when it's a plain "$<d>.<dd>" (or "$<d>") string. A localized
// or other-currency price (e.g. "29,99 €") returns null, so we show the annual
// figure as-is rather than mis-dividing a comma-decimal into a wrong number.
function perMonthFromAnnual(annualPriceString: string): string | null {
  const match = annualPriceString.match(/^\$(\d+)(?:\.(\d{2}))?$/);
  if (!match) return null;
  const value = Number(match[1]) + (match[2] ? Number(match[2]) / 100 : 0);
  return `$${(value / 12).toFixed(2)}`;
}

// Annual-vs-monthly discount from the live prices — only when BOTH are plain USD
// amounts, so a localized/other-currency price never yields a bogus percentage.
// Returns null (badge suppressed) when it can't be computed truthfully.
function parseUsd(priceString: string): number | null {
  const match = priceString.match(/^\$(\d+)(?:\.(\d{2}))?$/);
  if (!match) return null;
  return Number(match[1]) + (match[2] ? Number(match[2]) / 100 : 0);
}

function usdSavingsPercent(monthlyPriceString: string, annualPriceString: string): number | null {
  const monthly = parseUsd(monthlyPriceString);
  const annual = parseUsd(annualPriceString);
  if (monthly === null || annual === null || monthly <= 0) return null;
  const pct = Math.round((1 - annual / (monthly * 12)) * 100);
  return pct > 0 ? pct : null;
}

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function PaywallScreen() {
  const { theme } = useZenoTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const setPlan = useAuthStore((state) => state.setPlan);
  const [period, setPeriod]                     = useState<PaywallSelection>("annual");
  const [offerings, setOfferings]               = useState<ZenoOfferings | null>(null);
  const [isLoadingOfferings, setIsLoadingOfferings] = useState(true);
  const [isPurchasing, setIsPurchasing]         = useState(false);
  // The plan just bought (F136: the success screen said "Welcome to Pro" after
  // a Family purchase); null until a purchase completes.
  const [purchasedPlan, setPurchasedPlan]       = useState<BillingPlan | null>(null);
  const [trialEligibility, setTrialEligibility] = useState<Record<string, number>>({});
  const [error, setError]                       = useState<string | null>(null);
  const [awaitingAccess, setAwaitingAccessState] = useState<"pro" | "family" | null>(null);
  const currentPlan = useAuthStore((state) => state.plan);
  // C05: the pending state is kept on the phone, so closing and reopening the
  // paywall cannot lead to a second checkout for one plan (access-pending.ts).
  const setAwaitingAccess = (next: "pro" | "family" | null) => {
    setAwaitingAccessState(next);
    void writeAccessPending(next);
  };
  useEffect(() => {
    let live = true;
    void readAccessPending().then((pending) => {
      if (!live || !pending) return;
      if (pendingSatisfied(pending, currentPlan)) void writeAccessPending(null);
      else setAwaitingAccessState(pending);
    });
    return () => {
      live = false;
    };
    // Read once, on open: the plan at that moment decides.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let mounted = true;
    void getOfferings()
      .then(async (nextOfferings) => {
        if (!mounted) return;
        setOfferings(nextOfferings);
        const ids = [nextOfferings.proMonthly, nextOfferings.proAnnual].flatMap((pkg) => (pkg ? [pkg.product.identifier] : []));
        const eligibility = await getTrialEligibility(ids);
        if (mounted) setTrialEligibility(eligibility);
      })
      // No offerings: `storeUnavailable` below says so, and locks checkout.
      .catch(() => undefined)
      .finally(() => { if (mounted) setIsLoadingOfferings(false); });
    return () => { mounted = false; };
  }, []);

  // C09: a build whose store returned no product at all (no store configured,
  // or the store could not be reached) must not promise a checkout it cannot
  // do. It used to show the planned prices with "Subscribe for $29.99/yr ·
  // Charged today" and fail only after the tap.
  const storeUnavailable = !isLoadingOfferings
    && !(offerings?.proMonthly || offerings?.proAnnual || offerings?.proLifetime || offerings?.familyMonthly);
  const checkoutLocked = isPurchasing || isLoadingOfferings || storeUnavailable;

  // Live store prices are primary; the hardcoded fallbacks are only used before
  // offerings load or when RevenueCat isn't configured (P2.10).
  const familyPrice = getPackagePrice(offerings?.familyMonthly ?? null, fallbackPrices.familyMonthly);
  const lifetimePrice = getPackagePrice(offerings?.proLifetime ?? null, fallbackPrices.proLifetime);
  const proMonthlyPrice = getPackagePrice(offerings?.proMonthly ?? null, fallbackPrices.proMonthly);
  const proAnnualPrice = getPackagePrice(offerings?.proAnnual ?? null, fallbackPrices.proAnnual);
  const annualPerMonth = perMonthFromAnnual(proAnnualPrice);

  // Annual shows a monthly-equivalent big number when we can derive one from the
  // live annual price; otherwise the annual price itself (never a stale hardcode).
  // Lifetime shows its one-time price directly (never a "/mo" figure).
  const displayPrice = period === "lifetime"
    ? lifetimePrice
    : period === "annual"
      ? (annualPerMonth ?? proAnnualPrice)
      : proMonthlyPrice;
  const { dollars: priceDollars, cents: priceCents } = splitPrice(displayPrice);
  // The big-number layout ("$" + dollars + ".cents") only works for a plain USD
  // amount. For a localized store price (e.g. "29,99 €", "£3.99") render the raw
  // string so we never show a wrong symbol or a garbled "$29,99 €.00".
  const isPlainUsdPrice = /^\$\d+(?:\.\d{2})?$/.test(displayPrice);
  const showPerMonthSuffix = period === "monthly" || (period === "annual" && annualPerMonth !== null);
  const showPerYearSuffix = period === "annual" && annualPerMonth === null;
  // Derive the annual-vs-monthly discount from the LIVE prices when both parse as
  // plain USD; null (badge hidden) otherwise, so we never assert an unverified %.
  const savingsPercent = usdSavingsPercent(proMonthlyPrice, proAnnualPrice);
  const pricePeriodDesc = period === "lifetime"
    ? "one payment · yours forever, no trial needed"
    : period === "annual"
      ? (annualPerMonth ? `billed as ${proAnnualPrice}/year` : "billed annually · cancel anytime")
      : "billed monthly · cancel anytime";

  // F134: a free trial is promised only when the store offers this user one
  // (src/billing/free-trial.ts); it was "7-day free trial" whatever the store said.
  const selectedPackage = period === "annual" ? offerings?.proAnnual ?? null : period === "monthly" ? offerings?.proMonthly ?? null : null;
  const freeTrial = freeTrialOf(selectedPackage, Platform.OS, selectedPackage ? trialEligibility[selectedPackage.product.identifier] : undefined);
  const ctaLabel = storeUnavailable
    ? "Not available yet"
    : period === "lifetime"
    ? `Buy once for ${lifetimePrice}`
    : freeTrial
      ? `Start ${freeTrial.length} free trial`
      : `Subscribe for ${period === "annual" ? `${proAnnualPrice}/yr` : `${proMonthlyPrice}/mo`}`;
  // F133: it also said "we'll remind you before it does"; nothing schedules that.
  const ctaSubText = storeUnavailable
    ? "Nothing will be charged."
    : period === "lifetime"
    ? "One-time payment · no recurring charge, ever"
    : freeTrial
      ? "No charge until the trial ends · cancel anytime"
      : "Charged today · cancel anytime";

  async function handlePurchasePro() {
    if (period === "lifetime") {
      setIsPurchasing(true);
      setError(null);
      try {
        finishPurchase(await purchaseLifetime());
      } catch (purchaseError) {
        if (!isPurchaseCancelled(purchaseError)) setError(getErrorMessage(purchaseError));
      } finally {
        setIsPurchasing(false);
      }
      return;
    }
    setIsPurchasing(true);
    setError(null);
    try {
      const plan = await purchasePro(period);
      finishPurchase(plan);
    } catch (purchaseError) {
      if (!isPurchaseCancelled(purchaseError)) setError(getErrorMessage(purchaseError));
    } finally {
      setIsPurchasing(false);
    }
  }

  async function handlePurchaseFamily() {
    setIsPurchasing(true);
    setError(null);
    try {
      const plan = await purchaseFamily();
      finishPurchase(plan, "family");
    } catch (purchaseError) {
      if (!isPurchaseCancelled(purchaseError)) setError(getErrorMessage(purchaseError));
    } finally {
      setIsPurchasing(false);
    }
  }

  async function handleRestore() {
    setIsPurchasing(true);
    setError(null);
    try {
      const plan = await restorePurchases();
      if (plan === "free") {
        setError("No active Zeno subscription was found on this store account.");
        return;
      }
      setPlan(plan);
      if (awaitingAccess === "family" && plan !== "family") {
        setError("Pro is active, but Family access is still pending.");
        return;
      }
      if (awaitingAccess) setAwaitingAccess(null);
      showSuccessToast(`Restored Zeno ${plan}.`);
      closePaywall();
    } catch (restoreError) {
      setError(getErrorMessage(restoreError));
    } finally {
      setIsPurchasing(false);
    }
  }

  function finishPurchase(plan: BillingPlan, expected: "pro" | "family" = "pro") {
    if (plan !== "free") setPlan(plan);
    if (plan === "free" || (expected === "family" && plan !== "family")) {
      setAwaitingAccess(expected);
      return;
    }
    showSuccessToast(`Zeno ${plan === "family" ? "Family" : "Pro"} is active.`);
    setPurchasedPlan(plan);
  }

  if (awaitingAccess) {
    return (
      <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
        <ScrollView contentContainerStyle={[styles.successScreen, { flexGrow: 1, flex: undefined }]}>
          <Text accessibilityRole="header" style={styles.successTitle}>Access pending</Text>
          <Text style={styles.successBody}>
            The store completed checkout, but your {awaitingAccess === "family" ? "Family" : "Pro"} access isn’t active yet. Don’t buy again. Restore purchases with the same store account.
          </Text>
          {error ? <Text accessibilityRole="alert" style={styles.errorText}>{error}</Text> : null}
          <Pressable accessibilityRole="button" disabled={isPurchasing} style={styles.successBtn} onPress={() => void handleRestore()}>
            <Text style={styles.successBtnText}>{isPurchasing ? "Restoring…" : "Restore purchases"}</Text>
          </Pressable>
          <Text style={styles.successBody}>Still waiting? Contact Zeno with the plan and purchase date. Leave out payment details.</Text>
          <Pressable accessibilityRole="link" onPress={() => void openExternalUrl(getFeedbackMailto())}>
            <Text selectable style={styles.footerLink}>{getFeedbackMailto().slice(7)}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" style={{ padding: 16 }} onPress={closePaywall}>
            <Text style={styles.footerLink}>Close</Text>
          </Pressable>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── Success state ──
  if (purchasedPlan !== null) {
    return (
      <SafeAreaView style={[styles.safeArea, styles.successScreen]} edges={["top", "bottom"]}>
        <Sparkles size={48} color={theme.primary} strokeWidth={2} />
        <Text style={styles.successTitle}>{purchasedPlan === "family" ? "Welcome to Family" : "Welcome to Pro"}</Text>
        <Text style={styles.successBody}>
          Your plan is active. Continue where you left off.
        </Text>
        <Pressable accessibilityRole="button" style={styles.successBtn} onPress={closePaywall}>
          <Text style={styles.successBtnText}>Get Started</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  // ── Main paywall ──
  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      {/* Close button */}
      <Pressable accessibilityRole="button" accessibilityLabel="Close paywall" hitSlop={10} style={styles.closeBtn} onPress={closePaywall}>
        <X size={16} color={theme.mutedText} strokeWidth={2} />
      </Pressable>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>

        {/* Hero */}
        <View style={styles.hero}>
          <View style={styles.proBadge}>
            <Sparkles size={13} color={theme.primary} strokeWidth={2} />
            <Text style={styles.proBadgeText}>Zeno Pro</Text>
          </View>

          <Text style={styles.headline}>Unlock everything.</Text>
          <Text style={styles.headlineMuted}>Save more.</Text>
          <Text style={styles.heroBody}>
            Unlimited tracking, per-category budgets, and envelope budgeting — and we never see your bank.
          </Text>
        </View>

        {/* Pricing toggle */}
        <View style={styles.toggle}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: period === "monthly" }}
            accessibilityLabel={`Monthly plan, ${proMonthlyPrice} per month`}
            onPress={() => setPeriod("monthly")}
            style={[styles.toggleOption, period === "monthly" && styles.toggleOptionActive]}
          >
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.toggleTitle, period === "monthly" ? styles.toggleTitleActive : styles.toggleTitleInactive]}>Monthly</Text>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.togglePrice, period === "monthly" ? styles.togglePriceActive : styles.togglePriceInactive]}>{proMonthlyPrice}/mo</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: period === "annual" }}
            accessibilityLabel={`Annual plan, ${proAnnualPrice} per year${savingsPercent !== null ? `, save ${savingsPercent} percent` : ""}`}
            onPress={() => setPeriod("annual")}
            style={[styles.toggleOption, period === "annual" && styles.toggleOptionActive]}
          >
            <View style={styles.toggleTitleRow}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.toggleTitle, period === "annual" ? styles.toggleTitleActive : styles.toggleTitleInactive]}>Annual</Text>
              {savingsPercent !== null ? (
                <View style={styles.saveBadge}>
                  <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.saveBadgeText}>Save {savingsPercent}%</Text>
                </View>
              ) : null}
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.togglePrice, period === "annual" ? styles.togglePriceActive : styles.togglePriceInactive]}>{proAnnualPrice}/yr</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected: period === "lifetime" }}
            accessibilityLabel={`Lifetime plan, ${lifetimePrice} one-time payment, own it forever`}
            onPress={() => setPeriod("lifetime")}
            style={[styles.toggleOption, period === "lifetime" && styles.toggleOptionActive]}
          >
            <View style={styles.toggleTitleRow}>
              <InfinityIcon size={13} color={period === "lifetime" ? theme.text : theme.mutedText} strokeWidth={2.5} />
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.toggleTitle, period === "lifetime" ? styles.toggleTitleActive : styles.toggleTitleInactive]}>Lifetime</Text>
            </View>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={[styles.togglePrice, period === "lifetime" ? styles.togglePriceActive : styles.togglePriceInactive]}>{lifetimePrice}</Text>
          </Pressable>
        </View>

        {/* Price display */}
        <View style={styles.priceBlock}>
          {isLoadingOfferings ? (
            <ActivityIndicator color={theme.primary} size="large" />
          ) : (
            <>
              <View style={styles.priceRow}>
                {isPlainUsdPrice ? (
                  <>
                    <Text style={styles.priceDollarSign}>$</Text>
                    <Text style={styles.priceDollars}>{priceDollars}</Text>
                    <View style={styles.priceRight}>
                      <Text style={styles.priceCents}>.{priceCents}</Text>
                      {showPerMonthSuffix ? <Text style={styles.pricePer}>/mo</Text> : null}
                      {showPerYearSuffix ? <Text style={styles.pricePer}>/yr</Text> : null}
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={styles.priceDollars}>{displayPrice}</Text>
                    <View style={styles.priceRight}>
                      {showPerMonthSuffix ? <Text style={styles.pricePer}>/mo</Text> : null}
                      {showPerYearSuffix ? <Text style={styles.pricePer}>/yr</Text> : null}
                    </View>
                  </>
                )}
              </View>
              <Text style={styles.priceDesc}>{pricePeriodDesc}</Text>
              {period === "lifetime" ? (
                <Text style={styles.lifetimeAnchor}>YNAB charges $109 — every single year. This is once, ever.</Text>
              ) : null}
            </>
          )}
        </View>

        {/* Value props */}
        <View style={styles.groupCard}>
          {VALUE_PROPS.map((prop, index) => {
            const isLast = index === VALUE_PROPS.length - 1;
            return (
              <View key={prop.title}>
                <View style={styles.propRow}>
                  <View style={styles.propIcon} accessible={false} importantForAccessibility="no-hide-descendants">
                    <prop.Icon size={18} color={theme.primary} strokeWidth={2} />
                  </View>
                  <View style={styles.propText}>
                    <Text style={styles.propTitle}>{prop.title}</Text>
                    <Text style={styles.propSub}>{prop.sub}</Text>
                  </View>
                  <Check size={16} color={theme.success} strokeWidth={2.5} />
                </View>
                {!isLast ? <View style={styles.propSep} /> : null}
              </View>
            );
          })}
        </View>

        {/* Standing commitment — true on every plan, so deliberately outside the
            list above and without a check: it is not something Pro buys you. */}
        <View style={styles.commitmentRow}>
          <ShieldCheck size={15} color={theme.mutedText} strokeWidth={2} />
          <Text style={styles.commitmentText}>
            No bank login on any plan — free included. Your subscriptions stay encrypted on this device unless you turn on a cloud feature.
          </Text>
        </View>

        {/* Error */}
        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        {storeUnavailable ? (
          <Text accessibilityRole="alert" style={styles.errorText}>
            Purchases are not available right now, so nothing can be charged here. The prices shown are planned, not store prices. Zeno Free keeps working: up to 10 subscriptions, reminders and cancellation guides. If you have already paid, use Restore purchases.
          </Text>
        ) : null}

        {/* CTA */}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: checkoutLocked }}
          disabled={checkoutLocked}
          onPress={() => void handlePurchasePro()}
          style={[styles.ctaBtn, checkoutLocked && { opacity: 0.7 }]}
        >
          {isPurchasing
            ? <ActivityIndicator color={theme.onPrimary} />
            : <Text style={styles.ctaBtnText}>{ctaLabel}</Text>
          }
        </Pressable>
        <Text style={styles.ctaSubText}>{ctaSubText}</Text>

        {/* Family plan row */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={storeUnavailable ? "Family plan, not available yet" : `Family plan, up to 5 members, ${familyPrice} per month`}
          accessibilityState={{ disabled: checkoutLocked }}
          disabled={checkoutLocked}
          onPress={() => void handlePurchaseFamily()}
          style={styles.familyRow}
        >
          <View style={styles.familyIcon}>
            <Users size={20} color={theme.primary} strokeWidth={2} />
          </View>
          <View style={styles.familyText}>
            <Text style={styles.familyTitle}>Family plan</Text>
            <Text style={styles.familySub}>Up to 5 members · {familyPrice}/mo</Text>
          </View>
          <Text style={styles.familyViewLink}>{storeUnavailable ? "Not yet" : "Choose"}</Text>
        </Pressable>

        {/* Footer links */}
        <View style={styles.footer}>
          <Pressable accessibilityRole="button" accessibilityLabel="Restore purchases" hitSlop={8} onPress={() => void handleRestore()}>
            <Text style={styles.footerLink}>Restore purchases</Text>
          </Pressable>
          <Text style={styles.footerDot} accessible={false}>·</Text>
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => openLegalUrl(getLegalUrls().terms)}>
            <Text style={styles.footerLink}>Terms of Service</Text>
          </Pressable>
          <Text style={styles.footerDot} accessible={false}>·</Text>
          <Pressable accessibilityRole="link" hitSlop={8} onPress={() => openLegalUrl(getLegalUrls().privacy)}>
            <Text style={styles.footerLink}>Privacy Policy</Text>
          </Pressable>
        </View>

      </ScrollView>

      {/* Loading overlay */}
      {isPurchasing ? (
        <View style={styles.overlay}>
          <View style={styles.overlayCard}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={styles.overlayText}>Processing...</Text>
          </View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

function createStyles(theme: ThemeTokens) {
  return StyleSheet.create({
    safeArea:     { flex: 1, backgroundColor: theme.background },
    scrollContent:{ paddingBottom: 40, backgroundColor: theme.background },

    // Close button
    closeBtn:     { position: "absolute", top: 52, right: 20, zIndex: 10, width: 30, height: 30, borderRadius: 15, backgroundColor: theme.surfaceAlt, alignItems: "center", justifyContent: "center" },

    // Hero
    hero:         { alignItems: "center", paddingHorizontal: 24, paddingTop: 60, paddingBottom: 28 },
    proBadge:     { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: theme.primarySurface, borderWidth: 0.5, borderColor: withAlpha(theme.primary, 0.25), borderRadius: 20, paddingHorizontal: 16, paddingVertical: 6, marginBottom: 24 },
    proBadgeText: { fontSize: 13, fontFamily: fonts.sans.semibold, color: theme.primary },
    headline:     { fontSize: 30, fontFamily: fonts.display.bold, color: theme.text, letterSpacing: -1.0, lineHeight: 34, textAlign: "center" },
    headlineMuted:{ fontSize: 30, fontFamily: fonts.display.bold, color: theme.mutedText, letterSpacing: -1.0, lineHeight: 34, textAlign: "center", marginBottom: 12 },
    heroBody:     { fontSize: 16, fontFamily: fonts.sans.regular, color: theme.mutedText, lineHeight: 24, textAlign: "center" },

    // Toggle
    toggle:           { marginHorizontal: 16, marginBottom: 8, backgroundColor: theme.card, borderRadius: 14, padding: 3, flexDirection: "row", gap: 3 },
    toggleOption:     { flex: 1, borderRadius: 11, paddingVertical: 10, paddingHorizontal: 4, alignItems: "center", justifyContent: "center" },
    toggleOptionActive:{ backgroundColor: theme.surfaceAlt },
    // Wraps: on a narrow phone the "Save 37%" badge drops under "Annual"
    // instead of printing over the options beside it.
    toggleTitleRow:   { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "center", columnGap: 6, rowGap: 2 },
    toggleTitle:      { fontSize: 14, fontFamily: fonts.sans.semibold, textAlign: "center" },
    toggleTitleActive: { color: theme.text },
    toggleTitleInactive:{ color: theme.mutedText },
    togglePrice:      { fontSize: 12, fontFamily: fonts.mono.regular, textAlign: "center", marginTop: 2 },
    togglePriceActive:{ color: theme.mutedText },
    togglePriceInactive:{ color: theme.quietText },
    saveBadge:        { backgroundColor: theme.successSurface, borderRadius: 20, paddingHorizontal: 8, paddingVertical: 2 },
    saveBadgeText:    { fontSize: 10, fontFamily: fonts.sans.bold, color: theme.successText },

    // Price display
    priceBlock:    { alignItems: "center", paddingVertical: 24, paddingHorizontal: 20 },
    // Bottom-aligned, not baseline: on Android a baseline row that holds the
    // cents/period column measured the big number 35dp tall and cut its top off.
    priceRow:      { flexDirection: "row", alignItems: "flex-end", gap: 4 },
    priceDollarSign:{ fontSize: 24, fontFamily: fonts.mono.regular, color: theme.mutedText, marginBottom: 8 },
    priceDollars:  { fontSize: 56, lineHeight: 64, fontFamily: fonts.mono.bold, color: theme.text, letterSpacing: -3, fontVariant: ["tabular-nums"] },
    priceRight:    { flexDirection: "column", alignItems: "flex-start", marginBottom: 8, gap: 2 },
    priceCents:    { fontSize: 24, fontFamily: fonts.mono.regular, color: theme.mutedText },
    pricePer:      { fontSize: 14, fontFamily: fonts.sans.regular, color: theme.quietText, marginTop: 2 },
    priceDesc:     { marginTop: 8, fontSize: 14, fontFamily: fonts.sans.regular, color: theme.quietText, textAlign: "center" },
    lifetimeAnchor:{ marginTop: 10, fontSize: 13, fontFamily: fonts.sans.semibold, color: theme.successText, textAlign: "center", paddingHorizontal: 24 },

    // Value props
    groupCard:     { marginHorizontal: 16, marginBottom: 8, backgroundColor: theme.card, borderRadius: 16, overflow: "hidden" },
    propRow:       { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 13 },
    propIcon:      { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: theme.primarySurface },
    propText:      { flex: 1 },
    propTitle:     { ...typography.subheadline, color: theme.text },
    propSub:       { ...typography.caption1, color: theme.mutedText, marginTop: 2 },
    propSep:       { position: "absolute", left: 66, right: 0, bottom: 0, height: 0.5, backgroundColor: theme.border },

    // Standing commitment (true on every plan)
    commitmentRow:  { flexDirection: "row", alignItems: "flex-start", columnGap: 8, marginHorizontal: 16, marginTop: 10, marginBottom: 4 },
    commitmentText: { ...typography.footnote, flex: 1, color: theme.mutedText, lineHeight: 18 },

    // Error
    errorText:     { ...typography.footnote, color: theme.dangerText, textAlign: "center", marginHorizontal: 16 },

    // CTA
    ctaBtn:        { marginHorizontal: 16, marginBottom: 12, backgroundColor: theme.primary, borderRadius: 16, paddingVertical: 18, flexDirection: "row", alignItems: "center", justifyContent: "center" },
    ctaBtnText:    { fontSize: 17, fontFamily: fonts.sans.bold, color: theme.onPrimary, letterSpacing: -0.3 },
    ctaSubText:    { textAlign: "center", fontSize: 12, fontFamily: fonts.sans.regular, color: theme.quietText, marginTop: 8, marginBottom: 20 },

    // Family row
    familyRow:     { marginHorizontal: 16, marginBottom: 16, backgroundColor: theme.card, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 14, flexDirection: "row", alignItems: "center", gap: 12 },
    familyIcon:    { width: 36, height: 36, borderRadius: 10, backgroundColor: theme.primarySurface, alignItems: "center", justifyContent: "center" },
    familyText:    { flex: 1 },
    familyTitle:   { ...typography.subheadline, color: theme.text },
    familySub:     { ...typography.caption1, color: theme.mutedText },
    familyViewLink:{ fontSize: 14, fontFamily: fonts.sans.semibold, color: theme.primary },

    // Footer
    footer:        { paddingHorizontal: 12, flexDirection: "row", flexWrap: "wrap", justifyContent: "center", alignItems: "center", columnGap: 8, rowGap: 10, marginBottom: 16 },
    footerLink:    { fontSize: 12, fontFamily: fonts.sans.regular, color: theme.quietText },
    footerDot:     { fontSize: 12, color: theme.quietText },

    // Loading overlay
    overlay:       { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: theme.overlay, alignItems: "center", justifyContent: "center", zIndex: 100 },
    overlayCard:   { backgroundColor: theme.card, borderRadius: 20, padding: 28, alignItems: "center", gap: 16 },
    overlayText:   { fontSize: 16, fontFamily: fonts.sans.medium, color: theme.text, marginTop: 8 },

    // Success screen
    successScreen: { alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
    successTitle:  { fontSize: 28, fontFamily: fonts.display.bold, color: theme.text, letterSpacing: -1.0, marginBottom: 12, marginTop: 24, textAlign: "center" },
    successBody:   { fontSize: 16, fontFamily: fonts.sans.regular, color: theme.mutedText, textAlign: "center", lineHeight: 24, marginBottom: 36 },
    successBtn:    { backgroundColor: theme.primary, borderRadius: 14, paddingVertical: 17, paddingHorizontal: 32 },
    successBtnText:{ fontSize: 17, fontFamily: fonts.sans.semibold, color: theme.onPrimary }
  });
}

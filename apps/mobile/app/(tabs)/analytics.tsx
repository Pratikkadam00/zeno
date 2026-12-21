import { buildMonthlySpendHistory, monthlyAmount, type Subscription } from "@zeno/shared";
import { billingSuffix } from "../../src/utils/billing-label";
import { router } from "expo-router";
import { useMemo, useState, type ComponentType } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { AlarmClock, AlertTriangle, ArrowDown, ArrowUp, BarChart3, ChevronRight, CircleCheck, ClipboardList, Copy, Moon, PiggyBank, Target, TrendingUp, X } from "lucide-react-native";
import { useBudgetStore } from "../../src/data/budget-store";
import { budgetStatus, computeBudgetForecast } from "../../src/finance/budget";
import { useSubscriptionStore } from "../../src/data/subscription-store";
import { comparisonPair, describeSaving, generateInsights } from "../../src/insights/insightsEngine";
import type { Insight } from "../../src/insights/insightsEngine";
import { currencySymbol, formatMoney } from "../../src/utils/format";
import { categoryLabel, formatShortDate, getCategoryColor, getDaysRemaining, getUrgencyBadge, withAlpha } from "../../src/utils/subscription-ui";
import { Button, Input, LedgerLine, ServiceAvatar } from "../../src/components/zeno";
import { useZenoTheme } from "../../src/theme/theme-provider";
import type { ThemeTokens } from "../../src/theme/tokens";
import { type as typography } from "../../src/theme/typography";
import { fonts } from "../../src/theme/zeno";
import { spacing } from "../../src/theme/spacing";

// ─── Helpers ─────────────────────────────────────────────────────────────────

type IconCmp = ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

function insightIconMeta(type: Insight["type"], theme: ThemeTokens): { bg: string; Icon: IconCmp } {
  switch (type) {
    case "unused":                return { bg: theme.warningSurface, Icon: Moon };
    case "duplicate":             return { bg: theme.primarySurface, Icon: Copy };
    case "annual_saving":         return { bg: theme.successSurface, Icon: PiggyBank };
    case "trial_ending":          return { bg: theme.dangerSurface,  Icon: AlarmClock };
    case "high_spend":            return { bg: theme.surfaceAlt,     Icon: BarChart3 };
    case "cancellation_reminder": return { bg: theme.surfaceAlt,     Icon: CircleCheck };
    default:                      return { bg: theme.surfaceAlt,     Icon: ClipboardList };
  }
}

function insightAccentColor(type: Insight["type"], theme: ThemeTokens): string {
  switch (type) {
    case "unused":                return theme.warning;
    case "duplicate":             return theme.primary;
    case "annual_saving":         return theme.success;
    case "trial_ending":          return theme.danger;
    case "high_spend":            return theme.secondary;
    case "spend_summary":         return theme.mutedText; // was surfaceAlt = the icon tile's own bg, so the icon was painted invisible
    case "cancellation_reminder": return theme.quietText;
  }
}



// ─── Screen ──────────────────────────────────────────────────────────────────

export default function AnalyticsScreen() {
  const { theme } = useZenoTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { subscriptions, spendSummary, totalMonthlyMinor, homeCurrency, fx } = useSubscriptionStore();
  const { config: budgetConfig } = useBudgetStore();
  const budgetForecast = computeBudgetForecast(subscriptions, undefined, fx);
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [sortDirection, setSortDirection] = useState<"desc" | "asc">("desc");

  const insights = useMemo(() => generateInsights(subscriptions, fx), [subscriptions, fx]);
  const visibleInsights = insights.filter((i) => !dismissed.includes(i.id));

  const sortedSubscriptions = useMemo(() =>
    [...subscriptions].sort((a, b) =>
      sortDirection === "desc"
        ? monthlyAmount(b) - monthlyAmount(a)
        : monthlyAmount(a) - monthlyAmount(b)
    ),
    [subscriptions, sortDirection]
  );

  // ── 6-month spend history (actual cash-out per month, derived from real
  // subscription cycles — annual charges spike in their anniversary month). ──
  const chartData = useMemo(() => {
    const history = buildMonthlySpendHistory(subscriptions, 6, undefined, fx);
    // F164: each month's full name, for the screen-reader label.
    const monthName = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
    return history.map((point, i) => ({
      label: point.label,
      fullName: monthName.format(new Date(Date.UTC(point.year, point.month, 1))),
      isCurrent: i === history.length - 1,
      amountMinor: point.amountMinor
    }));
  }, [subscriptions, fx]);

  const maxBarAmount = Math.max(...chartData.map((d) => d.amountMinor), 1);

  // ── Category breakdown from spendSummary ──
  const categoryRows = useMemo(() =>
    [...spendSummary.byCategory]
      .filter((c) => c.monthlyMinor > 0)
      .sort((a, b) => b.monthlyMinor - a.monthlyMinor),
    [spendSummary.byCategory]
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={["top"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>

        {/* Page header */}
        <View style={styles.pageHeader}>
          <Text style={styles.pageTitle}>Insights</Text>
        </View>

        {/* ── Budget entry ── */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Budget"
          onPress={() => router.push("/budget" as never)}
          style={styles.budgetEntry}
        >
          <View style={styles.budgetEntryIcon}>
            <Target size={20} color={theme.mutedText} strokeWidth={2} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.budgetEntryTitle}>Budget</Text>
            <Text style={styles.budgetEntrySub}>
              {budgetConfig.capMinor == null
                ? `Set a cap — forecast ${currencySymbol(homeCurrency)}${(budgetForecast.projectedMinor / 100).toFixed(0)} this month`
                : `Forecast ${currencySymbol(homeCurrency)}${(budgetForecast.projectedMinor / 100).toFixed(2)} / ${currencySymbol(homeCurrency)}${Math.round(budgetConfig.capMinor / 100)} this month`}
            </Text>
          </View>
          {budgetConfig.capMinor == null ? (
            <ChevronRight size={18} color={theme.quietText} strokeWidth={2} />
          ) : (() => {
            const status = budgetStatus(budgetForecast.projectedMinor, budgetConfig.capMinor);
            const main = status === "over" ? theme.danger : status === "approaching" ? theme.warning : theme.success;
            const SIcon = status === "over" ? AlertTriangle : status === "approaching" ? TrendingUp : CircleCheck;
            const label = status === "over" ? "Over" : status === "approaching" ? "Close" : "On pace";
            return (
              <View style={[styles.budgetPill, { borderBottomColor: main }]}>
                <SIcon size={13} color={main} strokeWidth={2} />
                <Text style={[styles.budgetPillText, { color: main }]}>{label}</Text>
              </View>
            );
          })()}
        </Pressable>

        {/* ── Monthly spend chart ── */}
        <Text style={styles.sectionLabel}>MONTHLY SPEND</Text>
        <View style={styles.chartCard}>
          <Text style={styles.chartTotal}>{formatMoney(totalMonthlyMinor, homeCurrency)}</Text>
          <Text style={styles.chartTotalSub}>this month</Text>
          {spendSummary.excludedCurrencyCount ? (
            <Text style={styles.excludedNote}>
              {spendSummary.excludedCurrencyCount} subscription{spendSummary.excludedCurrencyCount > 1 ? "s" : ""} in other currencies not included.
            </Text>
          ) : null}
          <View style={styles.barRow}>
            {chartData.map((entry, i) => {
              const barH = Math.max(4, Math.round((entry.amountMinor / maxBarAmount) * 80));
              return (
                // F164: one element per month for a screen reader, with its
                // amount (the bars alone were visual only).
                <View
                  key={i}
                  style={styles.barColumn}
                  accessible
                  accessibilityLabel={`${entry.fullName}, ${formatMoney(entry.amountMinor, homeCurrency)}${entry.isCurrent ? ", this month" : ""}`}
                >
                  {entry.isCurrent ? (
                    <Text style={styles.barValueLabel}>{formatMoney(entry.amountMinor, homeCurrency)}</Text>
                  ) : null}
                  <View style={[styles.bar, {
                    height: barH,
                    backgroundColor: entry.isCurrent ? theme.primary : theme.surfaceAlt
                  }]} />
                  <Text style={[styles.barLabel, { color: entry.isCurrent ? theme.primary : theme.quietText }]}>
                    {entry.label}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* ── Insights feed ── */}
        <Text style={styles.sectionLabel}>INSIGHTS</Text>
        {visibleInsights.length === 0 ? (
          <View style={styles.emptyState}>
            <CircleCheck size={40} color={theme.success} strokeWidth={2} />
            <Text style={[styles.emptyTitle, { marginTop: 16 }]}>All caught up</Text>
            <Text style={styles.emptyBody}>No insights right now. Check back later.</Text>
          </View>
        ) : (
          visibleInsights.map((insight) => {
            const iconMeta = insightIconMeta(insight.type, theme);
            return (
              <View key={insight.id} style={styles.insightCard}>
                <View style={[styles.insightAccent, { backgroundColor: insightAccentColor(insight.type, theme) }]} />
                <View style={styles.insightContent}>
                  <View style={styles.insightTopRow}>
                    <View style={styles.insightIconWrap} accessible={false} importantForAccessibility="no-hide-descendants">
                      <iconMeta.Icon size={17} color={insightAccentColor(insight.type, theme)} strokeWidth={2} />
                    </View>
                    <View style={styles.insightTextWrap}>
                      <Text style={styles.insightTitle}>{insight.title}</Text>
                      <Text style={styles.insightMessage}>{insight.message}</Text>
                      {/* C03: each figure says what it is (a scenario, an estimate,
                          or what stops after a confirmed cancellation); none is "Save". */}
                      {describeSaving(insight, (minor) => formatMoney(minor, homeCurrency)) ? (
                        <View style={styles.insightSavingPill}>
                          <Text style={styles.insightSavingText}>
                            {describeSaving(insight, (minor) => formatMoney(minor, homeCurrency))}
                          </Text>
                        </View>
                      ) : null}
                      {insight.type === "duplicate" ? (
                        comparisonPair(subscriptions, insight.subscriptionIds) ? (
                          <ToolComparison plans={comparisonPair(subscriptions, insight.subscriptionIds)!} />
                        ) : null
                      ) : insight.actionLabel ? (
                        <Pressable accessibilityRole="button" onPress={() => insight.actionRoute && router.push(insight.actionRoute as never)}>
                          <Text style={styles.insightAction}>{insight.actionLabel}</Text>
                        </Pressable>
                      ) : null}
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Dismiss insight"
                      hitSlop={10}
                      style={styles.dismissBtn}
                      onPress={() => setDismissed((c) => [...c, insight.id])}
                    >
                      <X size={18} color={theme.quietText} strokeWidth={2} />
                    </Pressable>
                  </View>
                </View>
              </View>
            );
          })
        )}

        {/* ── Category breakdown ── */}
        {/* Where it goes — ledger lines with inline tick bars, on the paper.
            The DS rejects the donut chart and the avatar-per-category card list:
            a colour tick + a rule carries the category, and the bar sits under
            the line it belongs to. */}
        <Text style={styles.sectionLabel}>WHERE IT GOES</Text>
        <View style={{ paddingHorizontal: 20 }}>
          {categoryRows.length === 0 ? (
            <Text style={styles.emptyRowText}>No spend data yet</Text>
          ) : (
            categoryRows.map((cat) => {
              const pct = Math.min((cat.monthlyMinor / Math.max(spendSummary.totalMonthlyMinor, 1)) * 100, 100);
              const barColor = getCategoryColor(cat.category, theme);
              return (
                <View key={cat.category} style={{ paddingBottom: 8, borderBottomWidth: 1, borderColor: theme.rule }}>
                  <View style={{ flexDirection: "row", alignItems: "center", columnGap: 8 }}>
                    <View style={{ width: 10, height: 3, backgroundColor: barColor }} />
                    <View style={{ flex: 1 }}>
                      <LedgerLine
                        label={categoryLabel(cat.category)}
                        sub={`${Math.round(pct)}%`}
                        value={formatMoney(cat.monthlyMinor, homeCurrency)}
                        style={{ paddingTop: 5, paddingBottom: 3 }}
                      />
                    </View>
                  </View>
                  <View style={{ height: 3, backgroundColor: theme.surfaceAlt }}>
                    <View style={{ width: `${pct}%`, height: "100%", backgroundColor: barColor }} />
                  </View>
                </View>
              );
            })
          )}
          <LedgerLine label="Total monthly" value={formatMoney(spendSummary.totalMonthlyMinor, homeCurrency)} strong size={16} />
        </View>

        {/* ── All subscriptions ── */}
        <View style={styles.tableHeaderRow}>
          <Text style={styles.sectionLabel}>ALL SUBSCRIPTIONS</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Sort by amount, currently ${sortDirection === "desc" ? "descending" : "ascending"}`}
            onPress={() => setSortDirection((d) => d === "desc" ? "asc" : "desc")}
            style={[styles.sortBtn, { flexDirection: "row", alignItems: "center", gap: 4 }]}
          >
            <Text style={styles.sortBtnText}>Amount</Text>
            {sortDirection === "desc" ? <ArrowDown size={13} color={theme.primary} strokeWidth={2} /> : <ArrowUp size={13} color={theme.primary} strokeWidth={2} />}
          </Pressable>
        </View>
        <View style={styles.groupCard}>
          {sortedSubscriptions.length === 0 ? (
            <View style={styles.emptyRow}><Text style={styles.emptyRowText}>No subscriptions yet</Text></View>
          ) : (
            sortedSubscriptions.map((sub, index) => {
              const days = getDaysRemaining(sub.nextRenewalDate);
              const badge = getUrgencyBadge(days, theme);
              const isLast = index === sortedSubscriptions.length - 1;
              return (
                <Pressable
                  key={sub.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${sub.name}, ${formatMoney(monthlyAmount(sub), sub.price.currency)} per month`}
                  onPress={() => router.push(`/subscription/${sub.id}` as never)}
                >
                  <View style={styles.subRow}>
                    <ServiceAvatar name={sub.name} size={spacing.avatarMd} />
                    <View style={styles.subMiddle}>
                      <Text style={styles.subName} numberOfLines={1}>{sub.name}</Text>
                      <Text style={styles.subMeta}>
                        {formatShortDate(sub.nextRenewalDate, "TBD")} · {sub.billingCycle}
                      </Text>
                    </View>
                    <View style={styles.subRight}>
                      <Text style={styles.subAmount}>{formatMoney(monthlyAmount(sub), sub.price.currency)}</Text>
                      {badge ? (
                        <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                          <Text style={[styles.badgeText, { color: badge.text }]}>{badge.label}</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                  {!isLast ? <View style={styles.rowSep} /> : null}
                </Pressable>
              );
            })
          )}
        </View>

      </ScrollView>
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

function ToolComparison({ plans }: { plans: [Subscription, Subscription] }) {
  const { theme } = useZenoTheme();
  const [open, setOpen] = useState(false);
  const [tasks, setTasks] = useState<Record<string, string>>({});
  if (!open) return <Button variant="ghost" size="md" onPress={() => setOpen(true)}>Compare</Button>;
  const ready = plans.every(plan => tasks[plan.id]?.trim());
  return (
    <View style={{ gap: 10, marginTop: 10 }}>
      <Text style={{ color: theme.mutedText }}>What do you use each plan for? Your answers stay on this screen and clear when you close it.</Text>
      {plans.map(plan => (
        <View key={plan.id} style={{ gap: 6 }}>
          <Text style={{ color: theme.text, fontWeight: "600" }}>{plan.name} · {formatMoney(plan.price.amountMinor, plan.price.currency)}{billingSuffix(plan.billingCycle)}</Text>
          <Text style={{ color: theme.mutedText }}>Next renewal · {formatShortDate(plan.nextRenewalDate, "Unknown")}</Text>
          <Input label={`Use for ${plan.name}`} value={tasks[plan.id] ?? ""} onChangeText={value => setTasks(previous => ({ ...previous, [plan.id]: value }))} />
        </View>
      ))}
      {ready ? <>
        <Text style={{ color: theme.text }}>Could one plan cover both tasks? Check what you would lose before changing anything.</Text>
        {plans.map(plan => (
          <Button key={plan.id} variant="secondary" size="md" onPress={() => router.push(`/subscription/${plan.id}` as never)}>{`Review ${plan.name}`}</Button>
        ))}
      </> : null}
      <Button variant="ghost" size="md" onPress={() => { setTasks({}); setOpen(false); }}>Close comparison</Button>
    </View>
  );
}

function createStyles(theme: ThemeTokens) {
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.background },
    scrollContent: { paddingBottom: 100, backgroundColor: theme.background },

    pageHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: spacing.screenH,
      paddingTop: 16,
      paddingBottom: 4
    },
    pageTitle: { fontSize: 30, fontFamily: fonts.display.bold, color: theme.text, letterSpacing: -0.6 },
    savingsPill: { flexDirection: "row", alignItems: "center", gap: 6, paddingBottom: 2, borderBottomWidth: 2.5, borderBottomColor: theme.stampVerified },
    savingsPillText: { fontSize: 12, fontFamily: fonts.sans.semibold, color: theme.successText },

    // Budget entry
    budgetEntry: { marginHorizontal: 16, marginTop: 4, flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: theme.card, borderWidth: 1, borderColor: theme.rule, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14 },
    budgetEntryIcon: { width: 38, height: 38, borderRadius: 8, borderWidth: 1, borderColor: theme.ruleStrong, alignItems: "center", justifyContent: "center" },
    budgetEntryTitle: { fontSize: 16, fontFamily: fonts.display.bold, color: theme.text },
    budgetEntrySub: { fontSize: 12.5, fontFamily: fonts.sans.regular, color: theme.mutedText, marginTop: 1 },
    budgetPill: { flexDirection: "row", alignItems: "center", gap: 5, paddingBottom: 2, borderBottomWidth: 2.5 },
    budgetPillText: { fontSize: 12, fontFamily: fonts.sans.bold },

    sectionLabel: {
      ...typography.sectionHeader, color: theme.mutedText,
      paddingHorizontal: spacing.screenH, paddingBottom: 8, paddingTop: 20
    },

    // Chart
    chartCard: { marginHorizontal: 16, backgroundColor: theme.card, borderWidth: 1, borderColor: theme.rule, borderRadius: 12, padding: 20, marginBottom: 8 },
    chartTotal: { fontSize: 34, fontFamily: fonts.mono.bold, color: theme.text, letterSpacing: -1.0, fontVariant: ["tabular-nums"] },
    chartTotalSub: { fontSize: 13, color: theme.mutedText, marginTop: 2 },
    excludedNote: { fontSize: 12, color: theme.mutedText, marginTop: 8 },
    barRow: { flexDirection: "row", alignItems: "flex-end", gap: 6, height: 80, marginTop: 20 },
    barColumn: { flex: 1, alignItems: "center" },
    bar: { width: "100%", borderRadius: 4 },
    barValueLabel: { fontSize: 10, fontFamily: fonts.mono.semibold, color: theme.primary, marginBottom: 4 },
    barLabel: { marginTop: 6, fontSize: 10, fontWeight: "500" },

    // Insight cards
    insightCard: {
      marginHorizontal: 16, marginBottom: 8,
      backgroundColor: theme.card, borderWidth: 1, borderColor: theme.rule, borderRadius: 12, overflow: "hidden"
    },
    insightAccent: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3 },
    insightContent: { paddingVertical: 14, paddingLeft: 19, paddingRight: 16 },
    insightTopRow: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
    insightIconWrap: { width: 34, height: 34, borderRadius: 8, borderWidth: 1, borderColor: theme.ruleStrong, alignItems: "center", justifyContent: "center", flexShrink: 0 },
    insightIconText: { fontSize: 16, textAlign: "center", lineHeight: 34 },
    insightTextWrap: { flex: 1 },
    insightTitle: { fontSize: 15, fontWeight: "600", color: theme.text, letterSpacing: -0.2, marginBottom: 4 },
    insightMessage: { fontSize: 13, color: theme.mutedText, lineHeight: 18, letterSpacing: -0.1 },
    insightSavingPill: { marginTop: 10, alignSelf: "flex-start", paddingBottom: 2, borderBottomWidth: 2.5, borderBottomColor: theme.stampVerified },
    insightSavingText: { fontSize: 11, fontWeight: "600", color: theme.successText },
    insightAction: { fontSize: 13, fontWeight: "600", color: theme.primary, letterSpacing: -0.1, marginTop: 10 },
    dismissBtn: { padding: 4 },
    dismissText: { fontSize: 20, color: theme.quietText },

    // Empty state
    emptyState: { paddingVertical: 40, paddingHorizontal: 20, alignItems: "center" },
    emptyCheck: { fontSize: 40, marginBottom: 16, color: theme.successText },
    emptyTitle: { fontSize: 20, fontWeight: "600", color: theme.text, letterSpacing: -0.5, marginBottom: 8 },
    emptyBody: { fontSize: 15, color: theme.mutedText, textAlign: "center" },

    // Grouped card
    groupCard: { marginHorizontal: 16, backgroundColor: theme.card, borderRadius: spacing.groupRadius, overflow: "hidden" },
    rowSep: { height: 0.5, backgroundColor: theme.border },
    emptyRow: { padding: 16, alignItems: "center" },
    emptyRowText: { ...typography.callout, color: theme.mutedText },

    // Category rows

    // Sort / table header row
    tableHeaderRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingRight: spacing.screenH
    },
    sortBtn: {
      borderRadius: 20, borderWidth: 0.5, borderColor: withAlpha(theme.primary, 0.35),
      paddingHorizontal: 10, paddingVertical: 7, marginTop: 20
    },
    sortBtnText: { fontSize: 12, fontWeight: "600", color: theme.primary },

    // Subscription rows
    subRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 13, gap: 14, minHeight: spacing.rowH + 8 },
    avatar: { width: spacing.avatarMd, height: spacing.avatarMd, borderRadius: spacing.avatarRadius.md, alignItems: "center", justifyContent: "center" },
    avatarText: { fontSize: 13, fontWeight: "700" },
    subMiddle: { flex: 1 },
    subName: { ...typography.subheadline, color: theme.text },
    subMeta: { ...typography.caption1, color: theme.mutedText, marginTop: 1 },
    subRight: { alignItems: "flex-end" },
    subAmount: { fontSize: 15, fontFamily: fonts.mono.semibold, color: theme.text, fontVariant: ["tabular-nums"] },
    badge: { borderRadius: 20, paddingHorizontal: 8, paddingVertical: 3, marginTop: 3 },
    badgeText: { ...typography.caption1 }
  });
}

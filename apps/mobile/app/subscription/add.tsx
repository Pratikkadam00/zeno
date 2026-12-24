import { getPopularServices, services, type Service } from "@zeno/service-catalog";
import { CURRENCY_CODES, type BillingCycle, type CurrencyCode, type SubscriptionCategory } from "@zeno/shared";
import { recordFunnelEvent } from "../../src/api/client";
import { router, Stack } from "expo-router";
import { useMemo, useState } from "react";
import {
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Bell, BellOff, ChevronLeft, Minus, Plus, Search } from "lucide-react-native";
import { ServiceAutocomplete, servicePriceLabel } from "../../components/subscriptions/ServiceAutocomplete";
import { useAuthStore } from "../../src/auth/authStore";
import { useSubscriptionStore } from "../../src/data/subscription-store";
import { useZenoTheme } from "../../src/theme/theme-provider";
import type { ThemeTokens } from "../../src/theme/tokens";
import { type as typography } from "../../src/theme/typography";
import { fonts } from "../../src/theme/zeno";
import { spacing } from "../../src/theme/spacing";
import { getAvatarStyle, withAlpha } from "../../src/utils/subscription-ui";
import { formatDayLabel } from "../../src/utils/day-label";
import { askForRemindersAfterSave } from "../../src/notifications/reminder-ask";
import { currencySymbol, formatMoney } from "../../src/utils/format";
import {
  CATALOG_CURRENCY, amountTextToMinor, canPrefillCatalogPrice, catalogPrice, dayFromToday, dayMonthsFromToday, daysUntil,
  formatDayInput, minorToAmountText, parseRenewalDay, type CatalogPrice
} from "../../src/utils/manual-entry";

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Short price label for grid/list rows; "—" when the catalog has no price. */
function priceLabelOrDash(service: Service): string {
  return servicePriceLabel(service) ?? "—";
}

/**
 * Map a catalog ServiceCategory onto the app's SubscriptionCategory. Mirrors the
 * mapping discover.tsx uses (replicated locally — the catalog's own mapper is not
 * imported so the two screens can diverge independently if needed).
 */
function mapCategory(cat?: string): SubscriptionCategory {
  if (cat === "streaming" || cat === "gaming" || cat === "music") return "entertainment";
  if (cat === "ai_tools")     return "ai_tools";
  if (cat === "productivity") return "productivity";
  if (cat === "health")       return "health";
  if (cat === "finance")      return "finance";
  if (cat === "education")    return "education";
  if (cat === "cloud" || cat === "security") return "developer_tools";
  return "other";
}

function formatDate(date: Date | string): string {
  return formatDayLabel(date, { month: "short", day: "numeric", year: "numeric" });
}

/** The date shortcuts. None is chosen for the person: a renewal date is theirs to give (C01). */
const DATE_SHORTCUTS: readonly { label: string; day: () => string }[] = [
  { label: "Today", day: () => dayFromToday(0) },
  { label: "Tomorrow", day: () => dayFromToday(1) },
  { label: "1 week", day: () => dayFromToday(7) },
  { label: "1 month", day: () => dayMonthsFromToday(1) },
  { label: "1 year", day: () => dayMonthsFromToday(12) }
];

const BILLING_CYCLES = ["monthly", "annual", "weekly"] as const;

// D2 (locked): free tier tracks up to 10 subscriptions; crossing it prompts Pro.
const FREE_LIMIT = 10;

/** All app categories, in tap-cycle order, with human labels. */
const CATEGORIES: { value: SubscriptionCategory; label: string }[] = [
  { value: "entertainment",   label: "Entertainment" },
  { value: "ai_tools",        label: "AI tools" },
  { value: "productivity",    label: "Productivity" },
  { value: "developer_tools", label: "Developer tools" },
  { value: "health",          label: "Health" },
  { value: "finance",         label: "Finance" },
  { value: "education",       label: "Education" },
  { value: "family",          label: "Family" },
  { value: "other",           label: "Other" }
];

// ─── Screen ──────────────────────────────────────────────────────────────────

export default function AddSubscriptionScreen() {
  const { theme } = useZenoTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { addSubscription, suggestions, subscriptions, homeCurrency, setRemindersEnabled } = useSubscriptionStore();
  const plan = useAuthStore((state) => state.plan);
  const trackedCount = subscriptions.filter((subscription) => subscription.status !== "cancelled").length;

  // Step 1 (search) state.
  const [query, setQuery]           = useState("");
  const [selected, setSelected]     = useState<Service | null>(null);
  // `inForm` flips to the details step; set when a service is picked or a
  // custom name is confirmed. Lets the user reach the form without a catalog hit.
  const [inForm, setInForm]         = useState(false);

  // Step 2 (details) state.
  const [name, setName]             = useState("");
  const [serviceSlug, setSlug]      = useState<string | undefined>(undefined);
  const [category, setCategory]     = useState<SubscriptionCategory>("other");
  // F123: empty, not "9.99". A custom (or unpriced catalog) service used to be
  // saved at $9.99 unless the user noticed and changed a price they never typed.
  const [amount, setAmountText]     = useState("");
  // C01: the currency the amount is IN. It starts as the person's home
  // currency and never as a silent "USD": 499 typed in India used to be saved
  // as USD 499. `currencyChosen` records that they picked one themselves, so a
  // later catalogue pick does not undo their choice.
  const [currency, setCurrency]     = useState<CurrencyCode>(homeCurrency);
  const [currencyChosen, setCurrencyChosen] = useState(false);
  // Set when the currency changes under an amount that is already typed. The
  // number is never converted or relabelled on its own: the person confirms it
  // is the amount in the new currency, or types the real one.
  const [amountNeedsCheck, setAmountNeedsCheck] = useState(false);
  // The catalogue's own (US dollar) price for the picked service, offered as a
  // suggestion when the person is not entering dollars.
  const [suggestion, setSuggestion] = useState<CatalogPrice | null>(null);
  const [billingCycle, setBilling]  = useState<BillingCycle>("monthly");
  const [notes, setNotes]           = useState("");
  const [isTrial, setIsTrial]       = useState(false);
  const [notify7days, setNotify7]   = useState(true);
  const [notify3days, setNotify3]   = useState(true);
  const [notifyOnDay, setNotifyDay] = useState(true);

  // C01: the next renewal as YYYY-MM-DD, EMPTY until the person gives one. It
  // used to start at "30 days from now", a date nobody chose that was then
  // saved, scheduled and counted; choosing Annual did not move it. Stored as a
  // day label (midnight UTC of that day), like imports and the edit screen (F182).
  const [renewalDay, setRenewalDay] = useState("");
  const renewal = parseRenewalDay(renewalDay);

  // C01 review 01-03: which service this draft is for ("service:<slug>" or
  // "custom:<name>"), null before the first pick. A different service after
  // "Change" starts a fresh draft; the same one keeps what was entered.
  const [draftKey, setDraftKey] = useState<string | null>(null);
  // The last catalogue service the draft was bound to, kept after the name is
  // edited away from it, so picking a DIFFERENT one inline starts fresh.
  const [boundSlug, setBoundSlug] = useState<string | null>(null);
  // Whether the amount on the form came from the catalogue (filled in or the
  // "use the catalogue price" button) rather than typed by the person.
  const [amountFromCatalogue, setAmountFromCatalogue] = useState(false);

  const matches = useMemo(() => suggestions(query), [query, suggestions]);
  const popularServices = useMemo(() => getPopularServices().slice(0, 8), []);

  // F122: the amount must be one a keyboard user meant ("9.99", not "1,99" or
  // "9.99.9", which parseFloat read as 1 and 9.99), and more than zero. Read
  // from the text exactly (amountTextToMinor), never through a float.
  const amountMinor = amountTextToMinor(amount);
  const nameValid = name.trim().length > 0;
  // Everything a save needs, or null: one value, so the save has nothing left to re-check.
  const ready = nameValid && amountMinor !== null && !amountNeedsCheck && renewal.ok
    ? { amountMinor, nextRenewalDate: renewal.iso }
    : null;
  const formValid = ready !== null;
  // What still stands between the form and a save, said in words: a greyed
  // button alone does not tell anyone what it is waiting for.
  const missing = [
    nameValid ? null : "a name",
    amountMinor === null ? `the amount in ${currency}` : amountNeedsCheck ? `your check of the amount in ${currency}` : null,
    renewal.ok ? null : renewal.problem === "missing" ? "the next renewal date" : "a valid next renewal date"
  ].filter((item): item is string => item !== null);

  /** Typing an amount is the person stating it in the current currency. */
  function setAmount(text: string) {
    setAmountText(text);
    setAmountFromCatalogue(false);
    setAmountNeedsCheck(false);
  }

  /**
   * A new service means a new draft: nothing entered for the previous one
   * (amount, cycle, trial, date, note, reminder choices) carries over. The
   * currency the person chose themselves stays: it is about them, not the plan.
   */
  function startFreshDraft() {
    setAmountText("");
    setAmountFromCatalogue(false);
    setAmountNeedsCheck(false);
    setSuggestion(null);
    setBilling("monthly");
    setIsTrial(false);
    setRenewalDay("");
    setNotes("");
    setNotify7(true);
    setNotify3(true);
    setNotifyDay(true);
  }

  /** Pick the currency the amount is in. Never converts, never relabels silently. */
  function chooseCurrency(next: CurrencyCode) {
    if (next === currency) return;
    setCurrency(next);
    setCurrencyChosen(true);
    // An amount already on the form was typed (or suggested) in the old
    // currency: ask, rather than assume 499 dollars is 499 rupees.
    setAmountNeedsCheck(amount.trim() !== "");
  }

  /** Take the catalogue's dollar price, as dollars. An explicit act, never a default. */
  function takeCatalogPrice(price: CatalogPrice) {
    setCurrency(CATALOG_CURRENCY);
    setCurrencyChosen(true);
    setAmountText(minorToAmountText(price.amountMinor));
    setAmountFromCatalogue(true);
    setAmountNeedsCheck(false);
    setBilling(price.cycle);
  }

  /** Autofill the details form from a picked catalog service. */
  function applyService(service: Service) {
    setSelected(service);
    setSlug(service.slug);
    setBoundSlug(service.slug);
    setDraftKey(`service:${service.slug}`);
    setName(service.name);
    setCategory(mapCategory(service.category));
    const price = catalogPrice(service);
    setSuggestion(price);
    // The person's own currency choice stands; otherwise entry is in the home currency.
    const entryCurrency = currencyChosen ? currency : homeCurrency;
    setCurrency(entryCurrency);
    setAmountNeedsCheck(false);
    if (price && canPrefillCatalogPrice(entryCurrency)) {
      // Entering dollars: the catalogue's dollar price is a fair starting point.
      setAmountText(minorToAmountText(price.amountMinor));
      setAmountFromCatalogue(true);
      setBilling(price.cycle);
    } else {
      // F123, C01: no catalogue price, or one in a currency the person is not
      // entering. 15.49 dollars is not 15.49 rupees: the amount is theirs to give.
      setAmountText("");
      setAmountFromCatalogue(false);
      if (price) setBilling(price.cycle);
    }
  }

  /** Step 1: tap a catalog result/popular card → autofill and enter the form. */
  function handleSelectService(service: Service) {
    Keyboard.dismiss();
    if (draftKey === `service:${service.slug}`) {
      // Back to the same service: rebind it and keep everything entered.
      setSelected(service);
      setSlug(service.slug);
      setName(service.name);
      setCategory(mapCategory(service.category));
      setSuggestion(catalogPrice(service));
    } else {
      if (draftKey !== null) startFreshDraft();
      applyService(service);
    }
    setInForm(true);
  }

  /** Step 1: tap "Add custom service" → enter the form with the typed name. */
  function handleAddCustom() {
    Keyboard.dismiss();
    const key = `custom:${query.trim().toLowerCase()}`;
    if (draftKey !== null && draftKey !== key) {
      startFreshDraft();
      setBoundSlug(null);
    }
    setDraftKey(key);
    setSelected(null);
    setSlug(undefined);
    setSuggestion(null);
    setName(query.trim());
    setCategory("other");
    if (!currencyChosen) setCurrency(homeCurrency);
    setInForm(true);
  }

  /** Form: user edits the name field, which detaches any locked catalog match. */
  function handleNameChange(text: string) {
    setName(text);
    setDraftKey(`custom:${text.trim().toLowerCase()}`);
    if (selected) {
      setSelected(null);
      setSlug(undefined);
      // C01 review 03: the catalogue's offer belonged to that service. Drop it,
      // and an amount it filled in; an amount the person typed stays (this may
      // be a spelling correction).
      setSuggestion(null);
      if (amountFromCatalogue) {
        setAmountText("");
        setAmountFromCatalogue(false);
        setAmountNeedsCheck(false);
      }
    }
  }

  /** Form: pick a catalog match from the inline type-ahead. */
  function handleInlineSelect(service: Service) {
    Keyboard.dismiss();
    // A different catalogue service than the one this draft was for is a new
    // plan; refining a custom name into its catalogue match is not.
    if (boundSlug !== null && boundSlug !== service.slug) startFreshDraft();
    applyService(service);
  }

  /** Form: keep the free-text name (dismiss the type-ahead, stay custom). */
  function handleKeepCustom() {
    Keyboard.dismiss();
    setSelected(null);
    setSlug(undefined);
  }

  function handleSave() {
    if (!ready) return;
    // Free-tier ceiling: at the limit, send the user to Pro instead of adding.
    if (plan === "free" && trackedCount >= FREE_LIMIT) {
      recordFunnelEvent("free_cap_hit");
      router.push("/paywall");
      return;
    }
    addSubscription({
      name: name.trim() || "New subscription",
      serviceSlug,
      category,
      amountMinor: ready.amountMinor,
      currency,
      // A free trial is stored as a "trial" cycle whose renewal date is the
      // conversion date — so the Trial Guardian and notifications can track it.
      billingCycle: isTrial ? "trial" : billingCycle,
      nextRenewalDate: ready.nextRenewalDate,
      source: "manual",
      // F121, F120: the note and the reminder switches were shown, then dropped.
      notes: notes.trim() || undefined,
      notificationSettings: { sevenDay: notify7days, threeDay: notify3days, dayOf: notifyOnDay }
    });
    router.back();
    // C05: the reminder question, in context and once, after the first save.
    void askForRemindersAfterSave(name.trim() || "this subscription", setRemindersEnabled);
  }

  // ── Step 1: Search ──────────────────────────────────────────────────────────
  const renderSearch = () => (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.searchScrollContent}
    >
      {/* Search input */}
      <View style={styles.searchInputWrap}>
        <Search size={18} color={theme.quietText} strokeWidth={2} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={`Search ${services.length} services...`}
          placeholderTextColor={theme.quietText}
          style={styles.searchInput}
          autoFocus
          selectionColor={theme.primary}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="done"
          onSubmitEditing={() => { if (query.trim().length > 0) handleAddCustom(); }}
          accessibilityLabel="Search services"
        />
      </View>

      {query.length > 0 ? (
        // Search results
        <View style={styles.resultsList}>
          {matches.map((service, index) => {
            const avatar = getAvatarStyle(service.category, theme);
            const isLast = index === matches.length - 1;
            return (
              <Pressable
                key={service.id}
                accessibilityRole="button"
                accessibilityLabel={`${service.name}, ${priceLabelOrDash(service)}`}
                onPress={() => handleSelectService(service)}
              >
                <View style={styles.resultRow}>
                  <View style={[styles.avatar, { backgroundColor: avatar.bg }]}>
                    <Text style={[styles.avatarText, { color: avatar.text }]}>
                      {service.name.charAt(0).toUpperCase()}
                    </Text>
                  </View>
                  <View style={styles.resultMiddle}>
                    <Text style={styles.resultName} numberOfLines={1}>{service.name}</Text>
                    <Text style={styles.resultCategory}>{service.category.replace("_", " ")}</Text>
                  </View>
                  <Text style={styles.resultPrice}>{priceLabelOrDash(service)}</Text>
                </View>
                {!isLast ? <View style={styles.rowSeparatorFromLeft} /> : null}
              </Pressable>
            );
          })}
          {/* Add custom row */}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Add ${query.trim()} as a custom service`}
            onPress={handleAddCustom}
          >
            <View style={styles.resultRow}>
              <View style={[styles.avatar, { backgroundColor: theme.surfaceAlt }]}>
                <Text style={styles.addCustomPlus}>+</Text>
              </View>
              <View style={styles.resultMiddle}>
                <Text style={styles.resultName}>Add custom service</Text>
                <Text style={styles.resultCategory}>Not in our list</Text>
              </View>
            </View>
          </Pressable>
        </View>
      ) : (
        // Popular grid
        <>
          <Text style={styles.popularLabel}>POPULAR RIGHT NOW</Text>
          <FlatList
            data={popularServices}
            keyExtractor={(s) => s.id}
            numColumns={2}
            scrollEnabled={false}
            contentContainerStyle={styles.popularGrid}
            columnWrapperStyle={styles.popularRow}
            renderItem={({ item }) => {
              const avatar = getAvatarStyle(item.category, theme);
              return (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.name}, ${priceLabelOrDash(item)}`}
                  style={styles.popularCard}
                  onPress={() => handleSelectService(item)}
                >
                  <View style={[styles.avatar, { backgroundColor: avatar.bg }]}>
                    <Text style={[styles.avatarText, { color: avatar.text }]}>
                      {item.name.slice(0, 2).toUpperCase()}
                    </Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.popularCardName} numberOfLines={2}>{item.name}</Text>
                    <Text style={styles.popularCardPrice}>{priceLabelOrDash(item)}</Text>
                  </View>
                </Pressable>
              );
            }}
          />
        </>
      )}
    </ScrollView>
  );

  // ── Step 2: Details form ────────────────────────────────────────────────────
  const renderForm = () => (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.formScrollContent}
    >
      {/* Selected service header */}
      <View style={styles.selectedHeader}>
        <View style={[styles.avatarLg, { backgroundColor: getAvatarStyle(selected?.category ?? category, theme).bg }]}>
          <Text style={[styles.avatarLgText, { color: getAvatarStyle(selected?.category ?? category, theme).text }]}>
            {(name.trim() || "?").slice(0, 2).toUpperCase()}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.selectedName} numberOfLines={1}>{name.trim() || "New subscription"}</Text>
          <Text style={styles.selectedCategory}>
            {selected ? selected.category.replace("_", " ") : "Custom service"}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Change selected service"
          hitSlop={8}
          onPress={() => { setSelected(null); setSlug(undefined); setInForm(false); }}
        >
          <Text style={styles.changeLink}>Change</Text>
        </Pressable>
      </View>

      {/* Name + inline type-ahead */}
      <View style={styles.formCard}>
        <View style={styles.formRow}>
          <Text style={styles.formLabel}>Name</Text>
          <TextInput
            value={name}
            onChangeText={handleNameChange}
            placeholder="Service name"
            placeholderTextColor={theme.quietText}
            style={styles.nameInput}
            selectionColor={theme.primary}
            autoCapitalize="words"
            autoCorrect={false}
            textAlign="right"
            accessibilityLabel="Service name"
          />
        </View>
      </View>
      <View style={styles.autocompleteWrap}>
        <ServiceAutocomplete
          query={name}
          selectedSlug={serviceSlug}
          onSelect={handleInlineSelect}
          onUseCustom={handleKeepCustom}
          theme={theme}
        />
      </View>

      {/* Amount & Billing */}
      <View style={styles.formCard}>
        {/* Amount row */}
        <View style={styles.formRow}>
          <Text style={styles.formLabel}>Amount</Text>
          <View style={styles.amountRight}>
            <Text style={styles.amountCurrency}>{currencySymbol(currency)}</Text>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              keyboardType="decimal-pad"
              style={styles.amountInput}
              placeholder="0.00"
              placeholderTextColor={theme.quietText}
              selectionColor={theme.primary}
              textAlign="right"
              accessibilityLabel={`Amount in ${currency}`}
            />
          </View>
        </View>
        {/* C01: which currency the amount is in. Home currency first, by default. */}
        <View style={styles.currencyRow}>
          <Text style={styles.formLabel}>Currency</Text>
          <View style={styles.currencyChips} accessibilityRole="radiogroup">
            {CURRENCY_CODES.map((code) => (
              <Pressable
                key={code}
                accessibilityRole="radio"
                accessibilityState={{ checked: currency === code }}
                accessibilityLabel={`Currency ${code}`}
                hitSlop={4}
                onPress={() => chooseCurrency(code)}
                style={[styles.categoryChip, currency === code && styles.categoryChipActive]}
              >
                <Text style={[styles.categoryChipText, currency === code && styles.categoryChipTextActive]}>{code}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        {amountNeedsCheck ? (
          <View style={styles.notice} accessibilityLiveRegion="polite">
            <Text style={styles.noticeText}>
              You changed the currency to {currency}. Zeno does not convert amounts. Is {amount.trim()} what you pay in {currency}?
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Yes, the amount is in ${currency}`}
              onPress={() => setAmountNeedsCheck(false)}
              style={styles.noticeAction}
            >
              <Text style={styles.noticeActionText}>
                Yes, {amountMinor !== null ? formatMoney(amountMinor, currency) : `${amount.trim()} ${currency}`}
              </Text>
            </Pressable>
            <Text style={styles.noticeHint}>Or type the amount you pay in {currency}.</Text>
          </View>
        ) : suggestion && currency !== CATALOG_CURRENCY ? (
          <View style={styles.notice}>
            <Text style={styles.noticeText}>
              The catalogue lists {formatMoney(suggestion.amountMinor, CATALOG_CURRENCY)} {suggestion.cycle === "annual" ? "a year" : "a month"}, in US dollars.
              Enter what you pay in {currency}.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Use the catalogue price in USD"
              onPress={() => takeCatalogPrice(suggestion)}
              style={styles.noticeAction}
            >
              <Text style={styles.noticeActionText}>I pay in dollars: use {formatMoney(suggestion.amountMinor, CATALOG_CURRENCY)}</Text>
            </Pressable>
          </View>
        ) : suggestion && amount.trim() !== "" ? (
          <View style={styles.notice}>
            <Text style={styles.noticeHint}>Suggested from the catalogue, in US dollars. Check it against your receipt.</Text>
          </View>
        ) : null}
        <View style={styles.fullSeparator} />

        {/* Billing cycle */}
        <View style={styles.formRow}>
          <Text style={styles.formLabel}>Billing</Text>
          <View style={styles.segmented}>
            {BILLING_CYCLES.map((cycle) => (
              <Pressable
                key={cycle}
                accessibilityRole="button"
                accessibilityState={{ selected: billingCycle === cycle }}
                accessibilityLabel={`Bill ${cycle}`}
                onPress={() => setBilling(cycle)}
                style={[styles.segment, billingCycle === cycle && styles.segmentActive]}
              >
                <Text style={[styles.segmentText, billingCycle === cycle ? styles.segmentTextActive : styles.segmentTextInactive]}>
                  {cycle.charAt(0).toUpperCase() + cycle.slice(1)}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={styles.fullSeparator} />

        {/* Renewal date: the person's to give (C01). Nothing is pre-chosen. */}
        <View style={styles.renewBlock}>
          <Text style={styles.formLabel}>Next renews</Text>
          <View style={styles.renewStepperRow}>
            <View style={{ flex: 1 }}>
              <TextInput
                value={renewalDay}
                onChangeText={(text) => setRenewalDay(formatDayInput(text))}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={theme.quietText}
                style={styles.renewDateInput}
                selectionColor={theme.primary}
                keyboardType="number-pad"
                autoCorrect={false}
                maxLength={10}
                accessibilityLabel="Next renewal date"
                accessibilityHint="Type the year, month and day as eight digits, like 2027 04 14"
              />
              <Text style={styles.renewSubText} accessibilityLiveRegion="polite">
                {renewal.ok
                  ? `${formatDate(renewal.iso)} · ${daysUntil(renewalDay.trim()) === 0 ? "today" : `in ${daysUntil(renewalDay.trim())} day${daysUntil(renewalDay.trim()) === 1 ? "" : "s"}`}`
                  : renewal.problem === "missing"
                    ? "Check your receipt for the next charge date. Zeno does not guess it."
                    : renewal.problem === "in_the_past"
                      ? "That date has passed. Enter the next renewal."
                      : "Use a real date, like 2027-04-14."}
              </Text>
            </View>
            {renewal.ok ? (
              <>
                <Pressable accessibilityRole="button" accessibilityLabel="Renew earlier" hitSlop={6} onPress={() => setRenewalDay(dayFromToday(Math.max(0, daysUntil(renewalDay.trim()) - 1)))} style={styles.stepperBtn}>
                  <Minus size={16} color={theme.text} strokeWidth={2} />
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Renew later" hitSlop={6} onPress={() => setRenewalDay(dayFromToday(daysUntil(renewalDay.trim()) + 1))} style={styles.stepperBtn}>
                  <Plus size={16} color={theme.text} strokeWidth={2} />
                </Pressable>
              </>
            ) : null}
          </View>
          <View style={styles.presetRow}>
            {DATE_SHORTCUTS.map(({ label, day }) => {
              const chosen = renewalDay.trim() === day();
              return (
                <Pressable key={label} accessibilityRole="button" accessibilityLabel={`Renews ${label === "Today" || label === "Tomorrow" ? label.toLowerCase() : `in ${label}`}`} accessibilityState={{ selected: chosen }} onPress={() => setRenewalDay(day())} style={[styles.presetChip, chosen && styles.presetChipActive]}>
                  <Text numberOfLines={1} style={[styles.presetChipText, chosen && styles.presetChipTextActive]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* Category & Notes */}
      <View style={styles.formCard}>
        <View style={styles.formRow}>
          <Text style={styles.formLabel}>Category</Text>
          <View style={styles.categoryChips}>
            {CATEGORIES.map((entry) => (
              <Pressable
                key={entry.value}
                accessibilityRole="button"
                accessibilityState={{ selected: category === entry.value }}
                accessibilityLabel={`Category ${entry.label}`}
                hitSlop={4}
                onPress={() => setCategory(entry.value)}
                style={[styles.categoryChip, category === entry.value && styles.categoryChipActive]}
              >
                <Text style={[styles.categoryChipText, category === entry.value && styles.categoryChipTextActive]}>
                  {entry.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={styles.fullSeparator} />
        <TextInput
          value={notes}
          onChangeText={setNotes}
          multiline
          placeholder="Add a note (optional)"
          placeholderTextColor={theme.quietText}
          style={styles.notesInput}
          selectionColor={theme.primary}
          accessibilityLabel="Notes"
        />
      </View>

      {/* Free trial */}
      <View style={styles.formCard}>
        <View style={styles.formRow}>
          <View>
            <Text style={styles.formLabel}>Free trial</Text>
            <Text style={styles.formSub}>Track trial end date</Text>
          </View>
          <Switch
            accessibilityRole="switch"
            accessibilityLabel="Free trial"
            value={isTrial}
            onValueChange={setIsTrial}
            trackColor={{ false: theme.surfaceAlt, true: theme.success }}
            thumbColor={theme.onPrimary}
          />
        </View>
        {isTrial ? (
          <>
            <View style={styles.fullSeparator} />
            <View style={styles.formRow}>
              <Text style={styles.formLabel}>Trial ends</Text>
              <Text style={styles.renewalDate}>{renewal.ok ? formatDate(renewal.iso) : "Choose the date above"}</Text>
            </View>
          </>
        ) : null}
      </View>

      {/* Notifications */}
      <View style={[styles.formCard, styles.formCardLast]}>
        <View style={styles.notifHeader}>
          <Text style={styles.notifSectionLabel}>NOTIFICATIONS</Text>
        </View>
        {[
          { label: "7-day reminder", sub: "Reminder before renewal week", value: notify7days, setter: setNotify7 },
          { label: "3-day reminder", sub: "Final warning before charge",  value: notify3days, setter: setNotify3 },
          { label: "Charge day alert", sub: "Reminder on the expected renewal date",  value: notifyOnDay, setter: setNotifyDay }
        ].map((row, i, arr) => (
          <View key={row.label}>
            <View style={styles.notifRow}>
              <View style={styles.notifIconWrap} accessible={false} importantForAccessibility="no-hide-descendants">
                {row.value ? <Bell size={18} color={theme.warning} strokeWidth={2} /> : <BellOff size={18} color={theme.mutedText} strokeWidth={2} />}
              </View>
              <View style={styles.notifTextWrap}>
                <Text style={styles.formLabel}>{row.label}</Text>
                <Text style={styles.formSub}>{row.sub}</Text>
              </View>
              <Switch
                accessibilityRole="switch"
                accessibilityLabel={row.label}
                value={row.value}
                onValueChange={row.setter}
                trackColor={{ false: theme.surfaceAlt, true: theme.success }}
                thumbColor={theme.onPrimary}
              />
            </View>
            {i < arr.length - 1 ? <View style={styles.fullSeparator} /> : null}
          </View>
        ))}
      </View>
    </ScrollView>
  );

  // ── Root ────────────────────────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"] as const}>
      {/* "bottom" too: with the three-button navigation bar the save button
          sat half under it (found at 320dp with the 3-button bar, 2026-12-24). */}
      {/* Screen renders its own nav row, so hide the native stack header. */}
      <Stack.Screen options={{ headerShown: false }} />
      {/* Nav bar */}
      <View style={styles.navBar}>
        <Pressable accessibilityRole="button" accessibilityLabel="Go back" style={styles.backBtn} onPress={() => router.back()}>
          <ChevronLeft size={22} color={theme.primary} strokeWidth={2} />
          <Text style={styles.backText}>Back</Text>
        </Pressable>
        {/* The centred title spans the bar, over the Back button: it must let
            taps through, or Back can never be pressed (found on the device).
            pointerEvents is a View prop; Android ignores it on a Text. */}
        <View style={styles.navTitleWrap} pointerEvents="none" testID="add-nav-title">
          <Text style={styles.navTitle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>Add subscription</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Save subscription"
          accessibilityState={{ disabled: !formValid }}
          hitSlop={8}
          onPress={handleSave}
        >
          <Text style={[styles.saveBtn, { color: formValid ? theme.primary : theme.quietText }]}>Save</Text>
        </Pressable>
      </View>

      {/* Body */}
      <View style={styles.body}>
        {inForm ? renderForm() : renderSearch()}
      </View>

      {/* Fixed bottom save button (only on the details step) */}
      {inForm ? (
        <View style={styles.bottomBar}>
          {missing.length > 0 ? (
            <Text style={styles.missingText} accessibilityLiveRegion="polite">Still needed: {missing.join(", ")}.</Text>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add subscription"
            accessibilityState={{ disabled: !formValid }}
            onPress={handleSave}
            style={[styles.saveButton, { backgroundColor: formValid ? theme.buttonPrimaryBg : withAlpha(theme.buttonPrimaryBg, 0.4) }]}
          >
            <Text style={styles.saveButtonText}>Write it in</Text>
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

function createStyles(theme: ThemeTokens) {
  return StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: theme.background },

    // Nav bar
    navBar: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: spacing.screenH,
      paddingTop: 16,
      paddingBottom: 12,
      borderBottomWidth: 0.5,
      borderBottomColor: theme.border,
      backgroundColor: theme.background
    },
    backBtn: { flexDirection: "row", alignItems: "center", gap: 4, minWidth: 60 },
    backChevron: { color: theme.primary, fontSize: 22, lineHeight: 22 },
    backText: { color: theme.primary, fontSize: 17 },
    // Between Back and Save, never over them: laid across the whole bar it
    // printed on top of "Back" on a narrow phone with large text.
    navTitleWrap: { flex: 1, alignItems: "center", paddingHorizontal: 6 },
    navTitle: {
      ...typography.headline,
      color: theme.text,
      textAlign: "center"
    },
    saveBtn: { fontSize: 17, fontWeight: "600", textAlign: "right", minWidth: 60 },

    body: { flex: 1 },

    // ── Search step ──
    searchScrollContent: { paddingBottom: 120 },
    searchInputWrap: {
      margin: 16,
      marginBottom: 8,
      backgroundColor: theme.card,
      borderRadius: 12,
      paddingHorizontal: 16,
      paddingVertical: 13,
      flexDirection: "row",
      alignItems: "center",
      gap: 10
    },
    searchIcon: { fontSize: 15, color: theme.quietText },
    searchInput: { flex: 1, ...typography.body, color: theme.text, paddingVertical: 0 },

    // Caps-mono ledger column head.
    popularLabel: {
      fontFamily: fonts.mono.bold,
      fontSize: 10.5,
      letterSpacing: 1.7,
      textTransform: "uppercase" as const,
      color: theme.quietText,
      paddingHorizontal: spacing.screenH,
      paddingBottom: 8,
      paddingTop: 4
    },
    popularGrid: { paddingHorizontal: 16, paddingBottom: 12, rowGap: 8 },
    popularRow: { gap: 8 },
    popularCard: {
      flex: 1,
      backgroundColor: theme.card,
      borderRadius: 14,
      padding: 14,
      flexDirection: "row",
      alignItems: "center",
      gap: 10
    },
    popularCardName: { ...typography.subheadline, color: theme.text },
    popularCardPrice: { ...typography.caption1, color: theme.mutedText, marginTop: 2 },

    resultsList: {
      marginHorizontal: 16,
      backgroundColor: theme.card,
      borderRadius: 16,
      overflow: "hidden"
    },
    resultRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 13,
      gap: 14,
      minHeight: spacing.rowH + 8
    },
    resultMiddle: { flex: 1 },
    resultName: { ...typography.subheadline, color: theme.text },
    resultCategory: { ...typography.caption1, color: theme.mutedText, marginTop: 1 },
    resultPrice: { ...typography.subheadline, color: theme.mutedText },
    rowSeparatorFromLeft: {
      position: "absolute",
      left: 62, right: 0, bottom: 0,
      height: 0.5,
      backgroundColor: theme.border
    },
    addCustomPlus: { fontSize: 20, color: theme.primary, fontWeight: "700" },

    avatar: {
      width: spacing.avatarMd,
      height: spacing.avatarMd,
      borderRadius: spacing.avatarRadius.md,
      alignItems: "center",
      justifyContent: "center"
    },
    avatarText: { fontSize: 13, fontWeight: "700" },

    // ── Form step ──
    formScrollContent: { paddingBottom: 24 },

    selectedHeader: {
      margin: spacing.screenH,
      backgroundColor: theme.card,
      borderRadius: 16,
      padding: 16,
      flexDirection: "row",
      alignItems: "center",
      gap: 14
    },
    avatarLg: { width: 44, height: 44, borderRadius: 12, alignItems: "center", justifyContent: "center" },
    avatarLgText: { fontSize: 14, fontWeight: "700" },
    selectedName: { ...typography.headline, color: theme.text },
    selectedCategory: { ...typography.caption1, color: theme.mutedText, marginTop: 2, textTransform: "capitalize" },
    changeLink: { ...typography.footnote, color: theme.primary },

    formCard: { marginHorizontal: spacing.screenH, marginBottom: 8, borderBottomWidth: 1, borderColor: theme.rule },
    formCardLast: { marginBottom: 32 },

    formRow: {
      paddingHorizontal: 16,
      paddingVertical: 14,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      minHeight: spacing.rowH + 4,
      // Wraps: with large text on a narrow phone the billing options no
      // longer fit beside their label, and "Weekly" was squeezed to nothing.
      flexWrap: "wrap",
      columnGap: 12,
      rowGap: 8
    },
    formLabel: { fontFamily: fonts.mono.bold, fontSize: 10.5, letterSpacing: 1.8, textTransform: "uppercase", color: theme.quietText },
    formSub: { ...typography.caption1, color: theme.mutedText, marginTop: 2 },

    nameInput: { ...typography.subheadline, color: theme.text, flex: 1, paddingVertical: 0 },

    autocompleteWrap: {
      marginHorizontal: spacing.screenH,
      marginTop: -2,
      marginBottom: 8
    },

    amountRight: { flexDirection: "row", alignItems: "center", gap: 4 },
    amountCurrency: { ...typography.subheadline, color: theme.mutedText },
    amountInput: { ...typography.subheadline, color: theme.text, width: 80, textAlign: "right" },

    renewalDate: { ...typography.subheadline, color: theme.primary },

    // Editable renewal date (CHANGE 5)
    renewBlock: { paddingHorizontal: 16, paddingVertical: 14 },
    renewStepperRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10, borderWidth: 1, borderColor: theme.ruleStrong, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10 },
    renewDateText: { ...typography.subheadline, fontFamily: fonts.sans.semibold, color: theme.text },
    renewDateInput: { ...typography.subheadline, fontFamily: fonts.mono.bold, color: theme.text, paddingVertical: 0, minHeight: 28 },
    currencyRow: { paddingHorizontal: 16, paddingBottom: 12, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
    currencyChips: { flex: 1, flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", columnGap: 14, rowGap: 2 },
    notice: { marginHorizontal: 16, marginBottom: 12, padding: 12, borderWidth: 1, borderColor: theme.ruleStrong, borderRadius: 8, gap: 8 },
    noticeText: { ...typography.footnote, color: theme.text },
    noticeHint: { ...typography.caption1, color: theme.mutedText },
    noticeAction: { alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: theme.primary },
    noticeActionText: { ...typography.footnote, fontFamily: fonts.sans.semibold, color: theme.primary },
    missingText: { ...typography.caption1, color: theme.mutedText, marginBottom: 8, textAlign: "center" },
    renewSubText: { fontSize: 12, fontFamily: fonts.sans.regular, color: theme.mutedText, marginTop: 1 },
    stepperBtn: { width: 36, height: 36, borderRadius: 8, borderWidth: 1, borderColor: theme.ruleStrong, backgroundColor: theme.card, alignItems: "center", justifyContent: "center" },
    // Wraps to a second row when five do not fit: squeezed into one row the
    // labels broke mid-word ("TODA / Y") and were cut off at the bottom.
    presetRow: { flexDirection: "row", flexWrap: "wrap", columnGap: 6, rowGap: 4, marginTop: 10 },
    presetChip: { flexGrow: 1, minHeight: 30, paddingHorizontal: 6, alignItems: "center", justifyContent: "center", borderBottomWidth: 2, borderBottomColor: theme.rule },
    presetChipActive: { borderBottomColor: theme.primary },
    presetChipText: { fontFamily: fonts.mono.bold, fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase", color: theme.quietText },
    presetChipTextActive: { color: theme.text },

    segmented: {
      flexDirection: "row",
      flexWrap: "wrap",
      flexShrink: 1,
      backgroundColor: theme.surfaceAlt,
      borderRadius: 8,
      padding: 2,
      gap: 2
    },
    segment: { borderRadius: 6, paddingHorizontal: 12, paddingVertical: 6 },
    segmentActive: { backgroundColor: theme.background },
    segmentText: { ...typography.subheadline, fontWeight: "600" },
    segmentTextActive: { color: theme.text },
    segmentTextInactive: { color: theme.mutedText },

    categoryChips: {
      flex: 1,
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "flex-end",
      columnGap: 14,
      rowGap: 2
    },
    // Text ticks, not pills: a caps-mono label that gets an underline tick when
    // chosen. The DS slop audit rejects the chip grid here.
    categoryChip: {
      paddingHorizontal: 2,
      paddingTop: 8,
      paddingBottom: 6,
      minHeight: 30,
      borderBottomWidth: 2,
      borderBottomColor: "transparent"
    },
    categoryChipActive: { borderBottomColor: theme.primary },
    categoryChipText: {
      fontFamily: fonts.mono.bold,
      fontSize: 10,
      letterSpacing: 1.1,
      textTransform: "uppercase" as const,
      color: theme.quietText
    },
    categoryChipTextActive: { color: theme.text },

    notesInput: {
      ...typography.subheadline,
      color: theme.text,
      paddingHorizontal: 16,
      paddingTop: 2,
      paddingBottom: 14,
      minHeight: 44
    },

    fullSeparator: { height: 0.5, backgroundColor: theme.border },

    notifHeader: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
    notifSectionLabel: { ...typography.sectionHeader, color: theme.mutedText },
    notifRow: {
      paddingHorizontal: 16,
      paddingVertical: 13,
      flexDirection: "row",
      alignItems: "center",
      gap: 14
    },
    notifIconWrap: {
      width: 34, height: 34, borderRadius: 10,
      backgroundColor: theme.warningSurface,
      alignItems: "center", justifyContent: "center"
    },
    notifIcon: { fontSize: 18 },
    notifTextWrap: { flex: 1 },

    // Bottom save bar
    // A normal flex sibling BELOW the scrolling body, not an absolute overlay.
    // As an overlay it failed to cover content scrolling beneath it on Android
    // (verified on device across two builds, with zIndex + elevation applied);
    // as a sibling nothing ever passes under it, so there is nothing to cover.
    bottomBar: {
      backgroundColor: theme.background,
      paddingHorizontal: 16,
      // The safe area now adds the system bar's own height below this.
      paddingBottom: 12,
      paddingTop: 12,
      borderTopWidth: 0.5,
      borderTopColor: theme.border
    },
    saveButton: {
      borderRadius: 14,
      paddingVertical: 17,
      alignItems: "center",
      justifyContent: "center"
    },
    saveButtonText: { fontSize: 17, fontWeight: "600", color: theme.buttonPrimaryText }
  });
}

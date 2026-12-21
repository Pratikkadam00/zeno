import { searchServices } from "@zeno/service-catalog";
import { buildYearInReview, createAnalyticsSnapshot, createBusinessSummary, createFamilyVaultSummary, createSpendSummary, createSpendTwin, createWidgetSnapshot, demoBusinessWorkspace, demoFamilyMembers, detectPriceHikes, getEndingTrials, partnerIntegrationManifests, type AnalyticsSnapshot, type BillingCycle, type BusinessSubscriptionSummary, type CurrencyCode, type EndingTrial, type ExchangeRates, type FamilyVaultSummary, type FxContext, type PartnerIntegrationManifest, type PriceHike, type PriceHistoryEntry, type SpendSummary, type SpendTwinComparison, type Subscription, type SubscriptionCategory, type SubscriptionStatus, type WidgetSnapshot, type YearInReview } from "@zeno/shared";
import * as Crypto from "expo-crypto";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Platform } from "react-native";
import { fetchLatestRates, isRateTableStale } from "../fx/rates";
import { cancelAllNotifications, type QuietHours } from "../notifications/notificationService";
import { openZenoDatabase, readAppMeta, writeAppMeta, type ZenoDatabase } from "../storage/database";
import { clearAllSubscriptions, listSubscriptions, softDeleteSubscription, upsertSubscription } from "../storage/subscription-repository";
import { rollRenewalForward } from "../utils/subscription-ui";
import { hydrateNotificationSettings, hydratePriceHistory, normalizeCoachConsent, normalizeHomeCurrency, normalizeQuietHours, parseCachedRates, type CachedExchangeRates } from "./subscription-hydration";
import { applySubscriptionChange, withNotificationSettingsEntry, withPriceChange, withUpdatedNotificationSettings, withoutNotificationSettingsEntry } from "./subscription-mutations";
import { seedSubscriptions } from "./seed-subscriptions";

type CreateSubscriptionInput = {
  name: string;
  serviceSlug?: string;
  category: SubscriptionCategory;
  amountMinor: number;
  /** The currency the amount was charged in. Required (C01): it used to
   *  default to "USD", which saved a rupee amount typed under an INR home
   *  currency as dollars. Every caller now says which currency it means. */
  currency: CurrencyCode;
  billingCycle: BillingCycle;
  nextRenewalDate?: string;
  billedThrough?: Subscription["billedThrough"];
  lastChargedDate?: string;
  source?: Subscription["source"];
  /** F121: the add form's note; it was collected and dropped. */
  notes?: string;
  /** F120: the add form's three reminder switches; every add used to get
   *  all three whatever the user had switched off. Defaults to all on. */
  notificationSettings?: SubscriptionNotificationSettings;
};

type UpdateSubscriptionInput = Partial<{
  project: Subscription["project"] | null;
  name: string;
  billedThrough: Subscription["billedThrough"] | null;
  lastChargedDate: string;
  source: Subscription["source"];
  serviceSlug: string;
  category: SubscriptionCategory;
  amountMinor: number;
  /** C01: correct the currency an amount was recorded in. The amount is never
   *  converted; the caller passes the amount in the new currency. */
  currency: CurrencyCode;
  billingCycle: BillingCycle;
  nextRenewalDate: string;
  status: SubscriptionStatus;
  notes: string;
}>;

export type SubscriptionNotificationSettings = {
  sevenDay: boolean;
  threeDay: boolean;
  dayOf: boolean;
  keptRenewal?: string; // Only dismiss the review for this renewal.
};

// AI-coach data-sharing consent. "unset" until the user makes a first decision,
// so the coach can distinguish "never asked" (show the consent prompt) from a
// deliberate "declined" (stay on-device, don't re-nag as if unasked).
export type CoachAiConsent = "unset" | "granted" | "declined";

type SubscriptionStore = {
  subscriptions: Subscription[];
  hydrated: boolean;
  notificationSettings: Record<string, SubscriptionNotificationSettings>;
  totalMonthlyMinor: number;
  spendSummary: SpendSummary;
  spendTwin: SpendTwinComparison[];
  familyVault: FamilyVaultSummary;
  analytics: AnalyticsSnapshot;
  widgetSnapshot: WidgetSnapshot;
  businessSummary: BusinessSubscriptionSummary;
  yearInReview: YearInReview;
  partnerIntegrations: PartnerIntegrationManifest[];
  upcoming: Subscription[];
  endingTrials: EndingTrial[];
  priceHikes: PriceHike[];
  priceHistory: Record<string, PriceHistoryEntry[]>;
  addSubscription: (input: CreateSubscriptionInput) => string;
  updateSubscription: (id: string, changes: UpdateSubscriptionInput) => void;
  deleteSubscription: (id: string) => void;
  pauseSubscription: (id: string) => void;
  /** F160: undo a pause; the plan is billing (active) again. */
  resumeSubscription: (id: string) => void;
  markCancelled: (id: string) => void;
  // Cancellation verification lifecycle (CHANGE 4).
  requestCancellation: (id: string) => void;
  markVerifiedCancelled: (id: string) => void;
  markStillCharging: (id: string) => void;
  runCancellationVerification: () => void;
  updateNotificationSettings: (id: string, changes: Partial<SubscriptionNotificationSettings>) => void;
  quietHours: QuietHours;
  setQuietHours: (changes: Partial<QuietHours>) => void;
  /** F124: Settings' "Renewal reminders" switch. Off schedules no reminder for
   *  any subscription (the per-subscription choices are kept for when it is
   *  turned back on). Was a switch that changed nothing. */
  remindersEnabled: boolean;
  setRemindersEnabled: (enabled: boolean) => void;
  // Home-currency aggregate conversion (Phase 5.2). exchangeRatesAvailable is
  // false until the first successful fetch (or a cached table from a prior
  // session) — until then every aggregate below falls back to the honest,
  // no-conversion behavior (native-currency-only totals), exactly as before
  // this phase, never a fabricated converted number.
  homeCurrency: CurrencyCode;
  setHomeCurrency: (currency: CurrencyCode) => void;
  exchangeRatesAvailable: boolean;
  ratesLastFetchedAt: string | null;
  // Pass straight through to shared-package aggregate functions that a screen
  // calls directly (e.g. apps/mobile/src/finance/budget.ts's forecast
  // helpers) instead of reading a precomputed field like spendSummary above.
  // undefined until a rate table exists — every consumer already treats that
  // as "fall back to native-currency-only totals."
  fx: FxContext;
  // AI-coach data-sharing consent (P2.2 / standards §14). "unset" until the user
  // decides; the coach must NOT transmit the subscription list to the server
  // until this is "granted". Persisted in the encrypted app_meta table and reset
  // on data wipe / account cancel. Revocable from Settings → Data & privacy.
  coachAiConsent: CoachAiConsent;
  setCoachAiConsent: (next: "granted" | "declined") => void;
  clearAllData: () => Promise<void>;
  suggestions: (query: string) => ReturnType<typeof searchServices>;
};

const defaultNotificationSettings: SubscriptionNotificationSettings = {
  sevenDay: true,
  threeDay: true,
  dayOf: true
};

const seededMetaKey = "subscriptions.seeded.v1";
const notificationSettingsMetaKey = "notification.settings.v1";
const quietHoursMetaKey = "notification.quietHours.v1";
const remindersEnabledMetaKey = "notification.enabled.v1";
const priceHistoryMetaKey = "price.history.v1";
const homeCurrencyMetaKey = "fx.homeCurrency.v1";
const exchangeRatesMetaKey = "fx.rates.v1";
const coachAiConsentMetaKey = "coach.aiConsent.v1";

const defaultQuietHours: QuietHours = { enabled: false, startHour: 22, endHour: 8 };
const defaultHomeCurrency: CurrencyCode = "USD";

// expo-sqlite is not configured for web; web sessions stay in-memory.
const persistenceEnabled = Platform.OS !== "web";

const StoreContext = createContext<SubscriptionStore | null>(null);

/**
 * F138: the 5 sample subscriptions are for DEVELOPMENT builds only. They were
 * written into every user's database on first launch, release builds too, so a
 * new user saw a $107.46/mo ledger that wasn't theirs, got renewal reminders
 * for services they may never have had, and started with 5 of the free plan's
 * 10 slots used, while onboarding said "your ledger starts empty".
 */
function demoRows(): Subscription[] {
  return __DEV__ ? seedSubscriptions : [];
}

export function SubscriptionStoreProvider({ children }: { children: ReactNode }) {
  const [subscriptions, setSubscriptions] = useState<Subscription[]>(demoRows);
  const [hydrated, setHydrated] = useState(!persistenceEnabled);
  const [notificationSettings, setNotificationSettings] = useState<Record<string, SubscriptionNotificationSettings>>(() => Object.fromEntries(
    demoRows().map((subscription) => [subscription.id, defaultNotificationSettings])
  ));
  const [quietHours, setQuietHoursState] = useState<QuietHours>(defaultQuietHours);
  const [remindersEnabled, setRemindersEnabledState] = useState(true);
  const [homeCurrency, setHomeCurrencyState] = useState<CurrencyCode>(defaultHomeCurrency);
  const [coachAiConsent, setCoachAiConsentState] = useState<CoachAiConsent>("unset");
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates | undefined>(undefined);
  const [ratesLastFetchedAt, setRatesLastFetchedAt] = useState<string | null>(null);
  const [priceHistory, setPriceHistory] = useState<Record<string, PriceHistoryEntry[]>>(() => Object.fromEntries(
    demoRows().map((subscription) => [subscription.id, [{ at: subscription.createdAt, amountMinor: subscription.price.amountMinor }]])
  ));
  const dbRef = useRef<ZenoDatabase | null>(null);

  // Event-time mirrors of the three mutated slices. Mutations read and write
  // these (never values captured inside setState updaters — React skips eager
  // updater evaluation after the first dispatch in an event, which silently
  // skipped persistence for price edits and wiped notification settings on
  // delete). Refs, not render closures, so same-event batches — discover's
  // bulk-import loop, runCancellationVerification's resolve loop — each see
  // the previous iteration's writes. Written only from event handlers and the
  // hydration effect, never during render.
  const subscriptionsRef = useRef(subscriptions);
  const notificationSettingsRef = useRef(notificationSettings);
  const priceHistoryRef = useRef(priceHistory);
  // Same reason for quiet hours (finding F26): setQuietHours merged into the
  // render-captured value, so two changes in one event lost the first.
  const quietHoursRef = useRef(quietHours);

  useEffect(() => {
    if (!persistenceEnabled) {
      return;
    }

    let cancelled = false;
    void (async () => {
      try {
        const db = await openZenoDatabase();
        if (cancelled) {
          return;
        }
        dbRef.current = db;

        const alreadySeeded = await readAppMeta(db, seededMetaKey);
        if (!alreadySeeded) {
          for (const subscription of demoRows()) {
            await upsertSubscription(db, subscription);
          }
          await writeAppMeta(db, seededMetaKey, new Date().toISOString());
        }

        const persisted = await listSubscriptions(db);
        const storedSettings = await readAppMeta(db, notificationSettingsMetaKey);
        const storedQuietHours = await readAppMeta(db, quietHoursMetaKey);
        const storedRemindersEnabled = await readAppMeta(db, remindersEnabledMetaKey);
        const storedPriceHistory = await readAppMeta(db, priceHistoryMetaKey);
        const storedHomeCurrency = await readAppMeta(db, homeCurrencyMetaKey);
        const storedRates = await readAppMeta(db, exchangeRatesMetaKey);
        const storedCoachConsent = await readAppMeta(db, coachAiConsentMetaKey);
        if (cancelled) {
          return;
        }

        // Normalize each persisted setting against corrupt/legacy/missing rows.
        // The helpers are pure and unit-tested in subscription-hydration.test.ts;
        // setting a value equal to the current default is a React no-op (bailout).
        const hydratedQuietHours = normalizeQuietHours(storedQuietHours, defaultQuietHours);
        quietHoursRef.current = hydratedQuietHours;
        setQuietHoursState(hydratedQuietHours);
        // Only an explicit "false" turns reminders off; missing or anything
        // else keeps the default (on), as before this setting existed.
        setRemindersEnabledState(storedRemindersEnabled !== "false");
        setHomeCurrencyState(normalizeHomeCurrency(storedHomeCurrency, defaultHomeCurrency));
        setCoachAiConsentState(normalizeCoachConsent(storedCoachConsent));

        const cachedRates = parseCachedRates(storedRates);
        if (cachedRates) {
          setExchangeRates(cachedRates.rates);
          setRatesLastFetchedAt(cachedRates.fetchedAt);
        }

        subscriptionsRef.current = persisted;
        setSubscriptions(persisted);
        const hydratedSettings = hydrateNotificationSettings(persisted, storedSettings, defaultNotificationSettings);
        notificationSettingsRef.current = hydratedSettings;
        setNotificationSettings(hydratedSettings);

        const hydratedHistory = hydratePriceHistory(persisted, storedPriceHistory);
        priceHistoryRef.current = hydratedHistory;
        setPriceHistory(hydratedHistory);

        setHydrated(true);
      } catch (error) {
        console.warn("Subscription database unavailable; using in-memory data.", error);
        if (!cancelled) {
          setHydrated(true);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Best-effort daily FX rate refresh: web (no persistenceEnabled) still runs
  // this so home-currency conversion works there too, it just never persists
  // across sessions. Never blocks the UI and never surfaces an error — a
  // failed/offline fetch just leaves exchangeRates as whatever was already
  // cached (or undefined pre-first-fetch), which every aggregate consumer
  // already treats as "conversion unavailable, fall back to honest
  // no-conversion behavior."
  useEffect(() => {
    if (!hydrated) {
      return;
    }
    if (ratesLastFetchedAt && !isRateTableStale(ratesLastFetchedAt)) {
      return;
    }

    let cancelled = false;
    void fetchLatestRates().then((rates) => {
      if (cancelled || !rates) {
        return;
      }
      const fetchedAt = new Date().toISOString();
      setExchangeRates(rates);
      setRatesLastFetchedAt(fetchedAt);
      const db = dbRef.current;
      if (db) {
        void writeAppMeta(db, exchangeRatesMetaKey, JSON.stringify({ rates, fetchedAt } satisfies CachedExchangeRates)).catch((error) => {
          console.warn("Failed to persist exchange rates.", error);
        });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [hydrated, ratesLastFetchedAt]);

  const persistSubscription = (subscription: Subscription) => {
    const db = dbRef.current;
    if (db) {
      void upsertSubscription(db, subscription).catch((error) => {
        console.warn("Failed to persist subscription.", error);
      });
    }
  };

  const persistNotificationSettings = (settings: Record<string, SubscriptionNotificationSettings>) => {
    const db = dbRef.current;
    if (db) {
      void writeAppMeta(db, notificationSettingsMetaKey, JSON.stringify(settings)).catch((error) => {
        console.warn("Failed to persist notification settings.", error);
      });
    }
  };

  const persistPriceHistory = (history: Record<string, PriceHistoryEntry[]>) => {
    const db = dbRef.current;
    if (db) {
      void writeAppMeta(db, priceHistoryMetaKey, JSON.stringify(history)).catch((error) => {
        console.warn("Failed to persist price history.", error);
      });
    }
  };

  // Identity-stable derivations (P4.2). The store's `value` object below is a
  // fresh literal on every recompute (a single Context Provider has no per-field
  // subscription), but giving these three stable identities means the effects in
  // _layout keyed on them — the notification reschedule and the widget-snapshot
  // refresh — stop firing on UNRELATED store changes (quiet hours, AI consent,
  // price-history writes, exchange-rate fetches). displaySubscriptions rolls
  // overdue active renewals forward for display and is memoized on `subscriptions`
  // alone; its internal roll therefore refreshes on any subscription change and on
  // every app launch (when the store re-hydrates). The only staleness window is a
  // long single foreground session across a renewal boundary — cosmetic.
  const displaySubscriptions = useMemo(
    () => subscriptions.map((subscription) =>
      subscription.status === "active" && subscription.nextRenewalDate
        ? { ...subscription, nextRenewalDate: rollRenewalForward(subscription.nextRenewalDate, subscription.billingCycle) }
        : subscription
    ),
    [subscriptions]
  );
  // ALWAYS a context, even before the first rate fetch (finding F64). An
  // undefined fx made every aggregate add different currencies' raw minor units
  // and label the sum with the home currency (first launch, offline). With an
  // empty table only home-currency amounts convert (identity); every other
  // currency is excluded and counted, never guessed. `exchangeRatesAvailable`
  // still says whether real conversion is possible.
  const fx: FxContext = useMemo(
    () => ({ homeCurrency, rates: exchangeRates ?? {} }),
    [exchangeRates, homeCurrency]
  );
  const widgetSnapshot = useMemo(
    () => createWidgetSnapshot(displaySubscriptions, new Date(), fx),
    [displaySubscriptions, fx]
  );

  const value = useMemo<SubscriptionStore>(() => {
    const applyChange = (id: string, mutate: (subscription: Subscription) => Subscription) => {
      // Compute the next value from the ref mirror, never inside the setState
      // updater (see the ref declarations above for why capture-in-updater
      // silently lost writes). The persisted value is exactly the value handed
      // to setState.
      const { next, updated } = applySubscriptionChange(subscriptionsRef.current, id, mutate);
      if (!updated) {
        return;
      }
      subscriptionsRef.current = next;
      setSubscriptions(next);
      persistSubscription(updated);
    };

    // displaySubscriptions (overdue active renewals rolled forward for display)
    // and fx are hoisted above for stable identity; mutations still operate on
    // the raw state by id, so persistence is unaffected. fx is always defined
    // (F64): an amount with no usable rate is skipped here, never added as raw
    // minor units of another currency.
    // F157: the headline total IS the spend summary's, so it counts only plans
    // still billing (countsTowardSpend). Summing every row added cancelled and
    // paused plans to "Committed this month".
    const spendSummary = createSpendSummary(displaySubscriptions, new Date(), fx);
    const totalMonthlyMinor = spendSummary.totalMonthlyMinor;

    return {
      subscriptions: displaySubscriptions,
      hydrated,
      notificationSettings,
      quietHours,
      remindersEnabled,
      homeCurrency,
      coachAiConsent,
      exchangeRatesAvailable: Boolean(exchangeRates),
      ratesLastFetchedAt,
      fx,
      totalMonthlyMinor,
      spendSummary,
      spendTwin: createSpendTwin(totalMonthlyMinor, homeCurrency, exchangeRates),
      familyVault: createFamilyVaultSummary(demoFamilyMembers, displaySubscriptions, homeCurrency, exchangeRates),
      analytics: createAnalyticsSnapshot(displaySubscriptions, new Date(), fx),
      widgetSnapshot,
      businessSummary: createBusinessSummary(demoBusinessWorkspace, displaySubscriptions, new Date(), homeCurrency, exchangeRates),
      yearInReview: buildYearInReview(displaySubscriptions, new Date(), fx),
      partnerIntegrations: partnerIntegrationManifests,
      upcoming: [...displaySubscriptions]
        .filter((subscription): subscription is Subscription & { nextRenewalDate: string } =>
          subscription.status === "active" && Boolean(subscription.nextRenewalDate) && subscription.billingCycle !== "trial")
        .sort((a, b) => Date.parse(a.nextRenewalDate) - Date.parse(b.nextRenewalDate))
        .slice(0, 5),
      endingTrials: getEndingTrials(displaySubscriptions),
      priceHikes: detectPriceHikes(displaySubscriptions, priceHistory),
      priceHistory,
      addSubscription(input) {
        const now = new Date().toISOString();
        const id = `sub_${Crypto.randomUUID()}`;
        const subscription: Subscription = {
          id,
          createdAt: now,
          updatedAt: now,
          version: 1,
          serviceSlug: input.serviceSlug,
          name: input.name,
          category: input.category,
          price: { amountMinor: input.amountMinor, currency: input.currency },
          billingCycle: input.billingCycle,
          nextRenewalDate: input.nextRenewalDate,
          status: "active",
          ownerProfileId: "profile_local",
          source: input.source ?? "manual",
          billedThrough: input.billedThrough,
          lastChargedDate: input.lastChargedDate,
          ...(input.notes ? { notes: input.notes } : {})
        };
        const nextSettings = withNotificationSettingsEntry(notificationSettingsRef.current, id, input.notificationSettings ?? defaultNotificationSettings);
        notificationSettingsRef.current = nextSettings;
        setNotificationSettings(nextSettings);
        persistNotificationSettings(nextSettings);
        const nextSubscriptions = [subscription, ...subscriptionsRef.current];
        subscriptionsRef.current = nextSubscriptions;
        setSubscriptions(nextSubscriptions);
        persistSubscription(subscription);
        const nextHistory = { ...priceHistoryRef.current, [id]: [{ at: now, amountMinor: input.amountMinor }] };
        priceHistoryRef.current = nextHistory;
        setPriceHistory(nextHistory);
        persistPriceHistory(nextHistory);
        return id;
      },
      updateSubscription(id, changes) {
        // Preserve history, but start a new comparison period on a cadence or
        // currency change: neither can be compared with the price before it.
        if (changes.amountMinor !== undefined || changes.billingCycle !== undefined || changes.currency !== undefined) {
          const current = subscriptionsRef.current.find((s) => s.id === id);
          const at = new Date().toISOString();
          const cycleChanged = Boolean(current && changes.billingCycle && changes.billingCycle !== current.billingCycle);
          // The new currency when it really differs, else null.
          const correctedCurrency = current && changes.currency && changes.currency !== current.price.currency ? changes.currency : null;
          const nextHistory = current && (cycleChanged || correctedCurrency)
            ? { ...priceHistoryRef.current, [id]: [...(priceHistoryRef.current[id] ?? []),
                {
                  at,
                  amountMinor: changes.amountMinor ?? current.price.amountMinor,
                  ...(cycleChanged ? { cycleChanged: true } : {}),
                  ...(correctedCurrency
                    ? { currencyChanged: true, currency: correctedCurrency, previousCurrency: current.price.currency }
                    : {})
                }] }
            : current && changes.amountMinor !== undefined
              ? withPriceChange(priceHistoryRef.current, current, changes.amountMinor, at)
              : null;
          if (nextHistory) {
            priceHistoryRef.current = nextHistory;
            setPriceHistory(nextHistory);
            persistPriceHistory(nextHistory);
          }
        }
        applyChange(id, (subscription) => ({
          ...subscription,
          name: changes.name ?? subscription.name,
          billedThrough: changes.billedThrough === null ? undefined : changes.billedThrough ?? subscription.billedThrough,
          source: subscription.source === "email" ? "email" : changes.source ?? subscription.source,
          lastChargedDate: changes.lastChargedDate ?? subscription.lastChargedDate,
          serviceSlug: changes.serviceSlug ?? subscription.serviceSlug,
          category: changes.category ?? subscription.category,
          price: changes.amountMinor === undefined && changes.currency === undefined
            ? subscription.price
            : {
                amountMinor: changes.amountMinor ?? subscription.price.amountMinor,
                currency: changes.currency ?? subscription.price.currency
              },
          billingCycle: changes.billingCycle ?? subscription.billingCycle,
          nextRenewalDate: changes.nextRenewalDate ?? subscription.nextRenewalDate,
          status: changes.status ?? subscription.status,
          project: changes.project === null ? undefined : changes.project ?? subscription.project,
          notes: changes.notes ?? subscription.notes,
          updatedAt: new Date().toISOString(),
          version: subscription.version + 1
        }));
      },
      deleteSubscription(id) {
        const nextSubscriptions = subscriptionsRef.current.filter((subscription) => subscription.id !== id);
        subscriptionsRef.current = nextSubscriptions;
        setSubscriptions(nextSubscriptions);
        const nextSettings = withoutNotificationSettingsEntry(notificationSettingsRef.current, id);
        notificationSettingsRef.current = nextSettings;
        setNotificationSettings(nextSettings);
        persistNotificationSettings(nextSettings);
        const db = dbRef.current;
        if (db) {
          void softDeleteSubscription(db, id).catch((error) => {
            console.warn("Failed to delete subscription.", error);
          });
        }
      },
      pauseSubscription(id) {
        // F163: open a pause period (one at a time), so the spend history skips
        // only the charges inside it.
        const now = new Date().toISOString();
        applyChange(id, (subscription) => {
          const periods = subscription.pausedPeriods ?? [];
          const alreadyOpen = periods.some((period) => period.to === undefined);
          return {
            ...subscription,
            status: "paused",
            pausedPeriods: alreadyOpen ? periods : [...periods, { from: now }],
            updatedAt: now,
            version: subscription.version + 1
          };
        });
      },
      resumeSubscription(id) {
        // F163: close the open pause period. A plan paused before periods were
        // recorded has none, and none is invented.
        const now = new Date().toISOString();
        applyChange(id, (subscription) => ({
          ...subscription,
          status: "active",
          ...(subscription.pausedPeriods
            ? { pausedPeriods: subscription.pausedPeriods.map((period) => (period.to === undefined ? { ...period, to: now } : period)) }
            : {}),
          updatedAt: now,
          version: subscription.version + 1
        }));
      },
      markCancelled(id) {
        const now = new Date().toISOString();
        applyChange(id, (subscription) => ({
          ...subscription,
          status: "cancelled",
          // F147: history counts a cancelled plan up to this date. Keep an
          // earlier reported date (the cancel already happened then).
          cancellationRequestedAt: subscription.cancellationRequestedAt ?? now,
          updatedAt: now,
          version: subscription.version + 1
        }));
      },
      requestCancellation(id) {
        // Keep today's renewal. Without a known date, leave the check manual.
        const current = subscriptionsRef.current.find((s) => s.id === id);
        const now = new Date();
        const rolled = rollRenewalForward(current?.nextRenewalDate, current?.billingCycle ?? "monthly", now);
        const verifyBy = rolled && Number.isFinite(Date.parse(rolled)) ? rolled : undefined;
        applyChange(id, (subscription) => ({
          ...subscription,
          status: "pending",
          cancellationRequestedAt: now.toISOString(),
          cancellationVerifyBy: verifyBy,
          updatedAt: now.toISOString(),
          version: subscription.version + 1
        }));
      },
      markVerifiedCancelled(id) {
        applyChange(id, (subscription) => ({
          ...subscription,
          status: "cancelled",
          updatedAt: new Date().toISOString(),
          version: subscription.version + 1
        }));
      },
      markStillCharging(id) {
        applyChange(id, (subscription) => ({
          ...subscription,
          status: "attention",
          updatedAt: new Date().toISOString(),
          version: subscription.version + 1
        }));
      },
      runCancellationVerification() {
        // No fresh statement is guaranteed. Only flag a recorded charge after
        // the request. Leave the no-charge decision to the user.
        // (The manual "I was charged again" control is the other path to attention.)
        const nowMs = Date.now();
        // Snapshot: applyChange rewrites the ref inside the loop, and each
        // resolved subscription must be persisted individually.
        for (const subscription of [...subscriptionsRef.current]) {
          if (subscription.status !== "pending" || !subscription.cancellationVerifyBy) {
            continue;
          }
          if (!(Date.parse(subscription.cancellationVerifyBy) <= nowMs)) {
            continue;
          }
          const requestedMs = subscription.cancellationRequestedAt ? Date.parse(subscription.cancellationRequestedAt) : Number.NaN;
          const chargedMs = subscription.lastChargedDate ? Date.parse(subscription.lastChargedDate) : Number.NaN;
          if (!(chargedMs > requestedMs && chargedMs <= nowMs)) continue;
          applyChange(subscription.id, (current) => ({
            ...current,
            status: "attention",
            updatedAt: new Date().toISOString(),
            version: current.version + 1
          }));
        }
      },
      updateNotificationSettings(id, changes) {
        const nextSettings = withUpdatedNotificationSettings(notificationSettingsRef.current, id, changes, defaultNotificationSettings);
        notificationSettingsRef.current = nextSettings;
        setNotificationSettings(nextSettings);
        persistNotificationSettings(nextSettings);
      },
      setQuietHours(changes) {
        const next = { ...quietHoursRef.current, ...changes };
        quietHoursRef.current = next;
        setQuietHoursState(next);
        const db = dbRef.current;
        if (db) {
          void writeAppMeta(db, quietHoursMetaKey, JSON.stringify(next)).catch((error) => {
            console.warn("Failed to persist quiet hours.", error);
          });
        }
      },
      setRemindersEnabled(enabled) {
        setRemindersEnabledState(enabled);
        const db = dbRef.current;
        if (db) {
          void writeAppMeta(db, remindersEnabledMetaKey, String(enabled)).catch((error) => {
            console.warn("Failed to persist the reminders switch.", error);
          });
        }
      },
      setHomeCurrency(currency) {
        setHomeCurrencyState(currency);
        const db = dbRef.current;
        if (db) {
          void writeAppMeta(db, homeCurrencyMetaKey, currency).catch((error) => {
            console.warn("Failed to persist home currency.", error);
          });
        }
      },
      setCoachAiConsent(next) {
        setCoachAiConsentState(next);
        const db = dbRef.current;
        if (db) {
          void writeAppMeta(db, coachAiConsentMetaKey, next).catch((error) => {
            console.warn("Failed to persist AI-coach consent.", error);
          });
        }
      },
      async clearAllData() {
        // Every step is attempted even when an earlier one fails; the promise then
        // REJECTS naming what could not be cleared, so an erase never reports a
        // wipe that did not happen (F27). The cached FX table is kept: it holds
        // public exchange rates, not user data, and would only be refetched.
        const failures: string[] = [];
        const attempt = async (what: string, run: () => Promise<unknown>) => {
          try {
            await run();
          } catch (error) {
            console.warn(`Failed to clear ${what}.`, error);
            failures.push(what);
          }
        };
        // (a) empty in-memory subscriptions and (b) per-subscription notification settings.
        subscriptionsRef.current = [];
        setSubscriptions([]);
        notificationSettingsRef.current = {};
        setNotificationSettings({});
        priceHistoryRef.current = {};
        setPriceHistory({});
        // A wiped/deleted account must re-consent before any future transmit.
        setCoachAiConsentState("unset");
        // Reminder and currency preferences go back to their defaults too.
        quietHoursRef.current = defaultQuietHours;
        setQuietHoursState(defaultQuietHours);
        setRemindersEnabledState(true);
        setHomeCurrencyState(defaultHomeCurrency);
        // (c) clear the SQLite rows and every persisted per-user setting.
        const db = dbRef.current;
        if (db) {
          await attempt("subscriptions", () => clearAllSubscriptions(db));
          await attempt("price history", () => writeAppMeta(db, priceHistoryMetaKey, JSON.stringify({})));
          await attempt("notification settings", () => writeAppMeta(db, notificationSettingsMetaKey, JSON.stringify({})));
          await attempt("AI-coach consent", () => writeAppMeta(db, coachAiConsentMetaKey, "unset"));
          await attempt("quiet hours", () => writeAppMeta(db, quietHoursMetaKey, JSON.stringify(defaultQuietHours)));
          await attempt("reminders switch", () => writeAppMeta(db, remindersEnabledMetaKey, "true"));
          await attempt("home currency", () => writeAppMeta(db, homeCurrencyMetaKey, defaultHomeCurrency));
        }
        // (d) cancel every scheduled renewal notification.
        await attempt("scheduled notifications", () => cancelAllNotifications());
        if (failures.length > 0) {
          throw new Error(`Could not clear: ${failures.join(", ")}`);
        }
      },
      suggestions(query) {
        return searchServices(query, 8);
      }
    };
  }, [hydrated, notificationSettings, priceHistory, quietHours, remindersEnabled, displaySubscriptions, fx, widgetSnapshot, homeCurrency, coachAiConsent, exchangeRates, ratesLastFetchedAt]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useSubscriptionStore(): SubscriptionStore {
  const value = useContext(StoreContext);
  if (!value) {
    throw new Error("useSubscriptionStore must be used inside SubscriptionStoreProvider");
  }
  return value;
}

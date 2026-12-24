import { act, fireEvent, screen } from "@testing-library/react-native";
import { Alert, Linking, Platform, StyleSheet, ToastAndroid } from "react-native";
import PaywallScreen from "../../app/paywall";
import { fakeStorage, renderScreen, resetFakes, routerMock, unnamedControls } from "../test-support/screen-harness";

/**
 * P3.8e-2: the paywall (app/paywall.tsx). The billing module is faked with
 * store packages shaped like react-native-purchases' (priceString, introPrice,
 * defaultOption.freePhase); the trial rule itself is the real one
 * (src/billing/free-trial.ts).
 */
jest.mock("../storage/database", () => jest.requireActual("../test-support/screen-fakes").fakeDatabaseModule);
jest.mock("../storage/subscription-repository", () => jest.requireActual("../test-support/screen-fakes").fakeRepositoryModule);
jest.mock("../fx/rates", () => jest.requireActual("../test-support/screen-fakes").fakeFxModule);
jest.mock("../notifications/notificationService", () => jest.requireActual("../test-support/screen-fakes").fakeNotificationsModule);
jest.mock("expo-router", () => jest.requireActual("../test-support/screen-fakes").fakeExpoRouterModule);
jest.mock("../billing/revenueCat", () => ({
  getOfferings: jest.fn(),
  getTrialEligibility: jest.fn(),
  purchasePro: jest.fn(),
  purchaseLifetime: jest.fn(),
  purchaseFamily: jest.fn(),
  restorePurchases: jest.fn(),
  // The real one-liner (revenueCat.ts): the live price, else the fallback.
  getPackagePrice: (pkg: { product: { priceString: string } } | null, fallback: string) => pkg?.product.priceString ?? fallback
}));
jest.mock("../auth/authStore", () => {
  const { create } = jest.requireActual("zustand");
  return { useAuthStore: create(() => ({ plan: "free", setPlan: jest.fn() })) };
});
/* eslint-disable @typescript-eslint/no-require-imports */
const rc = require("../billing/revenueCat") as Record<string, jest.Mock>;
const { useAuthStore } = require("../auth/authStore") as { useAuthStore: { getState: () => { setPlan: jest.Mock }; setState: (s: object) => void } };
/* eslint-enable @typescript-eslint/no-require-imports */

type Pkg = { identifier: string; product: { identifier: string; priceString: string; introPrice: unknown; defaultOption: unknown } };
const pkg = (id: string, priceString: string, over: Partial<Pkg["product"]> = {}): Pkg => ({
  identifier: id, product: { identifier: id, priceString, introPrice: null, defaultOption: null, ...over }
});
const weekFree = { price: 0, priceString: "$0.00", cycles: 1, period: "P1W", periodUnit: "WEEK", periodNumberOfUnits: 1 };
const offerings = (over: Record<string, unknown> = {}) => ({
  pro: null, family: null,
  proMonthly: pkg("zeno_pro_monthly", "$3.99"),
  proAnnual: pkg("zeno_pro_annual", "$29.99", { introPrice: weekFree }),
  proLifetime: pkg("zeno_pro_lifetime_v2", "$79.99"),
  familyMonthly: pkg("zeno_family_monthly", "$6.99"),
  ...over
});

const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
const toast = jest.spyOn(ToastAndroid, "show").mockImplementation(() => {});
const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);

beforeEach(() => {
  jest.useFakeTimers();
  resetFakes();
  for (const f of Object.values(rc)) if (jest.isMockFunction(f)) f.mockReset();
  rc.getOfferings!.mockResolvedValue(offerings());
  rc.getTrialEligibility!.mockResolvedValue({ zeno_pro_annual: 2 });
  alert.mockClear();
  toast.mockClear();
  openURL.mockClear();
  routerMock.canGoBack.mockReturnValue(true);
  useAuthStore.getState().setPlan.mockClear();
});
afterEach(() => jest.useRealTimers());

const open = () => renderScreen(<PaywallScreen />, { settleMs: 300 });
const press = async (name: string | RegExp) => {
  await act(async () => { fireEvent.press(screen.getAllByRole("button", { name }).at(-1)!); });
};
const cta = () => screen.getByText(/^(Start .* free trial|Subscribe for .*|Buy once for .*)$/);

describe("paywall, prices", () => {
  it("annual by default: live prices, the per-month figure, the saving; every control is named", async () => {
    const r = await open();
    expect(screen.getByText("$29.99/yr")).toBeTruthy();
    expect(screen.getByText("$3.99/mo")).toBeTruthy();
    expect(screen.getByText("Save 37%")).toBeTruthy(); // 1 - 29.99 / 47.88
    expect(screen.getByText("2")).toBeTruthy(); // 29.99 / 12 = 2.499..., shown $2.50/mo
    expect(screen.getByText(".50")).toBeTruthy();
    expect(screen.getByText("billed as $29.99/year")).toBeTruthy();
    expect(screen.getByText("Up to 5 members · $6.99/mo")).toBeTruthy();
    expect(unnamedControls(r.toJSON() as never)).toEqual([]);
  });

  it("the big price has room for its digits (on Android a baseline row cut the top off the number)", async () => {
    await open();
    const digits = screen.getByText("2");
    const style = StyleSheet.flatten(digits.props.style) as { fontSize: number; lineHeight: number };
    expect(style.lineHeight).toBeGreaterThanOrEqual(style.fontSize);
    expect(StyleSheet.flatten(digits.parent!.parent!.props.style).alignItems).toBe("flex-end");
  });

  it("monthly and lifetime show their own price and terms", async () => {
    await open();
    await press(/^Monthly plan/);
    expect(screen.getByText("billed monthly · cancel anytime")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    await press(/^Lifetime plan/);
    expect(screen.getByText("one payment · yours forever, no trial needed")).toBeTruthy();
    expect(screen.getByText(/^YNAB charges \$109/)).toBeTruthy();
    expect(cta().props.children).toBe("Buy once for $79.99");
    await press(/^Annual plan, \$29\.99 per year, save 37 percent$/);
    expect(screen.getByText("billed as $29.99/year")).toBeTruthy();
  });

  it("a localized store price is shown as the store wrote it, with no derived figures", async () => {
    rc.getOfferings!.mockResolvedValue(offerings({ proMonthly: pkg("zeno_pro_monthly", "3,99 €"), proAnnual: pkg("zeno_pro_annual", "29,99 €") }));
    await open();
    expect(screen.getAllByText("29,99 €").length).toBeGreaterThan(0);
    expect(screen.getByText("/yr")).toBeTruthy();
    expect(screen.getByText("billed annually · cancel anytime")).toBeTruthy();
    expect(screen.queryByText(/^Save \d+%$/)).toBeNull();
  });

  it("a malformed $ price falls back to dollars without cents", async () => {
    rc.getOfferings!.mockResolvedValue(offerings({ proMonthly: pkg("zeno_pro_monthly", "$4") }));
    await open();
    await press(/^Monthly plan/);
    expect(screen.getByText("4")).toBeTruthy();
    expect(screen.getByText(".00")).toBeTruthy();
  });

  it("an annual plan dearer than monthly claims no saving", async () => {
    rc.getOfferings!.mockResolvedValue(offerings({ proAnnual: pkg("zeno_pro_annual", "$59.99") }));
    await open();
    expect(screen.queryByText(/^Save \d+%$/)).toBeNull();
  });
});

// C09: an unconfigured build must never promise working checkout.
describe("paywall, no store to buy from", () => {
  const nothingForSale = { pro: null, family: null, proMonthly: null, proAnnual: null, proLifetime: null, familyMonthly: null };
  const expectLocked = async () => {
    expect(screen.getByRole("alert").props.children).toMatch(/^Purchases are not available right now, so nothing can be charged here\./);
    expect(screen.getByRole("alert").props.children).toContain("The prices shown are planned, not store prices.");
    expect(screen.getByRole("alert").props.children).toContain("Zeno Free keeps working: up to 10 subscriptions, reminders and cancellation guides.");
    expect(screen.getByText("Nothing will be charged.")).toBeTruthy();
    expect(screen.queryByText(/^(Subscribe for|Buy once for|Start .* free trial)/)).toBeNull();
    expect(screen.queryByText(/Charged today/)).toBeNull();
    const cta = screen.getByRole("button", { name: "Not available yet" });
    const family = screen.getByRole("button", { name: "Family plan, not available yet" });
    expect(cta.props.accessibilityState).toEqual({ disabled: true });
    expect(family.props.accessibilityState).toEqual({ disabled: true });
    await act(async () => { fireEvent.press(cta); fireEvent.press(family); });
    expect(rc.purchasePro).not.toHaveBeenCalled();
    expect(rc.purchaseFamily).not.toHaveBeenCalled();
    expect(rc.purchaseLifetime).not.toHaveBeenCalled();
  };

  it("a build with no store configured (no product at all): checkout is locked, and it says nothing can be charged", async () => {
    rc.getOfferings!.mockResolvedValue(nothingForSale);
    await open();
    expect(screen.queryByText(/RevenueCat/)).toBeNull();
    await expectLocked();
  });

  it("the store cannot be reached (an error, or a failure that is not an Error): the same, on every plan", async () => {
    rc.getOfferings!.mockRejectedValue(new Error("RevenueCat is not configured."));
    await open();
    expect(screen.queryByText(/RevenueCat/)).toBeNull();
    await expectLocked();
    await press(/^Lifetime/);
    await expectLocked();
    rc.getOfferings!.mockRejectedValue("boom");
    await open();
    await expectLocked();
  });

  it("Restore still works, so someone who already paid is not stuck", async () => {
    rc.getOfferings!.mockResolvedValue(nothingForSale);
    rc.restorePurchases!.mockResolvedValue("pro");
    await open();
    await press("Restore purchases");
    expect(rc.restorePurchases).toHaveBeenCalledTimes(1);
  });

  it("one live product is enough to sell: no notice, and the button names the price", async () => {
    rc.getOfferings!.mockResolvedValue({ ...nothingForSale, proAnnual: pkg("zeno_pro_annual", "$29.99") });
    await open();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("Subscribe for $29.99/yr")).toBeTruthy();
    rc.getOfferings!.mockResolvedValue({ ...nothingForSale, familyMonthly: pkg("zeno_family_monthly", "$6.99") });
    await open();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByRole("button", { name: "Family plan, up to 5 members, $6.99 per month" })).toBeTruthy();
  });
});

describe("paywall, the free trial it promises (F134, F133)", () => {
  it("iOS, eligible for the annual plan's free week: offers exactly that, and no reminder it can't keep", async () => {
    await open();
    expect(rc.getTrialEligibility).toHaveBeenCalledWith(["zeno_pro_monthly", "zeno_pro_annual"]);
    expect(cta().props.children).toBe("Start 1-week free trial");
    expect(screen.getByText("No charge until the trial ends · cancel anytime")).toBeTruthy();
    expect(screen.queryByText(/remind you/)).toBeNull();
  });

  it("iOS, NOT eligible (trial already used): no trial, and it says the charge is today", async () => {
    rc.getTrialEligibility!.mockResolvedValue({ zeno_pro_annual: 1 });
    await open();
    expect(cta().props.children).toBe("Subscribe for $29.99/yr");
    expect(screen.getByText("Charged today · cancel anytime")).toBeTruthy();
  });

  it("a plan with no trial (monthly here), or no store at all: no trial", async () => {
    await open();
    await press(/^Monthly plan/);
    expect(cta().props.children).toBe("Subscribe for $3.99/mo");
    // No store at all: no trial is offered, and no checkout either (C09).
    rc.getOfferings!.mockRejectedValue(new Error("x"));
    await open();
    expect(screen.queryByText(/free trial/)).toBeNull();
    expect(screen.getByText("Not available yet")).toBeTruthy();
  });

  it("Android: the default option's free phase decides", async () => {
    const os = jest.replaceProperty(Platform, "OS", "android");
    try {
      rc.getTrialEligibility!.mockResolvedValue({});
      rc.getOfferings!.mockResolvedValue(offerings({ proAnnual: pkg("zeno_pro_annual", "$29.99", { defaultOption: { freePhase: { billingPeriod: { unit: "DAY", value: 7, iso8601: "P7D" }, billingCycleCount: 1 } } }) }));
      await open();
      expect(cta().props.children).toBe("Start 7-day free trial");
    } finally {
      os.restore();
    }
  });

  it("offerings without monthly or annual packages ask about no products", async () => {
    rc.getOfferings!.mockResolvedValue(offerings({ proMonthly: null, proAnnual: null }));
    await open();
    expect(rc.getTrialEligibility).toHaveBeenCalledWith([]);
  });
});

describe("paywall, buying", () => {
  it("keeps Family checkout pending while the store returns an older Pro plan", async () => {
    rc.purchaseFamily!.mockResolvedValue("pro");
    rc.restorePurchases!.mockResolvedValueOnce("pro").mockResolvedValueOnce("family");
    await open();
    await press(/^Family plan/);
    expect(screen.getByText("Access pending")).toBeTruthy();
    // The way to reach Zeno while waiting: a blank email, nothing from the ledger.
    await act(async () => { fireEvent.press(screen.getByRole("link")); });
    expect(openURL).toHaveBeenLastCalledWith(expect.stringMatching(/^mailto:[^?]+(\?subject=[^&]*)?$/));
    await press("Restore purchases");
    expect(screen.getByText(/Family access is still pending/)).toBeTruthy();
    expect(routerMock.back).not.toHaveBeenCalled();
    await press("Restore purchases");
    expect(useAuthStore.getState().setPlan).toHaveBeenLastCalledWith("family");
    expect(routerMock.back).toHaveBeenCalledTimes(1);
  });

  it("Pro: buys the selected period, sets the plan, says so (iOS alert), Get Started to the ledger", async () => {
    rc.purchasePro!.mockResolvedValue("pro");
    await open();
    await press("Start 1-week free trial");
    expect(rc.purchasePro).toHaveBeenCalledWith("annual");
    expect(useAuthStore.getState().setPlan).toHaveBeenCalledWith("pro");
    expect(alert).toHaveBeenCalledWith("Success", "Zeno Pro is active.");
    expect(screen.getByText("Welcome to Pro")).toBeTruthy();
    await press("Get Started");
    expect(routerMock.back).toHaveBeenCalledTimes(1);
  });

  it("F136: Family says Family; on Android the confirmation is a toast", async () => {
    const os = jest.replaceProperty(Platform, "OS", "android");
    try {
      rc.purchaseFamily!.mockResolvedValue("family");
      await open();
      await press(/^Family plan/);
      expect(toast).toHaveBeenCalledWith("Zeno Family is active.", ToastAndroid.SHORT);
      expect(screen.getByText("Welcome to Family")).toBeTruthy();
    } finally {
      os.restore();
    }
  });

  it("Lifetime buys the one-time product", async () => {
    rc.purchaseLifetime!.mockResolvedValue("pro");
    await open();
    await press(/^Lifetime plan/);
    await press("Buy once for $79.99");
    expect(rc.purchaseLifetime).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Welcome to Pro")).toBeTruthy();
  });

  it("F137: a purchase that leaves no active plan says so instead of 'Pro is active'", async () => {
    rc.purchasePro!.mockResolvedValue("free");
    await open();
    await press("Start 1-week free trial");
    expect(screen.getByText("Access pending")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Start 1-week free trial" })).toBeNull();
    expect(screen.getByText(/^feedback@/)).toBeTruthy();
    expect(screen.queryByText("Welcome to Pro")).toBeNull();
    expect(alert).not.toHaveBeenCalled();
    rc.restorePurchases!.mockResolvedValueOnce("free").mockResolvedValueOnce("pro");
    await press("Restore purchases");
    expect(screen.getByText("Access pending")).toBeTruthy();
    await press("Restore purchases");
    expect(useAuthStore.getState().setPlan).toHaveBeenLastCalledWith("pro");
    expect(routerMock.back).toHaveBeenCalledTimes(1);
  });

  // C05: no second checkout until restore has been tried. The pending state
  // lived only while the paywall stayed open; reopening it offered "buy" again.
  it("C05: checkout done, access not here: reopening the paywall still shows Access pending, not the buy buttons", async () => {
    rc.purchasePro!.mockResolvedValue("free");
    const first = await open();
    await press("Start 1-week free trial");
    expect(screen.getByText("Access pending")).toBeTruthy();
    expect(fakeStorage.meta.get("billing.accessPending.v1")).toBe("pro");
    await press("Close");
    first.unmount();
    await open();
    expect(screen.getByText("Access pending")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Start 1-week free trial" })).toBeNull();
    rc.restorePurchases!.mockResolvedValueOnce("pro");
    await press("Restore purchases");
    expect(fakeStorage.meta.get("billing.accessPending.v1")).toBe("");
    expect(routerMock.back).toHaveBeenCalled();
  });

  it("C05: a pending purchase the plan now covers is cleared on open, and the paywall is the normal one", async () => {
    fakeStorage.meta.set("billing.accessPending.v1", "pro");
    useAuthStore.setState({ plan: "pro" });
    try {
      await open();
      expect(screen.queryByText("Access pending")).toBeNull();
      expect(fakeStorage.meta.get("billing.accessPending.v1")).toBe("");
    } finally {
      useAuthStore.setState({ plan: "free" });
    }
  });

  it("C05: a pending Family purchase is not covered by Pro", async () => {
    fakeStorage.meta.set("billing.accessPending.v1", "family");
    useAuthStore.setState({ plan: "pro" });
    try {
      await open();
      expect(screen.getByText("Access pending")).toBeTruthy();
      expect(screen.getByText(/your Family access isn’t active yet/)).toBeTruthy();
    } finally {
      useAuthStore.setState({ plan: "free" });
    }
  });

  it("F135: closing the store sheet is not an error; a real failure is shown (each way to buy)", async () => {
    const cancelled = Object.assign(new Error("Purchase was cancelled."), { code: "1" });
    rc.purchasePro!.mockRejectedValueOnce(cancelled).mockRejectedValueOnce(new Error("Store unavailable"));
    rc.purchaseFamily!.mockRejectedValueOnce(cancelled).mockRejectedValueOnce(new Error("Family failed"));
    rc.purchaseLifetime!.mockRejectedValueOnce(cancelled).mockRejectedValueOnce(new Error("Lifetime failed"));
    await open();
    await press("Start 1-week free trial");
    expect(screen.queryByText("Purchase was cancelled.")).toBeNull();
    await press("Start 1-week free trial");
    expect(screen.getByText("Store unavailable")).toBeTruthy();
    await press(/^Family plan/);
    expect(screen.queryByText("Store unavailable")).toBeNull();
    await press(/^Family plan/);
    expect(screen.getByText("Family failed")).toBeTruthy();
    await press(/^Lifetime plan/);
    await press("Buy once for $79.99");
    await press("Buy once for $79.99");
    expect(screen.getByText("Lifetime failed")).toBeTruthy();
  });
});

describe("paywall, restore, links, closing", () => {
  it("restore: found, nothing found, or failed", async () => {
    rc.restorePurchases!.mockResolvedValueOnce("free").mockRejectedValueOnce(new Error("Network")).mockResolvedValueOnce("pro");
    await open();
    await press("Restore purchases");
    expect(screen.getByText("No active Zeno subscription was found on this store account.")).toBeTruthy();
    await press("Restore purchases");
    expect(screen.getByText("Network")).toBeTruthy();
    await press("Restore purchases");
    expect(useAuthStore.getState().setPlan).toHaveBeenLastCalledWith("pro");
    expect(alert).toHaveBeenCalledWith("Success", "Restored Zeno pro.");
    expect(routerMock.back).toHaveBeenCalledTimes(1);
  });

  it("the legal links open the site's pages", async () => {
    await open();
    const links = screen.getAllByRole("link");
    await act(async () => { fireEvent.press(links[0]!); });
    expect(openURL).toHaveBeenLastCalledWith(expect.stringMatching(/\/legal\/terms$/));
    await act(async () => { fireEvent.press(links[1]!); });
    expect(openURL).toHaveBeenLastCalledWith(expect.stringMatching(/\/legal\/privacy$/));
  });

  it("Close goes back, or to the ledger when there is nowhere to go back to", async () => {
    await open();
    await press("Close paywall");
    expect(routerMock.back).toHaveBeenCalledTimes(1);
    routerMock.canGoBack.mockReturnValue(false);
    await press("Close paywall");
    expect(routerMock.replace).toHaveBeenCalledWith("/dashboard");
  });

  it("while buying, the buttons are locked and a spinner says it's working", async () => {
    let finish: (plan: string) => void = () => {};
    rc.purchasePro!.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
    await open();
    await press("Start 1-week free trial");
    expect(screen.getByText("Processing...")).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Family plan/ }).props.accessibilityState).toMatchObject({ disabled: true });
    await act(async () => { finish("pro"); });
    expect(screen.getByText("Welcome to Pro")).toBeTruthy();
  });

  it("leaving before the store answers changes nothing", async () => {
    let resolveOfferings: (o: unknown) => void = () => {};
    let rejectOfferings: (e: unknown) => void = () => {};
    rc.getOfferings!.mockImplementationOnce(() => new Promise((resolve) => { resolveOfferings = resolve; }));
    const first = await open();
    first.unmount();
    await act(async () => { resolveOfferings(offerings()); });
    rc.getOfferings!.mockImplementationOnce(() => new Promise((_resolve, reject) => { rejectOfferings = reject; }));
    const second = await open();
    second.unmount();
    await act(async () => { rejectOfferings(new Error("late")); });
    expect(rc.getTrialEligibility).not.toHaveBeenCalled();
  });
});

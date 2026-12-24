import type { Subscription } from "@zeno/shared";
import { todayLabel } from "@zeno/shared";
import { dayLabelInDays } from "../utils/day-label";
import { dayFromToday, dayMonthsFromToday } from "../utils/manual-entry";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import AddSubscriptionScreen from "../../app/subscription/add";
import { fakeStorage, renderScreen, resetFakes, routerMock, unnamedControls } from "../test-support/screen-harness";

/**
 * P3.8d-2: the add form (app/subscription/add.tsx) through the real store and
 * the real catalog: search, the popular grid, a custom name, the catalog
 * autofill, the details, the free-plan ceiling (10), and what is saved.
 * Catalog data read first: the popular grid starts Netflix ($15.49/mo,
 * "streaming"), Spotify, ChatGPT Plus; Speechify has only an annual price
 * ($139); Substack has no price; "spot" finds Spotify first.
 */
jest.mock("../storage/database", () => jest.requireActual("../test-support/screen-fakes").fakeDatabaseModule);
jest.mock("../storage/subscription-repository", () => jest.requireActual("../test-support/screen-fakes").fakeRepositoryModule);
jest.mock("../fx/rates", () => jest.requireActual("../test-support/screen-fakes").fakeFxModule);
jest.mock("../notifications/notificationService", () => jest.requireActual("../test-support/screen-fakes").fakeNotificationsModule);
jest.mock("expo-router", () => jest.requireActual("../test-support/screen-fakes").fakeExpoRouterModule);
jest.mock("../auth/authStore", () => {
  const { create } = jest.requireActual("zustand");
  return { useAuthStore: create(() => ({ plan: "free" })) };
});
/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const { useAuthStore } = require("../auth/authStore") as { useAuthStore: { setState: (s: object) => void } };

const DAY = 86_400_000;
// Dates are stored as day labels (midnight UTC of the user's calendar day,
// F182/F202), so fixtures are too: "in N days" counts from the phone's date.
const iso = (days: number) => dayLabelInDays(days).toISOString();
const sub = (i: number, over: Partial<Subscription> = {}): Subscription => ({
  id: `row_${i}`, createdAt: iso(-90), updatedAt: iso(-90), version: 1, name: `Row ${i}`, category: "other",
  price: { amountMinor: 100, currency: "USD" }, billingCycle: "monthly", nextRenewalDate: iso(9),
  status: "active", ownerProfileId: "profile_local", source: "manual", ...over
});

beforeEach(() => {
  jest.useFakeTimers();
  resetFakes({ rows: [] });
  useAuthStore.setState({ plan: "free" });
});
afterEach(() => jest.useRealTimers());

const open = () => renderScreen(<AddSubscriptionScreen />, { settleMs: 500 });
const press = async (name: string | RegExp) => {
  await act(async () => { fireEvent.press(screen.getAllByRole("button", { name }).at(-1)!); });
};
const type = async (label: string, text: string) => {
  await act(async () => { fireEvent.changeText(screen.getByLabelText(label), text); });
};
const toggle = async (name: string, value: boolean) => {
  await act(async () => { fireEvent(screen.getByRole("switch", { name }), "valueChange", value); });
};
const saved = () => [...fakeStorage.rows.values()];
const settings = () => JSON.parse(fakeStorage.meta.get("notification.settings.v1") ?? "{}") as Record<string, unknown>;
// Renewal dates are day labels (midnight UTC, F182): count whole days from
// today's label, the user's calendar date ("which today?", F202), not from this
// instant (rounding from "now" read 29 for 30 after 12:00 UTC).
const daysAhead = (when?: string) => (Date.parse(when!) - todayLabel()) / DAY;

describe("add, step 1: find the service", () => {
  it("shows the 8 most popular services with their catalog prices; every control is named", async () => {
    const r = await open();
    expect(screen.getByText("POPULAR RIGHT NOW")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Netflix, $15.49/mo" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^[^,]+, (\$[\d.]+\/(mo|yr)|—)$/ })).toHaveLength(8);
    expect(unnamedControls(r.toJSON() as never)).toEqual([]);
  });

  it("searching lists the catalog's matches and offers the typed name as a custom service", async () => {
    await open();
    await type("Search services", "spot");
    expect(screen.queryByText("POPULAR RIGHT NOW")).toBeNull();
    expect(screen.getByRole("button", { name: "Spotify, $10.00/mo" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add spot as a custom service" })).toBeTruthy();
  });

  it("the keyboard's done key adds the typed name as custom; with nothing typed it does nothing", async () => {
    await open();
    await act(async () => { fireEvent(screen.getByLabelText("Search services"), "submitEditing"); });
    expect(screen.getByText("POPULAR RIGHT NOW")).toBeTruthy();
    await type("Search services", "  Gym Club ");
    await act(async () => { fireEvent(screen.getByLabelText("Search services"), "submitEditing"); });
    expect(screen.getByLabelText("Service name").props.value).toBe("Gym Club");
    expect(screen.getByText("Custom service")).toBeTruthy();
  });

  it("the full-width title lets taps through to Back (it lies over the button)", async () => {
    await open();
    // On a View: Android ignores pointerEvents on a Text (a Text-level fix did nothing on the device).
    const wrap = screen.getByTestId("add-nav-title");
    expect(wrap.props.pointerEvents).toBe("none");
    expect(wrap.props.children.props.children).toBe("Add subscription");
    // It sits BETWEEN Back and Save. Laid across the whole bar it printed on
    // top of "Back" on a narrow phone with large text (device sweep, 2026-12-24).
    expect(StyleSheet.flatten(wrap.props.style)).toMatchObject({ flex: 1 });
    expect(StyleSheet.flatten(wrap.props.style).position).toBeUndefined();
  });

  it("Back leaves without saving", async () => {
    await open();
    await press("Go back");
    expect(routerMock.back).toHaveBeenCalledTimes(1);
    expect(saved()).toEqual([]);
  });
});

describe("add, step 2: the details form", () => {
  it("a popular pick autofills name, the catalogue's dollar price, monthly and category; once a date is chosen it saves exactly that", async () => {
    const r = await open();
    await press("Netflix, $15.49/mo");
    expect(screen.getByLabelText("Service name").props.value).toBe("Netflix");
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("15.49");
    expect(screen.getByRole("radio", { name: "Currency USD" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByText("Suggested from the catalogue, in US dollars. Check it against your receipt.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Bill monthly" }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByRole("button", { name: "Category Entertainment" }).props.accessibilityState).toMatchObject({ selected: true });
    expect(unnamedControls(r.toJSON() as never)).toEqual([]);
    await press("Renews in 1 month");
    await press("Add subscription");
    expect(saved()).toHaveLength(1);
    expect(saved()[0]).toMatchObject({ name: "Netflix", serviceSlug: "netflix", category: "entertainment", price: { amountMinor: 1549, currency: "USD" }, billingCycle: "monthly", source: "manual" });
    expect(saved()[0].notes).toBeUndefined();
    expect(saved()[0].nextRenewalDate).toBe(`${dayMonthsFromToday(1)}T00:00:00.000Z`);
    expect(routerMock.back).toHaveBeenCalledTimes(1);
  });

  it("C01: no renewal date is chosen for the person. Nothing saves until they give one, and the form says so", async () => {
    await open();
    await press("Netflix, $15.49/mo");
    expect(screen.getByLabelText("Next renewal date").props.value).toBe("");
    expect(screen.queryByText(/in 30 days/)).toBeNull();
    expect(screen.getByText("Check your receipt for the next charge date. Zeno does not guess it.")).toBeTruthy();
    expect(screen.getByText("Still needed: the next renewal date.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add subscription" }).props.accessibilityState).toMatchObject({ disabled: true });
    await press("Add subscription");
    await press("Save subscription");
    expect(saved()).toEqual([]);
    // Choosing Annual does not conjure a date either.
    await press("Bill annual");
    expect(screen.getByLabelText("Next renewal date").props.value).toBe("");
    await press("Add subscription");
    expect(saved()).toEqual([]);
  });

  it("C01: today, tomorrow, a typed day months away and a year on are each one step", async () => {
    await open();
    await press("Netflix, $15.49/mo");
    await press("Renews today");
    expect(screen.getByLabelText("Next renewal date").props.value).toBe(dayFromToday(0));
    expect(screen.getByText(/· today$/)).toBeTruthy();
    await press("Renews tomorrow");
    expect(screen.getByLabelText("Next renewal date").props.value).toBe(dayFromToday(1));
    expect(screen.getByText(/· in 1 day$/)).toBeTruthy();
    await press("Renews in 1 year");
    expect(screen.getByLabelText("Next renewal date").props.value).toBe(dayMonthsFromToday(12));
    const months = dayMonthsFromToday(7);
    await type("Next renewal date", months);
    await press("Add subscription");
    expect(saved()[0].nextRenewalDate).toBe(`${months}T00:00:00.000Z`);
  });

  it("C01: the date field takes digits and puts the dashes in, so it can use the number pad", async () => {
    await open();
    await press("Netflix, $15.49/mo");
    const field = () => screen.getByLabelText("Next renewal date");
    expect(field().props.keyboardType).toBe("number-pad");
    const digits = dayMonthsFromToday(4).replace(/-/g, "");
    await type("Next renewal date", digits.slice(0, 5));
    expect(field().props.value).toBe(`${digits.slice(0, 4)}-${digits.slice(4, 5)}`);
    await type("Next renewal date", digits);
    expect(field().props.value).toBe(dayMonthsFromToday(4));
    await press("Add subscription");
    expect(saved()[0].nextRenewalDate).toBe(`${dayMonthsFromToday(4)}T00:00:00.000Z`);
  });

  it("C01: a date that has passed, or is not a real day, is refused with the reason", async () => {
    await open();
    await press("Netflix, $15.49/mo");
    await type("Next renewal date", dayFromToday(-1));
    expect(screen.getByText("That date has passed. Enter the next renewal.")).toBeTruthy();
    expect(screen.getByText("Still needed: a valid next renewal date.")).toBeTruthy();
    await press("Add subscription");
    await type("Next renewal date", "2031-02-30");
    expect(screen.getByText("Use a real date, like 2027-04-14.")).toBeTruthy();
    await press("Add subscription");
    expect(saved()).toEqual([]);
  });

  it("a search result with only an annual price fills the annual price and the annual cycle", async () => {
    await open();
    await type("Search services", "Speechify");
    await press("Speechify, $139.00/yr");
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("139.00");
    expect(screen.getByRole("button", { name: "Bill annual" }).props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByText("ai tools")).toBeTruthy();
  });

  // One service per catalog category (read from the catalog), each mapped to
  // the app's own category.
  it.each([
    ["Xbox Game Pass Ultimate", "$17.00/mo", "Entertainment"],
    ["Spotify Premium", "$10.00/mo", "Entertainment"],
    ["Adobe Creative Cloud", "$55.00/mo", "Productivity"],
    ["Peloton", "$44.00/mo", "Health"],
    ["YNAB", "$15.00/mo", "Finance"],
    ["Duolingo Plus", "$7.00/mo", "Education"],
    ["iCloud+", "$1.00/mo", "Developer tools"],
    ["NordPass", "$2.00/mo", "Developer tools"],
    ["Patreon", "$5.00/mo", "Other"]
  ])("%s (%s) is filed under %s", async (service, price, category) => {
    await open();
    await type("Search services", service);
    await press(`${service}, ${price}`);
    expect(screen.getByRole("button", { name: `Category ${category}` }).props.accessibilityState).toMatchObject({ selected: true });
  });

  it("F123: a custom service starts with NO amount, so nothing is saved at a price the user never typed", async () => {
    await open();
    await type("Search services", "Gym Club");
    await press("Add Gym Club as a custom service");
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("");
    await press("Renews in 1 month");
    expect(screen.getByText("Still needed: the amount in USD.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Add subscription" }).props.accessibilityState).toMatchObject({ disabled: true });
    await press("Add subscription");
    await press("Save subscription");
    expect(saved()).toEqual([]);
    await type("Amount in USD", "40");
    expect(screen.queryByText(/^Still needed/)).toBeNull();
    await press("Save subscription");
    expect(saved()[0]).toMatchObject({ name: "Gym Club", category: "other", price: { amountMinor: 4000, currency: "USD" } });
    expect(saved()[0].serviceSlug).toBeUndefined();
  });

  it("F123: changing to an unpriced catalog service does not keep the previous service's price", async () => {
    await open();
    await press("Netflix, $15.49/mo");
    await press("Change selected service");
    expect(screen.getByText("POPULAR RIGHT NOW")).toBeTruthy();
    await type("Search services", "Substack");
    await press("Substack, —");
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("");
  });

  it("F122: an amount parseFloat would misread cannot be saved; a good one is read exactly", async () => {
    await open();
    await press("Netflix, $15.49/mo");
    await press("Renews in 1 month");
    for (const text of ["1,99", "9.99.9", "1e3", "0", "0.00", "-4", "12.345"]) {
      await type("Amount in USD", text);
      expect(screen.getByRole("button", { name: "Add subscription" }).props.accessibilityState).toMatchObject({ disabled: true });
      await press("Add subscription");
    }
    expect(saved()).toEqual([]);
    await type("Amount in USD", "1.15"); // 1.15 * 100 is 114.99999999999999 in floating point
    await press("Add subscription");
    expect(saved()[0].price.amountMinor).toBe(115);
  });

  it("a name is required", async () => {
    await open();
    await press("Netflix, $15.49/mo");
    await press("Renews in 1 month");
    await type("Service name", "   ");
    expect(screen.getByText("New subscription")).toBeTruthy();
    // C01 review 03: detaching from Netflix also drops the $15.49 the catalogue filled in.
    expect(screen.getByText("Still needed: a name, the amount in USD.")).toBeTruthy();
    await press("Add subscription");
    expect(saved()).toEqual([]);
  });

  it("editing the name detaches the catalog match; the inline list can re-attach one or keep the name custom", async () => {
    await open();
    await press("Netflix, $15.49/mo");
    await press("Renews in 1 month");
    await type("Service name", "spot");
    expect(screen.getByText("Custom service")).toBeTruthy();
    await press("Use spot as a custom service");
    expect(screen.queryByLabelText("Service suggestions")).toBeTruthy(); // still custom: the list stays for the typed name
    await press("Spotify, $10.00/mo");
    expect(screen.getByLabelText("Service name").props.value).toBe("Spotify");
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("10.00");
    expect(screen.queryByLabelText("Service suggestions")).toBeNull();
    // C01 review 02: Spotify is a different plan from Netflix, so Netflix's date is not carried over.
    expect(screen.getByLabelText("Next renewal date").props.value).toBe("");
    await press("Add subscription");
    expect(saved()).toEqual([]);
    await press("Renews in 1 month");
    await press("Add subscription");
    expect(saved()[0]).toMatchObject({ name: "Spotify", serviceSlug: "spotify", price: { amountMinor: 1000 } });
  });

  it("billing, category, renewal date, a free trial and a note are all saved as chosen", async () => {
    await open();
    await press("Netflix, $15.49/mo");
    await press("Bill weekly");
    await press("Category Family");
    expect(screen.getByRole("button", { name: "Category Family" }).props.accessibilityState).toMatchObject({ selected: true });
    // The stepper appears once there is a date to step from.
    expect(screen.queryByRole("button", { name: "Renew later" })).toBeNull();
    await type("Next renewal date", dayFromToday(30));
    await press("Renew later");
    expect(screen.getByText(/· in 31 days$/)).toBeTruthy();
    await press("Renew earlier");
    await press("Renew earlier");
    expect(screen.getByText(/· in 29 days$/)).toBeTruthy();
    await press("Renews in 1 week");
    expect(screen.getByRole("button", { name: "Renews in 1 week" }).props.accessibilityState).toMatchObject({ selected: true });
    await type("Next renewal date", dayFromToday(14));
    expect(screen.getByRole("button", { name: "Renews in 1 week" }).props.accessibilityState).toMatchObject({ selected: false });
    await type("Notes", "  Shared with Sam  ");
    await press("Add subscription");
    expect(saved()[0]).toMatchObject({ billingCycle: "weekly", category: "family", notes: "Shared with Sam" });
    expect(daysAhead(saved()[0].nextRenewalDate)).toBe(14);
  });

  it("a free trial is saved as a 'trial' cycle ending on the chosen day", async () => {
    await open();
    await press("Netflix, $15.49/mo");
    expect(screen.queryByText("Trial ends")).toBeNull();
    await toggle("Free trial", true);
    expect(screen.getByText("Trial ends")).toBeTruthy();
    expect(screen.getByText("Choose the date above")).toBeTruthy();
    await press("Renews in 1 week");
    expect(screen.queryByText("Choose the date above")).toBeNull();
    await press("Add subscription");
    expect(saved()[0].billingCycle).toBe("trial");
    expect(daysAhead(saved()[0].nextRenewalDate)).toBe(7);
  });

  it("the renewal stepper stops at today", async () => {
    await open();
    await press("Netflix, $15.49/mo");
    await press("Renews tomorrow");
    expect(screen.getByText(/· in 1 day$/)).toBeTruthy();
    await press("Renew earlier");
    await press("Renew earlier");
    // F201: a renewal today says "today", not "in 0 days".
    expect(screen.getByText(/· today$/)).toBeTruthy();
    expect(screen.queryByText(/in 0 days/)).toBeNull();
    expect(screen.getByLabelText("Next renewal date").props.value).toBe(dayFromToday(0));
  });

  it("F120: reminders switched off here are off for the saved subscription", async () => {
    await open();
    await press("Netflix, $15.49/mo");
    await press("Renews in 1 month");
    await toggle("7-day reminder", false);
    await toggle("Charge day alert", false);
    expect(screen.getByRole("switch", { name: "7-day reminder" }).props.value).toBe(false);
    await press("Add subscription");
    expect(settings()[saved()[0].id]).toEqual({ sevenDay: false, threeDay: true, dayOf: false });
  });

  it("with every reminder left on, all three are kept", async () => {
    await open();
    await press("Netflix, $15.49/mo");
    await press("Renews in 1 month");
    await toggle("3-day reminder", false);
    await toggle("3-day reminder", true);
    await press("Add subscription");
    expect(settings()[saved()[0].id]).toEqual({ sevenDay: true, threeDay: true, dayOf: true });
  });
});

describe("C01: the amount is in the currency the person says, never a silent dollar", () => {
  const radio = async (name: string) => {
    await act(async () => { fireEvent.press(screen.getByRole("radio", { name })); });
  };
  const inIndia = () => fakeStorage.meta.set("fx.homeCurrency.v1", "INR");

  it("the handoff's case: home currency INR, a custom yearly gym plan for 499 is saved as INR 499 on the chosen date", async () => {
    inIndia();
    await open();
    await type("Search services", "Lumen Gym");
    await press("Add Lumen Gym as a custom service");
    expect(screen.getByRole("radio", { name: "Currency INR" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.queryByLabelText("Amount in dollars")).toBeNull();
    expect(screen.getByText("₹")).toBeTruthy();
    await type("Amount in INR", "499");
    await press("Bill annual");
    const day = dayMonthsFromToday(5);
    await type("Next renewal date", day);
    await press("Save subscription");
    expect(saved()).toHaveLength(1);
    expect(saved()[0]).toMatchObject({ name: "Lumen Gym", price: { amountMinor: 49_900, currency: "INR" }, billingCycle: "annual", nextRenewalDate: `${day}T00:00:00.000Z` });
  });

  it("under an INR home currency a catalogue pick is NOT filled with the dollar number; the dollar price is offered as dollars", async () => {
    inIndia();
    await open();
    await press("Netflix, $15.49/mo");
    expect(screen.getByLabelText("Amount in INR").props.value).toBe("");
    expect(screen.getByText(/The catalogue lists \$15\.49 a month, in US dollars\.\s+Enter what you pay in INR\./)).toBeTruthy();
    await press("Renews in 1 month");
    await press("Add subscription");
    expect(saved()).toEqual([]); // no amount was typed: 15.49 dollars is not ₹15.49
    await press("Use the catalogue price in USD");
    expect(screen.getByRole("radio", { name: "Currency USD" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("15.49");
    await press("Add subscription");
    expect(saved()[0].price).toEqual({ amountMinor: 1549, currency: "USD" });
  });

  it("$20 a month stays $20 under an INR home currency when the person picks USD first", async () => {
    inIndia();
    await open();
    await type("Search services", "Design Tool");
    await press("Add Design Tool as a custom service");
    await radio("Currency USD");
    await type("Amount in USD", "20");
    await press("Renews in 1 month");
    await press("Save subscription");
    expect(saved()[0].price).toEqual({ amountMinor: 2000, currency: "USD" });
  });

  it("changing the currency after typing never converts or relabels on its own: it asks, and waits", async () => {
    await open();
    await type("Search services", "Gym Club");
    await press("Add Gym Club as a custom service");
    await type("Amount in USD", "499");
    await press("Renews in 1 month");
    await radio("Currency INR");
    expect(screen.getByLabelText("Amount in INR").props.value).toBe("499"); // untouched
    expect(screen.getByText("You changed the currency to INR. Zeno does not convert amounts. Is 499 what you pay in INR?")).toBeTruthy();
    expect(screen.getByText("Still needed: your check of the amount in INR.")).toBeTruthy();
    await press("Save subscription");
    expect(saved()).toEqual([]);
    await press("Yes, the amount is in INR");
    expect(screen.queryByText(/You changed the currency/)).toBeNull();
    await press("Save subscription");
    expect(saved()[0].price).toEqual({ amountMinor: 49_900, currency: "INR" });
  });

  it("typing the real amount after a currency change is the other way to answer", async () => {
    await open();
    await type("Search services", "Gym Club");
    await press("Add Gym Club as a custom service");
    await type("Amount in USD", "6");
    await press("Renews in 1 month");
    await radio("Currency INR");
    expect(screen.getByText(/You changed the currency to INR/)).toBeTruthy();
    await type("Amount in INR", "499");
    expect(screen.queryByText(/You changed the currency/)).toBeNull();
    await press("Save subscription");
    expect(saved()[0].price).toEqual({ amountMinor: 49_900, currency: "INR" });
  });

  it("a currency the person chose survives going back to pick a different service", async () => {
    await open();
    await type("Search services", "Gym Club");
    await press("Add Gym Club as a custom service");
    await radio("Currency GBP");
    await press("Change selected service");
    await type("Search services", "Netflix");
    await press("Netflix, $15.49/mo");
    expect(screen.getByRole("radio", { name: "Currency GBP" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByLabelText("Amount in GBP").props.value).toBe("");
    expect(screen.getByText(/Enter what you pay in GBP\./)).toBeTruthy();
  });

  it("with no amount typed, changing the currency asks nothing", async () => {
    await open();
    await type("Search services", "Gym Club");
    await press("Add Gym Club as a custom service");
    await radio("Currency EUR");
    expect(screen.queryByText(/You changed the currency/)).toBeNull();
    await radio("Currency EUR"); // the same one again: nothing happens
    expect(screen.getByRole("radio", { name: "Currency EUR" }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it("the confirm button says the amount even when it is not yet a valid price", async () => {
    await open();
    await type("Search services", "Gym Club");
    await press("Add Gym Club as a custom service");
    await type("Amount in USD", "4,99");
    await radio("Currency INR");
    expect(screen.getByText("Yes, 4,99 INR")).toBeTruthy();
  });

  it("an annual-only catalogue price is described as yearly", async () => {
    inIndia();
    await open();
    await type("Search services", "Speechify");
    await press("Speechify, $139.00/yr");
    expect(screen.getByText(/The catalogue lists \$139\.00 a year, in US dollars\./)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Bill annual" }).props.accessibilityState).toMatchObject({ selected: true });
    await press("Use the catalogue price in USD");
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("139.00");
  });
});

describe("C01 review: a different service starts a fresh draft; the same one keeps it", () => {
  const radio = async (name: string) => {
    await act(async () => { fireEvent.press(screen.getByRole("radio", { name })); });
  };
  const dateValue = () => screen.getByLabelText("Next renewal date").props.value as string;
  const trialOn = () => screen.getByRole("switch", { name: "Free trial" }).props.value as boolean;
  /** Netflix, with tomorrow, a free trial and a note entered for it. */
  const netflixDraft = async () => {
    await press("Netflix, $15.49/mo");
    await press("Renews tomorrow");
    await toggle("Free trial", true);
    await type("Notes", "Netflix only");
  };

  it("01: Netflix's amount, trial, date and note never reach a custom gym; nothing saves until the gym's own terms are given", async () => {
    fakeStorage.meta.set("fx.homeCurrency.v1", "INR");
    await open();
    await netflixDraft();
    await press("Use the catalogue price in USD"); // the person picks dollars themselves
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("15.49");
    await press("Change selected service");
    await type("Search services", "Lumen Gym");
    await press("Add Lumen Gym as a custom service");
    // The person chose USD themselves, so that stays; nothing else does.
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("");
    expect(trialOn()).toBe(false);
    expect(dateValue()).toBe("");
    expect(screen.getByLabelText("Notes").props.value).toBe("");
    await press("Add subscription");
    expect(saved()).toEqual([]);

    await radio("Currency INR");
    await type("Amount in INR", "499");
    await press("Bill annual");
    await type("Next renewal date", dayFromToday(40));
    await press("Add subscription");
    expect(saved()).toHaveLength(1);
    expect(saved()[0]).toMatchObject({ name: "Lumen Gym", price: { amountMinor: 49900, currency: "INR" }, billingCycle: "annual" });
    expect(saved()[0].serviceSlug).toBeUndefined();
    expect(saved()[0].notes).toBeUndefined();
    expect(daysAhead(saved()[0].nextRenewalDate)).toBe(40);
  });

  it("01 reversed: a custom entry's typed amount, date and note never reach a catalogue pick", async () => {
    await open();
    await type("Search services", "Lumen Gym");
    await press("Add Lumen Gym as a custom service");
    await type("Amount in USD", "40");
    await press("Renews tomorrow");
    await type("Notes", "Gym only");
    await press("Change selected service");
    await type("Search services", "Netflix");
    await press("Netflix, $15.49/mo");
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("15.49"); // Netflix's own catalogue price
    expect(dateValue()).toBe("");
    expect(screen.getByLabelText("Notes").props.value).toBe("");
  });

  it("going back and returning to the SAME service keeps everything entered", async () => {
    await open();
    await netflixDraft();
    await type("Amount in USD", "12.99");
    await press("Change selected service");
    await type("Search services", "Netflix");
    await press("Netflix, $15.49/mo");
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("12.99");
    expect(dateValue()).toBe(dayFromToday(1));
    expect(trialOn()).toBe(true);
    expect(screen.getByLabelText("Notes").props.value).toBe("Netflix only");

    // The same holds for a custom name, whatever its case.
    await press("Change selected service");
    await type("Search services", "Lumen Gym");
    await press("Add Lumen Gym as a custom service");
    await type("Amount in USD", "40");
    await press("Change selected service");
    await type("Search services", "lumen gym");
    await press("Add lumen gym as a custom service");
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("40");
  });

  it("02: switching catalogue services clears the date, priced to priced and priced to unpriced", async () => {
    await open();
    await netflixDraft();
    await press("Change selected service");
    await type("Search services", "Spotify");
    await press("Spotify, $10.00/mo");
    expect(dateValue()).toBe("");
    expect(screen.getByText(/Still needed: the next renewal date\./)).toBeTruthy();
    await press("Add subscription");
    expect(saved()).toEqual([]);

    await press("Renews tomorrow");
    await press("Change selected service");
    await type("Search services", "Substack");
    await press("Substack, —");
    await type("Amount in USD", "10");
    expect(dateValue()).toBe("");
    await press("Add subscription");
    expect(saved()).toEqual([]);
  });

  it("03: renaming away from a catalogue service drops its dollar offer, under INR", async () => {
    fakeStorage.meta.set("fx.homeCurrency.v1", "INR");
    await open();
    await press("Netflix, $15.49/mo");
    expect(screen.getByRole("button", { name: "Use the catalogue price in USD" })).toBeTruthy();
    await type("Service name", "Lumen Gym");
    expect(screen.queryByRole("button", { name: "Use the catalogue price in USD" })).toBeNull();
    expect(screen.queryByText(/The catalogue lists/)).toBeNull();
    await press("Renews tomorrow");
    await press("Add subscription");
    expect(saved()).toEqual([]); // no stale $15.49 to save
  });

  it("03: a price taken from the catalogue goes with the rename; a price the person typed stays", async () => {
    fakeStorage.meta.set("fx.homeCurrency.v1", "INR");
    await open();
    await press("Netflix, $15.49/mo");
    await press("Use the catalogue price in USD");
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("15.49");
    await type("Service name", "Lumen Gym");
    expect(screen.getByLabelText("Amount in USD").props.value).toBe("");

    await press("Change selected service");
    await type("Search services", "Netflix");
    await press("Netflix, $15.49/mo");
    await radio("Currency INR");
    await type("Amount in INR", "649");
    await type("Service name", "Netflix Premium"); // a spelling-level change
    expect(screen.getByLabelText("Amount in INR").props.value).toBe("649");
  });

  it("03: re-attaching a different catalogue service shows only that service's offer", async () => {
    fakeStorage.meta.set("fx.homeCurrency.v1", "INR");
    await open();
    await press("Netflix, $15.49/mo");
    await type("Service name", "spot");
    await press("Spotify, $10.00/mo");
    expect(screen.getByText(/The catalogue lists \$10\.00 a month, in US dollars\./)).toBeTruthy();
    expect(screen.queryByText(/\$15\.49/)).toBeNull();
  });
});

describe("add, the free plan's 10", () => {
  it("at 10 tracked on the free plan, Save goes to Pro and adds nothing", async () => {
    resetFakes({ rows: Array.from({ length: 10 }, (_, i) => sub(i)) });
    await open();
    await press("Netflix, $15.49/mo");
    await press("Renews in 1 month");
    await press("Add subscription");
    expect(routerMock.push).toHaveBeenCalledWith("/paywall");
    expect(saved()).toHaveLength(10);
  });

  it("a cancelled subscription does not count toward the 10", async () => {
    resetFakes({ rows: Array.from({ length: 10 }, (_, i) => sub(i, i === 0 ? { status: "cancelled" } : {})) });
    await open();
    await press("Netflix, $15.49/mo");
    await press("Renews in 1 month");
    await press("Add subscription");
    expect(routerMock.push).not.toHaveBeenCalled();
    expect(saved()).toHaveLength(11);
  });

  it("Pro has no ceiling", async () => {
    useAuthStore.setState({ plan: "pro" });
    resetFakes({ rows: Array.from({ length: 10 }, (_, i) => sub(i)) });
    await open();
    await press("Netflix, $15.49/mo");
    await press("Renews in 1 month");
    await press("Add subscription");
    expect(saved()).toHaveLength(11);
  });
});

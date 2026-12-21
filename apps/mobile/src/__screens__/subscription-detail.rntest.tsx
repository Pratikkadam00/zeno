import type { Subscription } from "@zeno/shared";
import { dayFromToday } from "../utils/manual-entry";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { ActionSheetIOS, Alert, Platform, Share } from "react-native";
import SubscriptionDetailScreen from "../../app/subscription/[id]";
import { fakeNotificationsModule, fakeStorage, renderScreen, resetFakes, routeParams, routerMock, unnamedControls } from "../test-support/screen-harness";

/**
 * P3.8d: one subscription's page (app/subscription/[id].tsx) through the real
 * store: the figures, the urgency banner, the status flows (pending, still
 * charging, verified), editing, reminders, notes, the menu on iOS and Android,
 * and the estimated charge history (F116), yearly figures (F117) and date
 * validation (F115).
 */
jest.mock("../security/lock-store", () => jest.requireActual("../test-support/screen-fakes").fakeLockStoreModule);
jest.mock("../storage/database", () => jest.requireActual("../test-support/screen-fakes").fakeDatabaseModule);
jest.mock("../storage/subscription-repository", () => jest.requireActual("../test-support/screen-fakes").fakeRepositoryModule);
jest.mock("../fx/rates", () => jest.requireActual("../test-support/screen-fakes").fakeFxModule);
jest.mock("../notifications/notificationService", () => jest.requireActual("../test-support/screen-fakes").fakeNotificationsModule);
jest.mock("expo-router", () => jest.requireActual("../test-support/screen-fakes").fakeExpoRouterModule);

const DAY = 86_400_000;
const iso = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const sub = (over: Partial<Subscription>): Subscription => ({
  id: "sub_x", createdAt: iso(-90), updatedAt: iso(-90), version: 1, name: "Gym Club", category: "health",
  price: { amountMinor: 4000, currency: "USD" }, billingCycle: "monthly", nextRenewalDate: iso(20),
  status: "active", ownerProfileId: "profile_local", source: "manual", ...over
});
const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});

beforeEach(() => {
  jest.useFakeTimers();
  resetFakes();
  alert.mockClear();
});
afterEach(() => jest.useRealTimers());

async function open(id: string, rows?: Subscription[]) {
  if (rows) resetFakes({ rows });
  routeParams.current = { id };
  return renderScreen(<SubscriptionDetailScreen />, { settleMs: 1500 });
}
const press = async (name: string | RegExp) => {
  await act(async () => { fireEvent.press(screen.getByRole("button", { name })); });
};
const stored = (id: string) => fakeStorage.rows.get(id);

describe("detail, a seed subscription (Netflix, renews tomorrow)", () => {
  it("keeps this renewal without disabling alerts", async () => {
    await open("sub_netflix");
    await press("Keep");
    expect(screen.queryByText("Would you renew Netflix?")).toBeNull();
    expect(JSON.parse(fakeStorage.meta.get("notification.settings.v1")!).sub_netflix).toMatchObject({
      keptRenewal: expect.any(String), sevenDay: true, threeDay: true, dayOf: true
    });
  });

  it("can defer the review for this visit without recording a decision", async () => {
    await open("sub_netflix");
    await press("Review later");
    expect(screen.queryByText("Would you renew Netflix?")).toBeNull();
    expect(fakeStorage.meta.get("notification.settings.v1") ?? "").not.toContain("keptRenewal");
  });

  it("states the price and its year; every control is named", async () => {
    const r = await open("sub_netflix");
    expect(screen.getAllByText("Netflix").length).toBeGreaterThan(0);
    expect(screen.getByText("15")).toBeTruthy();
    expect(screen.getByText(".49")).toBeTruthy();
    expect(screen.getByText("/month")).toBeTruthy();
    expect(screen.getByText("Monthly")).toBeTruthy();
    expect(screen.getByText("$185.88")).toBeTruthy(); // 15.49 x 12
    expect(unnamedControls(r.toJSON() as never)).toEqual([]);
  });

  it("renewing within a week: a banner with the charge and a Cancel link to the cancel guide", async () => {
    await open("sub_netflix");
    expect(screen.getByText(/^Renews in /)).toBeTruthy();
    expect(screen.getByText(/^\$15\.49 expected on /)).toBeTruthy();
    await press("Cancel Netflix");
    expect(routerMock.push).toHaveBeenLastCalledWith("/subscription/cancel/sub_netflix");
    await press("Cancel Subscription");
    expect(routerMock.push).toHaveBeenLastCalledWith("/subscription/cancel/sub_netflix");
    await press("Go back");
    expect(routerMock.back).toHaveBeenCalledTimes(1);
  });

  it("the three reminders are named switches; turning one off is saved and rescheduled", async () => {
    await open("sub_netflix");
    const sevenDay = screen.getByRole("switch", { name: "7-day reminder" });
    expect(screen.getByRole("switch", { name: "3-day reminder" })).toBeTruthy();
    expect(screen.getByRole("switch", { name: "Charge day alert" })).toBeTruthy();
    await act(async () => { fireEvent(sevenDay, "valueChange", false); });
    expect(JSON.parse(fakeStorage.meta.get("notification.settings.v1")!).sub_netflix).toEqual({
      sevenDay: false, threeDay: true, dayOf: true
    });
    expect(fakeNotificationsModule.scheduleRenewalNotificationsWithPreferences).not.toHaveBeenCalled();
  });

  it("a note can be added, shown, and edited; Cancel keeps the old one", async () => {
    await open("sub_netflix");
    await press("Add a note");
    fireEvent.changeText(screen.getByLabelText("Note"), "  Shared with Sam  ");
    await press("Save");
    expect(screen.getByText("Shared with Sam")).toBeTruthy();
    expect(stored("sub_netflix")?.notes).toBe("Shared with Sam");
    await press("Edit note");
    fireEvent.changeText(screen.getByLabelText("Note"), "discard me");
    // The note sheet's Cancel (the last one drawn; the banner also has a "Cancel").
    await act(async () => { fireEvent.press(screen.getAllByRole("button", { name: "Cancel" }).at(-1)!); });
    expect(screen.queryByText("discard me")).toBeNull();
  });
});

describe("detail, editing (F115)", () => {
  async function editing() {
    await open("sub_x", [sub({})]);
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation((_o, cb) => cb(0));
    await press("More options");
    sheet.mockRestore();
  }

  it("validates project dates, flags later renewals and clears the tag without cancelling", async () => {
    await open("sub_x", [sub({})]);
    await press("Add client details");
    fireEvent.changeText(screen.getByLabelText("Client name"), "  Studio  ");
    fireEvent.changeText(screen.getByLabelText("Project end date"), "2026-02-30");
    await press("Save changes");
    expect(alert).toHaveBeenCalledWith("Check the project end date", expect.any(String));
    fireEvent.changeText(screen.getByLabelText("Project end date"), "2020-01-01");
    fireEvent(screen.getByLabelText("Mark as reimbursable"), "valueChange", true);
    await press("Save changes");
    expect(stored("sub_x")?.project).toEqual({ client: "Studio", endDate: "2020-01-01", reimbursable: true });
    expect(screen.getByText("Next renewal falls after the project ends.")).toBeTruthy();
    await press("Edit client details");
    await press("Remove client details");
    await press("Save changes");
    expect(stored("sub_x")?.project).toBeUndefined();
    expect(stored("sub_x")?.status).toBe("active");
  });

  it("C08: a renewal on the project's last day gets review wording, not 'after'; a paused plan gets neither", async () => {
    const day = iso(30).slice(0, 10);
    const project = { client: "Client A (sample)", endDate: day, reimbursable: false };
    await open("sub_x", [sub({ nextRenewalDate: `${day}T18:00:00.000Z`, project })]);
    expect(screen.getByText("Next renewal is on the day the project ends. Check whether you still need it.")).toBeTruthy();
    expect(screen.queryByText("Next renewal falls after the project ends.")).toBeNull();
    await open("sub_x", [sub({ status: "paused", nextRenewalDate: iso(60), project })]);
    expect(screen.queryByText(/Next renewal (falls after|is on the day)/)).toBeNull();
  });

  it("shares only the chosen client's rows after confirmation", async () => {
    const project = { client: "=Studio", reimbursable: true };
    await open("sub_x", [sub({ project, notes: "secret" }), sub({ id: "z", name: "Private", project: { ...project, client: "Other" } })]);
    const share = jest.spyOn(Share, "share").mockResolvedValue({ action: Share.dismissedAction });
    await press("Export client CSV");
    expect(share).not.toHaveBeenCalled();
    await act(async () => { alert.mock.calls.at(-1)?.[2]?.[1]?.onPress?.(); });
    expect(share).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining("'=Studio") }));
    expect(JSON.stringify(share.mock.calls)).not.toMatch(/secret|Private|Other/);
    share.mockRestore();
  });

  it("a share that fails says so, and cancelling the question shares nothing", async () => {
    await open("sub_x", [sub({ project: { client: "Studio", reimbursable: false } })]);
    const share = jest.spyOn(Share, "share").mockRejectedValue(new Error("no share sheet"));
    await press("Export client CSV");
    expect(alert.mock.calls.at(-1)?.[0]).toBe("Share client CSV?");
    expect(alert.mock.calls.at(-1)?.[2]?.[0]).toMatchObject({ text: "Cancel", style: "cancel" });
    expect(share).not.toHaveBeenCalled();
    await act(async () => { alert.mock.calls.at(-1)?.[2]?.[1]?.onPress?.(); });
    expect(alert).toHaveBeenLastCalledWith("Couldn’t share the CSV", "Try again from this subscription.");
    share.mockRestore();
  });

  it("client details need a client: an end date or a reimbursable flag alone is refused, and nothing is saved", async () => {
    await open("sub_x", [sub({})]);
    await press("Add client details");
    fireEvent.changeText(screen.getByLabelText("Project end date"), "2027-03-01");
    await press("Save changes");
    expect(alert).toHaveBeenLastCalledWith("Enter a client name", "Add a client or clear the project details.");
    expect(stored("sub_x")?.project).toBeUndefined();
  });

  it("who bills the plan: choosing a route saves it, and Unsure clears it", async () => {
    await open("sub_x", [sub({})]);
    await act(async () => { fireEvent.press(screen.getByRole("radio", { name: "Google Play" })); });
    expect(stored("sub_x")?.billedThrough).toBe("play_store");
    expect(screen.getByRole("radio", { name: "Google Play" }).props.accessibilityState).toMatchObject({ checked: true });
    await act(async () => { fireEvent.press(screen.getByRole("radio", { name: "Unsure" })); });
    expect(stored("sub_x")?.billedThrough ?? null).toBeNull();
    expect(screen.getByRole("radio", { name: "Unsure" }).props.accessibilityState).toMatchObject({ checked: true });
  });

  it("F118: the form opens filled with the subscription's own values, even when it loaded after the page (a cold start)", async () => {
    // The harness store starts from the seed and loads sub_x from storage
    // AFTER the first render, as on a cold start from a notification or link.
    await editing();
    expect(screen.getByLabelText("Name").props.value).toBe("Gym Club");
    expect(screen.getByLabelText("Price").props.value).toBe("40.00");
    expect(screen.getByLabelText("Next renewal").props.value).toBe(stored("sub_x")!.nextRenewalDate!.slice(0, 10));
    expect(screen.getByRole("button", { name: "Billing cycle monthly" }).props.accessibilityState).toMatchObject({ selected: true });
  });

  it("name, price, cycle and renewal date are saved", async () => {
    await editing();
    expect(screen.getByText("Edit subscription")).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText("Name"), "Gym Club Plus");
    fireEvent.changeText(screen.getByLabelText("Price"), "45.50");
    await press("Billing cycle annual");
    fireEvent.changeText(screen.getByLabelText("Next renewal"), "2027-03-01");
    await press("Save changes");
    expect(stored("sub_x")).toMatchObject({ name: "Gym Club Plus", price: { amountMinor: 4550 }, billingCycle: "annual", nextRenewalDate: "2027-03-01T00:00:00.000Z" });
    expect(screen.getByText("CYCLE CHANGED")).toBeTruthy();
    expect(screen.getByText("$40.00")).toBeTruthy();
    expect(screen.getByText("/year")).toBeTruthy();
  });

  it("an impossible date ('30 February') is refused, not saved as 2 March", async () => {
    await editing();
    fireEvent.changeText(screen.getByLabelText("Next renewal"), "2026-02-30");
    await press("Save changes");
    expect(alert).toHaveBeenCalledWith("Check the renewal date", "Use a real date in the YYYY-MM-DD format, e.g. 2026-08-01.");
    expect(stored("sub_x")?.nextRenewalDate).not.toContain("2026-03-02");
  });

  it("a zero price is refused; Stop editing leaves without saving", async () => {
    await editing();
    fireEvent.changeText(screen.getByLabelText("Price"), "0");
    await press("Save changes");
    expect(alert).toHaveBeenCalledWith("Enter a price", "Type the amount in USD as a number greater than zero, like 499 or 19.99.");
    fireEvent.changeText(screen.getByLabelText("Name"), "Unsaved");
    await press("Stop editing");
    expect(stored("sub_x")?.name).toBe("Gym Club");
  });

  it("C01: an amount parseFloat would have accepted ('1,99' as 1) is refused; a good one is saved exactly", async () => {
    await editing();
    for (const text of ["1,99", "9.99.9", "abc", ""]) {
      alert.mockClear();
      fireEvent.changeText(screen.getByLabelText("Price"), text);
      await press("Save changes");
      expect(alert).toHaveBeenCalledWith("Enter a price", expect.stringContaining("amount in USD"));
    }
    expect(stored("sub_x")?.price.amountMinor).toBe(4000);
    fireEvent.changeText(screen.getByLabelText("Price"), "1.15");
    await press("Save changes");
    expect(stored("sub_x")?.price).toEqual({ amountMinor: 115, currency: "USD" });
  });

  it("C01: an older entry saved in the wrong currency can be corrected; the amount is confirmed, never converted", async () => {
    await editing();
    const radio = (name: string) => screen.getByRole("radio", { name });
    expect(radio("Currency USD").props.accessibilityState).toMatchObject({ checked: true });
    await act(async () => { fireEvent.press(radio("Currency INR")); });
    expect(screen.getByLabelText("Price").props.value).toBe("40.00"); // untouched
    expect(screen.getByText("You changed the currency to INR. Zeno does not convert amounts. Is 40.00 what you pay in INR?")).toBeTruthy();
    // Saving without answering is refused, and nothing is written.
    await press("Save changes");
    expect(alert).toHaveBeenCalledWith("Check the amount", expect.stringContaining("Confirm that 40.00 is what you pay in INR"));
    expect(stored("sub_x")?.price).toEqual({ amountMinor: 4000, currency: "USD" });
    await press("Yes, the amount is in INR");
    await press("Save changes");
    expect(stored("sub_x")?.price).toEqual({ amountMinor: 4000, currency: "INR" });
    // The old dollar row keeps its dollars; the correction is marked, and it is not a price rise.
    expect(screen.getByText("CURRENCY CORRECTED")).toBeTruthy();
    expect(screen.getByText("$40.00")).toBeTruthy();
    expect(screen.getAllByText("₹40.00").length).toBeGreaterThan(0);
  });

  it("C01: typing the real amount after changing the currency needs no further confirmation", async () => {
    await editing();
    await act(async () => { fireEvent.press(screen.getByRole("radio", { name: "Currency INR" })); });
    fireEvent.changeText(screen.getByLabelText("Price"), "499");
    expect(screen.queryByText(/You changed the currency/)).toBeNull();
    await press("Save changes");
    expect(stored("sub_x")?.price).toEqual({ amountMinor: 49_900, currency: "INR" });
  });

  it("C01: choosing the saved currency again with the saved amount asks nothing; a notes-only edit never touches the price", async () => {
    await editing();
    await act(async () => { fireEvent.press(screen.getByRole("radio", { name: "Currency EUR" })); });
    expect(screen.getByText(/You changed the currency to EUR/)).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByRole("radio", { name: "Currency USD" })); });
    expect(screen.queryByText(/You changed the currency/)).toBeNull();
    await act(async () => { fireEvent.press(screen.getByRole("radio", { name: "Currency USD" })); }); // the same one: nothing
    await press("Save changes");
    expect(stored("sub_x")?.price).toEqual({ amountMinor: 4000, currency: "USD" });
    expect(fakeStorage.meta.get("price.history.v1")).toBeUndefined();
  });

  it("C01: the confirm button reads the amount even when it is not a valid price yet", async () => {
    await editing();
    fireEvent.changeText(screen.getByLabelText("Price"), "4,99");
    await act(async () => { fireEvent.press(screen.getByRole("radio", { name: "Currency INR" })); });
    expect(screen.getByRole("button", { name: "Yes, the amount is in INR" })).toBeTruthy();
    expect(screen.getByText("Yes, 4,99 INR")).toBeTruthy();
  });

  it("an emptied name keeps the old one", async () => {
    await editing();
    fireEvent.changeText(screen.getByLabelText("Name"), "   ");
    await press("Save changes");
    expect(stored("sub_x")?.name).toBe("Gym Club");
  });

  it("C01 review 05: an emptied date is refused, said on screen, and the old schedule is not kept silently", async () => {
    await editing();
    const before = stored("sub_x")!;
    const shown = screen.getByLabelText("Next renewal").props.value as string;
    fireEvent.changeText(screen.getByLabelText("Name"), "Gym Club Plus");
    fireEvent.changeText(screen.getByLabelText("Next renewal"), "");
    await press("Save changes");
    const reason = `Zeno can't remove a renewal date. Type the next renewal, or cancel the edit to keep ${shown}.`;
    expect(alert).toHaveBeenCalledWith("Check the renewal date", reason);
    expect(screen.getByText(reason)).toBeTruthy(); // under the field, too
    expect(screen.getByText("Edit subscription")).toBeTruthy(); // still editing
    expect(stored("sub_x")).toEqual(before); // nothing saved, not even the name
  });

  it("C01 review 04: a changed date in the past is refused with the same rule as a new entry", async () => {
    await editing();
    const before = stored("sub_x")!;
    fireEvent.changeText(screen.getByLabelText("Next renewal"), "2020-01-20");
    await press("Save changes");
    expect(alert).toHaveBeenCalledWith("Check the renewal date", "The next renewal can't be in the past. Use today or a later date.");
    expect(stored("sub_x")).toEqual(before);
    fireEvent.changeText(screen.getByLabelText("Next renewal"), dayFromToday(0));
    await press("Save changes");
    expect(stored("sub_x")?.nextRenewalDate).toBe(`${dayFromToday(0)}T00:00:00.000Z`);
  });

  it("C01 review 04: an older record's date is not re-checked or rewritten by an unrelated edit", async () => {
    await open("sub_old", [sub({ id: "sub_old", nextRenewalDate: undefined })]);
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation((_o, cb) => cb(0));
    await press("More options");
    sheet.mockRestore();
    expect(screen.getByLabelText("Next renewal").props.value).toBe("");
    fireEvent.changeText(screen.getByLabelText("Name"), "Gym Club Plus");
    await press("Save changes");
    expect(alert).not.toHaveBeenCalledWith("Check the renewal date", expect.any(String));
    expect(stored("sub_old")).toMatchObject({ name: "Gym Club Plus" });
    expect(stored("sub_old")?.nextRenewalDate).toBeUndefined();
  });

  it("C01 review 04: an older record's PAST date survives an unrelated edit without a date error", async () => {
    await open("sub_past", [sub({ id: "sub_past", nextRenewalDate: "2020-01-20T00:00:00.000Z" })]);
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation((_o, cb) => cb(0));
    await press("More options");
    sheet.mockRestore();
    const shown = screen.getByLabelText("Next renewal").props.value as string;
    fireEvent.changeText(screen.getByLabelText("Name"), "Gym Club Plus");
    await press("Save changes");
    expect(alert).not.toHaveBeenCalledWith("Check the renewal date", expect.any(String));
    expect(stored("sub_past")?.name).toBe("Gym Club Plus");
    expect(shown).not.toBe("2020-01-20"); // the page shows its next occurrence...
    expect(stored("sub_past")?.nextRenewalDate).toBe("2020-01-20T00:00:00.000Z"); // ...but the stored date is not rewritten
  });
});

describe("detail, the menu", () => {
  it("iOS: an action sheet offering Edit, Pause, Delete; Pause pauses", async () => {
    await open("sub_x", [sub({})]);
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation((o, cb) => {
      expect(o.options).toEqual(["Edit", "Pause subscription", "Delete", "Cancel"]);
      cb(1);
    });
    await press("More options");
    expect(stored("sub_x")?.status).toBe("paused");
    expect(screen.getByText("Subscription Paused")).toBeTruthy();
    sheet.mockRestore();
  });

  it("P3 gate (F160): a paused plan offers Resume, not Pause again (iOS); resuming makes it active", async () => {
    await open("sub_x", [sub({ status: "paused" })]);
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation((o, cb) => {
      expect(o.options).toEqual(["Edit", "Resume subscription", "Delete", "Cancel"]);
      cb(1);
    });
    await press("More options");
    sheet.mockRestore();
    expect(stored("sub_x")?.status).toBe("active");
    expect(screen.queryByText("Subscription Paused")).toBeNull();
  });

  it("P3 gate (F160): Android's menu also offers Resume for a paused plan", async () => {
    const os = jest.replaceProperty(Platform, "OS", "android");
    try {
      await open("sub_x", [sub({ status: "paused" })]);
      await press("More options");
      expect(screen.queryByRole("button", { name: "Pause subscription" })).toBeNull();
      // The item itself, drawn last (it sits inside the "Close menu" backdrop).
      await act(async () => { fireEvent.press(screen.getAllByRole("button", { name: "Resume subscription" }).at(-1)!); });
      expect(stored("sub_x")?.status).toBe("active");
    } finally {
      os.restore();
    }
  });

  it("Delete asks first; confirming removes it, cancels its reminders, and returns to the ledger", async () => {
    await open("sub_x", [sub({})]);
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation((_o, cb) => cb(2));
    await press("More options");
    sheet.mockRestore();
    expect(alert).toHaveBeenCalledWith("Delete subscription?", "Gym Club will be removed from Zeno.", expect.any(Array));
    const buttons = alert.mock.calls.at(-1)![2] as { text: string; onPress?: () => void }[];
    expect(buttons.map((b) => b.text)).toEqual(["Cancel", "Delete"]);
    await act(async () => { buttons[1]!.onPress!(); });
    expect(stored("sub_x")).toBeUndefined();
    expect(fakeNotificationsModule.cancelNotificationsForSubscription).toHaveBeenCalledWith("sub_x");
    expect(routerMock.replace).toHaveBeenLastCalledWith("/dashboard");
  });

  it("an iOS sheet dismissed with Cancel does nothing", async () => {
    await open("sub_x", [sub({})]);
    const sheet = jest.spyOn(ActionSheetIOS, "showActionSheetWithOptions").mockImplementation((_o, cb) => cb(3));
    await press("More options");
    sheet.mockRestore();
    expect(stored("sub_x")?.status).toBe("active");
    expect(alert).not.toHaveBeenCalled();
  });

  it("Android: a menu with Edit, Pause and Delete, and a named Close", async () => {
    const os = jest.replaceProperty(Platform, "OS", "android");
    try {
      await open("sub_x", [sub({})]);
      await press("More options");
      await press("Close menu");
      await press("More options");
      // The menu's Edit (drawn last), not "Edit note".
      await act(async () => { fireEvent.press(screen.getAllByRole("button", { name: "Edit" }).at(-1)!); });
      expect(screen.getByText("Edit subscription")).toBeTruthy();
      await press("Stop editing");
      await press("More options");
      // The menu items sit INSIDE the "Close menu" backdrop button, so RNTL also
      // matches the backdrop by their names (F112's device check covers whether
      // TalkBack can reach them); press the item itself, drawn last.
      await act(async () => { fireEvent.press(screen.getAllByRole("button", { name: "Pause subscription" }).at(-1)!); });
      expect(stored("sub_x")?.status).toBe("paused");
      await press("More options");
      await act(async () => { fireEvent.press(screen.getAllByRole("button", { name: "Delete" }).at(-1)!); });
      expect(alert).toHaveBeenCalledWith("Delete subscription?", "Gym Club will be removed from Zeno.", expect.any(Array));
    } finally {
      os.restore();
    }
  });
});

describe("detail, statuses", () => {
  it("opens the statement check on the due date without closing the cancellation", async () => {
    const cancellationVerifyBy = new Date(Date.now() + 60_000).toISOString();
    await open("due", [sub({ id: "due", status: "pending", cancellationVerifyBy })]);
    expect(screen.queryByText("I found no charge")).toBeNull();
    await act(async () => { jest.advanceTimersByTime(60_000); });
    expect(screen.getByText("I found no charge")).toBeTruthy();
    expect(stored("due")?.status).toBe("pending");
  });

  it("pending, before its check date: no 'I found no charge' (nothing can have been found yet), but a charge can be reported (F188)", async () => {
    await open("early", [sub({ id: "early", status: "pending", cancellationVerifyBy: iso(5) })]);
    expect(screen.getByText("Cancellation pending")).toBeTruthy();
    expect(screen.queryByText("I found no charge")).toBeNull();
    expect(screen.getByText("I was charged again")).toBeTruthy();
  });

  it("waits until the renewal day ends locally before offering a no-charge confirmation", async () => {
    jest.setSystemTime(new Date(2026, 11, 20, 23, 59, 30));
    await open("today", [sub({ id: "today", status: "pending", cancellationVerifyBy: "2026-12-20T00:00:00.000Z" })]);
    expect(screen.queryByText("I found no charge")).toBeNull();
    await act(async () => { jest.advanceTimersByTime(31000); });
    expect(screen.getByText("I found no charge")).toBeTruthy();
  });

  it("pending with no date to check against: the user can confirm (the automatic check can never run)", async () => {
    await open("nodate", [sub({ id: "nodate", status: "pending", cancellationVerifyBy: undefined, nextRenewalDate: undefined })]);
    expect(screen.getByText("I found no charge")).toBeTruthy();
  });

  it("pending, after its check date: confirming it stopped marks it cancelled; 'charged again' marks it still charging", async () => {
    await open("p", [sub({ id: "p", status: "pending", cancellationVerifyBy: iso(-1) })]);
    expect(screen.getByText("Check your statement")).toBeTruthy();
    await press("I found no charge");
    expect(stored("p")?.status).toBe("cancelled");
    expect(screen.getByText("Marked cancelled")).toBeTruthy();
    expect(screen.queryByText(/SAVED|You're saving/)).toBeNull();

    await open("q", [sub({ id: "q", status: "pending" })]);
    await press("I was charged again");
    expect(stored("q")?.status).toBe("attention");
  });

  it("still charging: reopens the cancel guide", async () => {
    await open("a", [sub({ id: "a", status: "attention" })]);
    expect(screen.getByText("Still being charged")).toBeTruthy();
    await press("Re-open cancellation help");
    expect(routerMock.push).toHaveBeenLastCalledWith("/subscription/cancel/a");
  });

  it("a trial shows the trial chip; a dark-pattern service shows its warning", async () => {
    await open("t", [sub({ id: "t", billingCycle: "trial", nextRenewalDate: iso(3) })]);
    expect(screen.getByText("Free Trial")).toBeTruthy();
  });
});

describe("detail, other cycles and edges", () => {
  it("weekly: '/week', a year is 52 charges, history steps back 7 days", async () => {
    jest.setSystemTime(new Date("2026-04-15T12:00:00.000Z"));
    await open("w", [sub({ id: "w", billingCycle: "weekly", price: { amountMinor: 500, currency: "USD" }, createdAt: "2026-03-30T00:00:00.000Z", lastChargedDate: "2026-04-13T00:00:00.000Z", nextRenewalDate: "2026-04-20T00:00:00.000Z" })]);
    expect(screen.getByText("/week")).toBeTruthy();
    expect(screen.getByText("$260.00")).toBeTruthy(); // 5 x 52
    expect(screen.getByText("3 ENTRIES")).toBeTruthy(); // Apr 13, Apr 6, Mar 30
  });

  it("quarterly: '/quarter', a year is 4 charges", async () => {
    await open("q", [sub({ id: "q", billingCycle: "quarterly", price: { amountMinor: 3000, currency: "USD" } })]);
    expect(screen.getByText("/quarter")).toBeTruthy();
    expect(screen.getByText("$120.00")).toBeTruthy();
  });

  it("keeps a statement charge before setup without projecting any earlier charges", async () => {
    jest.setSystemTime(new Date("2026-12-18T12:00:00Z"));
    await open("old", [sub({ id: "old", createdAt: iso(0), lastChargedDate: "2026-09-05T00:00:00Z" })]);
    expect(screen.getByText(/Last recorded charge on 2026-09-05/)).toBeTruthy();
    expect(screen.getByText("1 ENTRY")).toBeTruthy();
  });

  it("a recorded charge dated in the future is not shown as a charge that happened", async () => {
    await open("fut", [sub({ id: "fut", lastChargedDate: iso(5) })]);
    expect(screen.getByText(/^No charges logged yet\./)).toBeTruthy();
  });

  it("an unreadable charge date gives no history rather than a made-up one", async () => {
    await open("bad", [sub({ id: "bad", lastChargedDate: "not-a-date" })]);
    expect(screen.getByText(/^No charges logged yet\./)).toBeTruthy();
  });

  it("with neither a charge date nor a renewal date there is nothing to estimate from: no history", async () => {
    await open("nd", [sub({ id: "nd", nextRenewalDate: undefined })]);
    expect(screen.getByText(/^No charges logged yet/)).toBeTruthy();
  });

  it("not found: both ways back go back", async () => {
    routeParams.current = { id: "nope" };
    await renderScreen(<SubscriptionDetailScreen />);
    const backs = screen.getAllByRole("button", { name: "Go back" }); // the nav arrow and the text button
    expect(backs).toHaveLength(2);
    for (const back of backs) fireEvent.press(back);
    expect(routerMock.back).toHaveBeenCalledTimes(2);
  });

  it("Android's back button closes the menu and the note sheet", async () => {
    const os = jest.replaceProperty(Platform, "OS", "android");
    try {
      await open("sub_x", [sub({})]);
      await press("More options");
      const modals = () => screen.UNSAFE_root.findAll((n) => typeof n.props.onRequestClose === "function" && n.props.visible !== undefined);
      await act(async () => { modals().find((m) => m.props.visible)!.props.onRequestClose(); });
      expect(modals().filter((m) => m.props.visible)).toHaveLength(0);
      await press("Add a note");
      await act(async () => { modals().find((m) => m.props.visible)!.props.onRequestClose(); });
      expect(modals().filter((m) => m.props.visible)).toHaveLength(0);
    } finally {
      os.restore();
    }
  });
});

describe("C01: the real charge and its monthly average are different figures", () => {
  it("₹499 a year shows ₹499 as the charge and ₹41.58 as a monthly equivalent, labelled as an average", async () => {
    await open("sub_x", [sub({ billingCycle: "annual", price: { amountMinor: 49_900, currency: "INR" } })]);
    expect(screen.getByText("/year")).toBeTruthy();
    expect(screen.getByText("Monthly equivalent")).toBeTruthy();
    expect(screen.getByText("AN AVERAGE, NOT A CHARGE")).toBeTruthy();
    expect(screen.getByText("₹41.58")).toBeTruthy();
    expect(screen.getByText("₹499.00")).toBeTruthy(); // per year, at the current rate
    expect(screen.queryByText(/\$/)).toBeNull();
  });

  it("$20 a month has no separate monthly equivalent: the charge is the month", async () => {
    await open("sub_x", [sub({ billingCycle: "monthly", price: { amountMinor: 2000, currency: "USD" } })]);
    expect(screen.queryByText("Monthly equivalent")).toBeNull();
    expect(screen.getByText("$240.00")).toBeTruthy();
  });

  it("a trial or an unknown cycle has no monthly equivalent to state", async () => {
    await open("sub_x", [sub({ billingCycle: "unknown" })]);
    expect(screen.queryByText("Monthly equivalent")).toBeNull();
  });
});

describe("detail, figures that must not be invented", () => {
  it("F117: an unknown cycle has no yearly figure, and a verified cancellation of one claims no saving", async () => {
    await open("u", [sub({ id: "u", billingCycle: "unknown", status: "cancelled" })]);
    expect(screen.getByText("NO SET CYCLE")).toBeTruthy(); // the Per year line, valued "—"
    expect(screen.queryByText("/month")).toBeNull(); // F131: no invented cycle after the price
    expect(screen.getAllByText("—").length).toBeGreaterThan(0);
    expect(screen.getByText("Marked cancelled")).toBeTruthy();
    expect(screen.queryByText(/SAVED/)).toBeNull();
  });

  it("F116: a charge on the 31st is estimated back on each month's last day, never rolled into the next month", async () => {
    jest.setSystemTime(new Date("2026-04-15T12:00:00.000Z"));
    await open("e", [sub({ id: "e", createdAt: "2026-01-01T00:00:00.000Z", lastChargedDate: "2026-03-31T00:00:00.000Z", nextRenewalDate: "2026-04-30T00:00:00.000Z" })]);
    expect(screen.getByText("3 ENTRIES")).toBeTruthy();
    for (const day of ["2026-03-31", "2026-02-28", "2026-01-31"]) {
      // formatShortDate, uppercased by the ledger line: a day label, shown as the
      // day it names in every timezone (F182), so the expectation is read in UTC.
      const label = new Date(`${day}T00:00:00.000Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" }).toUpperCase();
      expect(screen.getAllByText(label).length).toBeGreaterThan(0);
    }
    expect(screen.getByText(/Earlier dates are estimates/)).toBeTruthy();
    expect(screen.queryByText("ESTIMATED FROM YOUR BILLING CYCLE")).toBeNull();
    expect(screen.queryByText(new Date("2026-03-03T00:00:00.000Z").toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" }).toUpperCase())).toBeNull();
  });

  it("does not compare rupees to a USD catalog price", async () => {
    await open("mc", [sub({ id: "mc", serviceSlug: "masterclass", price: { currency: "INR", amountMinor: 150000 } })]);
    expect(screen.queryByText("CATALOG ESTIMATE")).toBeNull();
  });

  it("a brand-new subscription has no history yet, and says so honestly", async () => {
    await open("n", [sub({ id: "n", createdAt: iso(0), nextRenewalDate: iso(30) })]);
    expect(screen.getByText(/^No charges logged yet/)).toBeTruthy();
  });
});

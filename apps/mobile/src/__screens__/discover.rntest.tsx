import { services } from "@zeno/service-catalog";
import type { Subscription } from "@zeno/shared";
import { act, fireEvent, screen } from "@testing-library/react-native";
import { Alert, Platform, ToastAndroid } from "react-native";
import DiscoverScreen from "../../app/(tabs)/discover";
import { parseCSV } from "../discovery/csvParser";
import type { ParsedSubscription } from "../discovery/emailScanner";
import { fakeNotificationsModule, fakeStorage, renderScreen, resetFakes, routerMock, unnamedControls } from "../test-support/screen-harness";
import { routeParams } from "../test-support/screen-fakes";

/**
 * P3.8c-2: the Discover tab, the scan entry points (bank CSV, Gmail) and the
 * results receipt, through the real subscription store. The Gmail and file
 * boundaries are faked (the inbox scan, Google's auth hook, the file picker);
 * the CSV parser, the free-plan cap and the found-money summary are real.
 */
jest.mock("../security/lock-store", () => jest.requireActual("../test-support/screen-fakes").fakeLockStoreModule);
jest.mock("../storage/database", () => jest.requireActual("../test-support/screen-fakes").fakeDatabaseModule);
jest.mock("../storage/subscription-repository", () => jest.requireActual("../test-support/screen-fakes").fakeRepositoryModule);
jest.mock("../fx/rates", () => jest.requireActual("../test-support/screen-fakes").fakeFxModule);
jest.mock("../notifications/notificationService", () => jest.requireActual("../test-support/screen-fakes").fakeNotificationsModule);
jest.mock("expo-router", () => jest.requireActual("../test-support/screen-fakes").fakeExpoRouterModule);

const mockGmail = {
  list: jest.fn(),
  connect: jest.fn(),
  disconnect: jest.fn(),
  scan: jest.fn()
};
jest.mock("../discovery/emailScanner", () => ({
  listConnectedGmailAccounts: () => mockGmail.list(),
  connectGmail: (...a: unknown[]) => mockGmail.connect(...a),
  disconnectGmailAccount: (...a: unknown[]) => mockGmail.disconnect(...a),
  scanAllGmailAccounts: (...a: unknown[]) => mockGmail.scan(...a)
}));
const mockAuth = { request: {} as object | null, response: null as object | null, prompt: jest.fn() };
jest.mock("expo-auth-session/providers/google", () => ({ useAuthRequest: () => [mockAuth.request, mockAuth.response, mockAuth.prompt] }));
jest.mock("expo-auth-session", () => ({ ResponseType: { Code: "code" } }));
const mockPick = jest.fn();
jest.mock("expo-document-picker", () => ({ getDocumentAsync: (...a: unknown[]) => mockPick(...a) }));
let mockUuid = 0;
jest.mock("expo-crypto", () => ({ randomUUID: () => `uuid-${(mockUuid += 1)}` }));
const mockFunnel = jest.fn();
jest.mock("../api/client", () => ({ recordFunnelEvent: (...a: unknown[]) => mockFunnel(...a) }));
const mockShare = jest.fn();
jest.mock("../utils/share", () => ({ shareText: (...a: unknown[]) => mockShare(...a) }));
jest.mock("../auth/authStore", () => {
  const { create } = jest.requireActual("zustand");
  return { useAuthStore: create(() => ({ plan: "free" })) };
});
/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const { useAuthStore } = require("../auth/authStore") as { useAuthStore: { setState: (s: object) => void } };

const DAY = 86_400_000;
const iso = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const found = (over: Partial<ParsedSubscription>): ParsedSubscription => ({
  name: "Spotify", amount: 11.99, currency: "USD", billingCycle: "monthly", lastCharged: iso(-20), nextRenewal: iso(10),
  confidence: "high", rawMerchant: "SPOTIFY", ...over
});
const tracked = (n: number): Subscription[] => Array.from({ length: n }, (_, i) => ({
  id: `t${i}`, createdAt: iso(-90), updatedAt: iso(-90), version: 1, name: `Tracked ${i}`, category: "other",
  price: { amountMinor: 500, currency: "USD" }, billingCycle: "monthly", nextRenewalDate: iso(5), status: "active",
  ownerProfileId: "profile_local", source: "manual"
}));
const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});

beforeEach(() => {
  jest.useFakeTimers();
  resetFakes();
  mockGmail.list.mockReset().mockResolvedValue([]);
  mockGmail.connect.mockReset();
  mockGmail.disconnect.mockReset().mockResolvedValue(undefined);
  mockGmail.scan.mockReset().mockResolvedValue([]);
  mockAuth.request = {};
  mockAuth.response = null;
  mockAuth.prompt.mockReset().mockResolvedValue(undefined);
  mockPick.mockReset();
  mockFunnel.mockReset();
  mockShare.mockReset().mockResolvedValue(undefined);
  alert.mockClear();
  useAuthStore.setState({ plan: "free" });
  delete process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID;
});
afterEach(() => jest.useRealTimers());

const press = async (name: string | RegExp) => {
  await act(async () => { fireEvent.press(screen.getByRole("button", { name })); });
};
async function confirmDates() {
  expect(alert.mock.calls.at(-1)?.[0]).toBe("Confirm renewal dates");
  await act(async () => { alert.mock.calls.at(-1)?.[2]?.[1]?.onPress?.(); });
}

async function withScanResults(results: ParsedSubscription[]) {
  mockGmail.list.mockResolvedValue([{ address: "me@gmail.test", token: "t" }]);
  mockGmail.scan.mockResolvedValue(results);
  await renderScreen(<DiscoverScreen />);
  await press("Scan inbox");
}

describe("Discover, before any scan", () => {
  it("both ways in, the export guides, the empty state; every control named", async () => {
    const r = await renderScreen(<DiscoverScreen />);
    expect(screen.getByText("Discover")).toBeTruthy();
    expect(screen.getByText("Find your subscriptions")).toBeTruthy();
    expect(screen.queryByText("Chase")).toBeNull();
    await press("How to export from your bank");
    expect(screen.getByText("Chase")).toBeTruthy();
    expect(screen.getByRole("button", { name: "How to export from your bank" }).props.accessibilityState).toMatchObject({ expanded: true });
    expect(unnamedControls(r.toJSON() as never)).toEqual([]);
    await press("Skip for now");
    expect(routerMock.replace).toHaveBeenLastCalledWith("/dashboard");
  });

  it("hides the Gmail connection action without configuration and keeps CSV available", async () => {
    await renderScreen(<DiscoverScreen />);
    expect(screen.queryByRole("button", { name: "Connect Gmail" })).toBeNull();
    expect(screen.getByText(/Gmail is unavailable/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Import CSV file" })).toBeTruthy();
    expect(mockAuth.prompt).not.toHaveBeenCalled();
  });

  it("with a client id, Connect Gmail opens Google's consent; before the request is ready it is disabled", async () => {
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID = "client.apps.googleusercontent.com";
    await renderScreen(<DiscoverScreen />);
    await press("Connect Gmail");
    expect(mockAuth.prompt).toHaveBeenCalledTimes(1);
    mockAuth.request = null;
    await renderScreen(<DiscoverScreen />);
    expect(screen.getAllByRole("button", { name: "Connect Gmail" }).at(-1)!.props.accessibilityState).toMatchObject({ disabled: true });
  });
});

describe("Discover, Google's sign-in window", () => {
  it("a refusal from Google is said, with CSV as the other way", async () => {
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID = "client.apps.googleusercontent.com";
    mockAuth.prompt.mockResolvedValueOnce({ type: "error" });
    await renderScreen(<DiscoverScreen />);
    await press("Connect Gmail");
    expect(screen.getByText("Google didn’t authorize this inbox. Try again or choose a CSV file.")).toBeTruthy();
  });

  it("closing Google's window is not an error", async () => {
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID = "client.apps.googleusercontent.com";
    mockAuth.prompt.mockResolvedValueOnce({ type: "dismiss" });
    await renderScreen(<DiscoverScreen />);
    await press("Connect Gmail");
    expect(screen.queryByText(/Google didn’t authorize|Couldn’t open Google/)).toBeNull();
  });

  it("a window that cannot open is said, not thrown", async () => {
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID = "client.apps.googleusercontent.com";
    mockAuth.prompt.mockRejectedValueOnce(new Error("no browser"));
    await renderScreen(<DiscoverScreen />);
    await press("Connect Gmail");
    expect(screen.getByText("Couldn’t open Google sign-in. Try again or choose a CSV file.")).toBeTruthy();
  });
});

describe("Discover, Gmail", () => {
  it("after Google approves, the inbox is connected and scanned; a failed connection is shown", async () => {
    mockGmail.connect.mockResolvedValueOnce({ address: "new@gmail.test", token: "t" });
    mockGmail.scan.mockResolvedValue([found({})]);
    mockAuth.response = { type: "success", url: "zeno://auth?code=1" };
    await renderScreen(<DiscoverScreen />);
    expect(mockGmail.connect).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Found 1 subscriptions")).toBeTruthy();

    resetFakes();
    mockGmail.connect.mockRejectedValueOnce(new Error("Gmail authorization was cancelled."));
    mockAuth.response = { type: "success", url: "zeno://auth?code=2" };
    await renderScreen(<DiscoverScreen />);
    expect(screen.getAllByText("Couldn’t connect Gmail. Try again or import a CSV statement.").length).toBeGreaterThan(0);
  });

  it("offers alternatives after an empty inbox scan", async () => {
    await withScanResults([]);
    expect(screen.getByText(/No recurring receipts found/)).toBeTruthy();
  });

  it("connected inboxes are listed; Disconnect removes one; two inboxes scan as 'all'", async () => {
    mockGmail.list.mockResolvedValue([{ address: "a@gmail.test", token: "1" }, { address: "b@gmail.test", token: "2" }]);
    // The client id is read while rendering, so set it first.
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID = "client.apps.googleusercontent.com";
    await renderScreen(<DiscoverScreen />);
    expect(screen.getByRole("button", { name: "Scan all inboxes" })).toBeTruthy();
    await press("Disconnect a@gmail.test");
    expect(mockGmail.disconnect).toHaveBeenCalledWith("a@gmail.test");
    expect(screen.queryByText("a@gmail.test")).toBeNull();
    expect(screen.getByRole("button", { name: "Scan inbox" })).toBeTruthy();
    await press("Add another Gmail inbox");
    expect(mockAuth.prompt).toHaveBeenCalledTimes(1);
  });

  it("while scanning: progress and a working Cancel (late results are dropped)", async () => {
    let finish!: (v: ParsedSubscription[]) => void;
    mockGmail.list.mockResolvedValue([{ address: "me@gmail.test", token: "t" }]);
    mockGmail.scan.mockImplementation((onProgress: (c: number, t: number) => void) => new Promise((res) => { onProgress(3, 10); finish = res; }));
    await renderScreen(<DiscoverScreen />);
    await press("Scan inbox");
    expect(screen.getByText("Scanning 3 of 10 emails...")).toBeTruthy();
    await press("Cancel scan");
    await act(async () => { finish([found({})]); });
    expect(screen.queryByText(/^Found /)).toBeNull();
    expect(screen.getByRole("button", { name: "Scan inbox" })).toBeTruthy();
  });

  it("a failed scan is shown, not swallowed", async () => {
    mockGmail.list.mockResolvedValue([{ address: "me@gmail.test", token: "t" }]);
    mockGmail.scan.mockRejectedValue(new Error("Gmail rate limit"));
    await renderScreen(<DiscoverScreen />);
    await press("Scan inbox");
    expect(screen.getByText("Couldn’t scan Gmail. Try again later or reconnect your inbox.")).toBeTruthy();
  });
});

describe("Discover, bank CSV", () => {
  it("asks before interpreting a day-first INR statement", async () => {
    const file = "Date,Narration,Withdrawal (INR)\n05/01/2026,Netflix,499\n05/02/2026,Netflix,499";
    mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: "file://x.csv", file: { text: async () => file } }] });
    await renderScreen(<DiscoverScreen />);
    await press("Import CSV file");
    expect(alert.mock.calls.at(-1)?.[0]).toBe("Which date comes first?");
    await act(async () => { alert.mock.calls.at(-1)?.[2]?.[1]?.onPress?.(); });
    expect(screen.getByText("Netflix")).toBeTruthy();
    expect(screen.getAllByText(/₹/).length).toBeGreaterThan(0);
  });
  const ambiguous = "Date,Narration,Withdrawal (INR)\n05/01/2026,Netflix,499\n05/02/2026,Netflix,499";
  const pickAmbiguous = async () => {
    mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: "file://x.csv", file: { text: async () => ambiguous } }] });
    await renderScreen(<DiscoverScreen />);
    await press("Import CSV file");
    expect(alert.mock.calls.at(-1)?.[0]).toBe("Which date comes first?");
  };

  it("month-first reads the dates the other way round: a US statement's monthly charge is found", async () => {
    // 05/01 and 06/01: a month apart read month-first, one day apart read day-first.
    const us = "Date,Description,Amount\n05/01/2026,NETFLIX.COM,-15.49\n06/01/2026,NETFLIX.COM,-15.49\n07/01/2026,NETFLIX.COM,-15.49";
    expect(parseCSV(us, "USD", "MDY").subscriptions).toHaveLength(1);
    expect(parseCSV(us, "USD", "DMY").subscriptions).toHaveLength(0);
    mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: "file://x.csv", file: { text: async () => us } }] });
    await renderScreen(<DiscoverScreen />);
    await press("Import CSV file");
    expect(alert.mock.calls.at(-1)?.[0]).toBe("Which date comes first?");
    await act(async () => { alert.mock.calls.at(-1)?.[2]?.[2]?.onPress?.(); });
    expect(screen.getByText("Found 1 subscriptions")).toBeTruthy();
  });

  it.each([
    ["Cancel", () => alert.mock.calls.at(-1)?.[2]?.[0]?.onPress?.()],
    ["dismissing the question", () => alert.mock.calls.at(-1)?.[3]?.onDismiss?.()]
  ])("%s imports nothing and leaves the screen ready for another file", async (_n, answer) => {
    await pickAmbiguous();
    await act(async () => { answer(); });
    expect(screen.queryByText("Netflix")).toBeNull();
    expect(screen.queryByText(/^Found \d+ subscriptions$/)).toBeNull();
    expect(screen.getByRole("button", { name: "Import CSV file" }).props.accessibilityState?.disabled).not.toBe(true);
  });

  it("a file that mixes day-first and month-first dates is refused with the reason", async () => {
    const mixed = "Date,Narration,Withdrawal (INR)\n25/01/2026,Netflix,499\n02/25/2026,Netflix,499";
    mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: "file://x.csv", file: { text: async () => mixed } }] });
    await renderScreen(<DiscoverScreen />);
    await press("Import CSV file");
    expect(screen.getByText("This file mixes date formats. Use YYYY-MM-DD for all dates and try again.")).toBeTruthy();
    expect(screen.queryByText("Netflix")).toBeNull();
  });

  const csv = [
    "Date,Description,Amount",
    `${iso(-75).slice(0, 10)},NETFLIX.COM,-15.49`,
    `${iso(-45).slice(0, 10)},NETFLIX.COM,-15.49`,
    `${iso(-15).slice(0, 10)},NETFLIX.COM,-15.49`
  ].join("\n");

  it("a picked file goes through the real parser; what it finds is shown and announced", async () => {
    const expected = parseCSV(csv, "USD");
    expect(expected.subscriptions.length).toBeGreaterThan(0);
    mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: "file://x.csv", file: { text: async () => csv } }] });
    await renderScreen(<DiscoverScreen />);
    await press("Import CSV file");
    expect(screen.getByText(`Found ${expected.subscriptions.length} subscriptions`)).toBeTruthy();
    expect(alert).toHaveBeenCalledWith("Zeno", `Found ${expected.subscriptions.length} subscriptions from ${expected.detectedFormat}.`);
    expect(screen.getAllByText("Bank import").length).toBe(expected.subscriptions.length);
  });

  it("a file that yields nothing says why on the screen, not in a fading toast (F245)", async () => {
    const noAmounts = ["Date,Description,Category", `${iso(-15).slice(0, 10)},NETFLIX.COM,Entertainment`].join("\n");
    mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: "file://x.csv", file: { text: async () => noAmounts } }] });
    await renderScreen(<DiscoverScreen />);
    await press("Import CSV file");
    expect(screen.getByText(/^No charges found in that file\./)).toBeTruthy();
    expect(alert).not.toHaveBeenCalled();
    expect(screen.queryByText(/^Found \d+ subscriptions$/)).toBeNull();
    // The import card is still there to try another file.
    expect(screen.getByRole("button", { name: "Import CSV file" })).toBeTruthy();
  });

  it("cancelling the picker changes nothing; a picker failure is shown", async () => {
    mockPick.mockResolvedValueOnce({ canceled: true, assets: [] });
    await renderScreen(<DiscoverScreen />);
    await press("Import CSV file");
    expect(screen.getByText("Find your subscriptions")).toBeTruthy();
    mockPick.mockRejectedValueOnce("not an Error");
    await press("Import CSV file");
    expect(screen.getByText("Couldn’t read this file. Choose a CSV with dates, descriptions and amounts.")).toBeTruthy();
  });
});

describe("Discover, the results receipt", () => {
  it("each result is an editable row with a named checkbox; the seed's Netflix is marked already tracked and unselected", async () => {
    await withScanResults([found({ name: "Spotify" }), found({ name: "Netflix", serviceId: "netflix", amount: 15.49 }), found({ name: "Duolingo", billedThrough: "app_store", confidence: "low" })]);
    expect(screen.getByText("Found 3 subscriptions")).toBeTruthy();
    expect(screen.getByText("Already tracked")).toBeTruthy();
    expect(screen.getByText("App Store")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Deselect Spotify" }).props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByRole("checkbox", { name: "Select Netflix" }).props.accessibilityState).toMatchObject({ checked: false });
    expect(screen.getByText("2 selected")).toBeTruthy();
    fireEvent.press(screen.getByRole("checkbox", { name: "Deselect Spotify" }));
    expect(screen.getByText("1 selected")).toBeTruthy();
    await press("Select all subscriptions");
    expect(screen.getByText("3 selected")).toBeTruthy();
    await press("Deselect all subscriptions");
    expect(screen.getByText("Select subscriptions to add")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Select subscriptions to add" }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("reviews a new charge on a pending account without adding a duplicate or reactivating it", async () => {
    const original = { ...tracked(1)[0]!, name: "Spotify", status: "pending" as const, cancellationRequestedAt: iso(-30) };
    resetFakes({ rows: [original] });
    const charge = found({ billedThrough: "play_store" });
    await withScanResults([charge]);
    await press("Review charge for Spotify");
    expect(fakeStorage.rows.get(original.id)?.status).toBe("pending");
    await act(async () => { alert.mock.calls.at(-1)?.[2]?.[1]?.onPress?.(); });
    expect(fakeStorage.rows.size).toBe(1);
    expect(fakeStorage.rows.get(original.id)).toMatchObject({
      status: "attention", billedThrough: "play_store", source: "email", lastChargedDate: charge.lastCharged
    });
  });

  it("shows the upcoming estimate before writing and preserves the original charge", async () => {
    jest.setSystemTime(new Date("2026-12-15T12:00:00Z"));
    const charge = "2026-09-05T00:00:00.000Z";
    await withScanResults([found({ lastCharged: charge, nextRenewal: "2026-10-05T00:00:00.000Z" })]);
    await press("Add 1 subscription");
    expect(alert.mock.calls.at(-1)?.[1]).toContain("Spotify · 2027-01-05 (estimated)");
    expect([...fakeStorage.rows.values()].some(row => row.name === "Spotify")).toBe(false);
    await confirmDates();
    expect([...fakeStorage.rows.values()].find(row => row.name === "Spotify")).toMatchObject({
      nextRenewalDate: "2027-01-05T00:00:00.000Z", lastChargedDate: charge
    });
  });

  it("C05: the first import asks about reminders once, naming the plan (one) or 'each of these' (several)", async () => {
    fakeNotificationsModule.reminderPermission.mockResolvedValue("undetermined");
    try {
      await withScanResults([found({})]);
      await press("Add 1 subscription");
      await confirmDates();
      await act(async () => { await jest.advanceTimersByTimeAsync(50); });
      expect(alert.mock.calls.at(-1)?.[0]).toBe("Get a reminder before you're charged?");
      expect(alert.mock.calls.at(-1)?.[1]).toContain("before Spotify renews.");
      expect(fakeNotificationsModule.prepareReminderNotifications).not.toHaveBeenCalled();

      resetFakes({ rows: [] });
      alert.mockClear();
      await withScanResults([found({}), found({ name: "Netflix", rawMerchant: "NETFLIX" })]);
      await press("Add 2 subscriptions");
      await confirmDates();
      await act(async () => { await jest.advanceTimersByTimeAsync(50); });
      expect(alert.mock.calls.at(-1)?.[1]).toContain("before each of these renews.");
    } finally {
      fakeNotificationsModule.reminderPermission.mockResolvedValue("granted");
    }
  });

  it("C05: 'Continue without reminders' after a multi-item import saves every plan and turns reminders off", async () => {
    fakeNotificationsModule.reminderPermission.mockResolvedValue("undetermined");
    resetFakes({ rows: [] });
    try {
      await withScanResults([found({}), found({ name: "Netflix", rawMerchant: "NETFLIX" })]);
      await press("Add 2 subscriptions");
      await confirmDates();
      await act(async () => { await jest.advanceTimersByTimeAsync(50); });
      const buttons = (alert.mock.calls.at(-1)?.[2] ?? []) as { text?: string; onPress?: () => void }[];
      const keepOff = buttons.find((b) => b.text === "Continue without reminders");
      expect(keepOff).toBeTruthy();
      await act(async () => { keepOff?.onPress?.(); });
      expect(fakeStorage.rows.size).toBe(2);
      expect(fakeStorage.meta.get("notification.enabled.v1")).toBe("false");
      expect(fakeNotificationsModule.prepareReminderNotifications).not.toHaveBeenCalled();
    } finally {
      fakeNotificationsModule.reminderPermission.mockResolvedValue("granted");
    }
  });

  it("never overwrites a repeated charge and requires confirmation for a separate account", async () => {
    const charge = found({});
    resetFakes({ rows: [{ ...tracked(1)[0]!, name: "Spotify", lastChargedDate: charge.lastCharged }] });
    await withScanResults([charge]);
    expect(screen.queryByText(/Review charge from/)).toBeNull();
    fireEvent.press(screen.getByRole("checkbox", { name: "Select Spotify" }));
    await press("Add 1 subscription");
    expect(alert.mock.calls.at(-1)?.[0]).toBe("Add a separate subscription?");
    expect(fakeStorage.rows.size).toBe(1);
  });

  it("adding saves each selected one, defers reminders to the central scheduler, records the import, and returns to the ledger", async () => {
    jest.setSystemTime(new Date("2026-12-15T12:00:00Z"));
    await withScanResults([found({ name: "Spotify", billedThrough: "app_store" }), found({ name: "Hulu", amount: 7.99, dateEstimated: true })]);
    await press("Add 2 subscriptions");
    expect(fakeNotificationsModule.scheduleRenewalNotifications).not.toHaveBeenCalled();
    expect(screen.getByText(/Check your billing account/)).toBeTruthy();
    fireEvent.changeText(screen.getByLabelText("Next renewal date"), "2027-05-12");
    await press("Save");
    await press("Add 2 subscriptions");
    await confirmDates();
    const saved = [...fakeStorage.rows.values()].filter((s) => ["Spotify", "Hulu"].includes(s.name));
    expect(saved.map((s) => [s.name, s.price.amountMinor, s.source])).toEqual([["Spotify", 1199, "email"], ["Hulu", 799, "email"]]);
    expect(saved[0]).toMatchObject({ billedThrough: "app_store", lastChargedDate: iso(-20) });
    expect(saved[1]?.lastChargedDate).toBeUndefined();
    expect(fakeNotificationsModule.scheduleRenewalNotifications).not.toHaveBeenCalled();
    expect(mockFunnel).toHaveBeenCalledWith("import_completed", "email");
    expect(alert).toHaveBeenCalledWith("Zeno", "Added 2 subscriptions.");
    expect(routerMock.replace).toHaveBeenLastCalledWith("/dashboard");
  });

  it("preserves all matches at the limit and adds only the subscriptions the user chooses", async () => {
    resetFakes({ rows: tracked(8) });
    await withScanResults([found({ name: "A" }), found({ name: "B" }), found({ name: "C" })]);
    expect(screen.getByText(/Choose up to 2 of these 3/)).toBeTruthy();
    await press("See Pro prices");
    expect(mockFunnel).toHaveBeenCalledWith("free_cap_hit");
    expect(routerMock.push).toHaveBeenLastCalledWith("/paywall");
    expect(fakeStorage.rows.size).toBe(8);
    fireEvent.press(screen.getByRole("checkbox", { name: "Deselect A" }));
    await press("Add 2 subscriptions");
    expect(alert.mock.calls.at(-1)?.[1]).not.toContain("A ·");
    await confirmDates();
    expect([...fakeStorage.rows.values()].slice(-2).map(row => row.name)).toEqual(["B", "C"]);
  });

  it("what the date check listed is what is added, even if another plan is ticked behind the open question", async () => {
    resetFakes({ rows: tracked(8) });
    await withScanResults([found({ name: "A" }), found({ name: "B" }), found({ name: "C" })]);
    fireEvent.press(screen.getByRole("checkbox", { name: "Deselect A" }));
    await press("Add 2 subscriptions");
    expect(alert.mock.calls.at(-1)?.[0]).toBe("Confirm renewal dates");
    expect(alert.mock.calls.at(-1)?.[1]).not.toContain("A ·");
    await act(async () => { fireEvent.press(screen.getByRole("checkbox", { name: "Select A" })); });
    await act(async () => { alert.mock.calls.at(-1)?.[2]?.[1]?.onPress?.(); });
    // Ten, the free limit: B and C as confirmed, never the third.
    expect(fakeStorage.rows.size).toBe(10);
    expect([...fakeStorage.rows.values()].map((row) => row.name)).not.toContain("A");
  });

  // C09: twelve found, ten free. Nothing is dropped from view, nothing is added
  // until the person has chosen, and what is added is exactly what they chose.
  const twelve = () => Array.from({ length: 12 }, (_, i) => found({ name: `Plan ${String.fromCharCode(65 + i)}`, rawMerchant: `PLAN ${i}` }));

  it("C09: 12 found with 10 free slots: all 12 stay listed, none is added silently, and the choice is the person's", async () => {
    resetFakes({ rows: [] });
    await withScanResults(twelve());
    expect(screen.getAllByRole("checkbox", { name: /^Deselect Plan / })).toHaveLength(12);
    expect(screen.getByText("Choose up to 10 of these 12 for free. Uncheck the others or review Pro. Nothing has been added yet.")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Add \d+ subscription/ })).toBeNull();
    expect(fakeStorage.rows.size).toBe(0);
    fireEvent.press(screen.getByRole("checkbox", { name: "Deselect Plan A" }));
    fireEvent.press(screen.getByRole("checkbox", { name: "Deselect Plan B" }));
    await press("Add 10 subscriptions");
    await confirmDates();
    const names = [...fakeStorage.rows.values()].map((row) => row.name);
    expect(names).toHaveLength(10);
    expect(names).not.toContain("Plan A");
    expect(names).not.toContain("Plan B");
    expect(new Set(names).size).toBe(10);
  });

  it("C09: 12 found with two slots left: going to the paywall and coming back still free loses nothing and adds nothing", async () => {
    resetFakes({ rows: tracked(8) });
    await withScanResults(twelve());
    expect(screen.getByText(/Choose up to 2 of these 12 for free/)).toBeTruthy();
    await press("See Pro prices");
    expect(routerMock.push).toHaveBeenLastCalledWith("/paywall");
    // Back from the paywall without buying: the same screen, the same twelve.
    expect(screen.getAllByRole("checkbox", { name: /^Deselect Plan / })).toHaveLength(12);
    expect(screen.getByText(/Nothing has been added yet\./)).toBeTruthy();
    expect(fakeStorage.rows.size).toBe(8);
    expect(alert).not.toHaveBeenCalledWith("Zeno", expect.stringMatching(/^Added/));
  });

  it("C09: the plan changes to Pro while the twelve are on screen: the limit goes, and all twelve can be added once", async () => {
    resetFakes({ rows: tracked(8) });
    await withScanResults(twelve());
    await press("See Pro prices");
    await act(async () => { useAuthStore.setState({ plan: "pro" }); });
    expect(screen.queryByText(/Choose up to/)).toBeNull();
    await press("Add 12 subscriptions");
    await confirmDates();
    expect(fakeStorage.rows.size).toBe(20);
    expect(new Set([...fakeStorage.rows.values()].map((row) => row.name)).size).toBe(20);
  });

  it("C09: access ends while the twelve are on screen (Pro back to Free): the limit returns before anything is added", async () => {
    resetFakes({ rows: tracked(8) });
    useAuthStore.setState({ plan: "pro" });
    await withScanResults(twelve());
    expect(screen.getByRole("button", { name: "Add 12 subscriptions" })).toBeTruthy();
    await act(async () => { useAuthStore.setState({ plan: "free" }); });
    expect(screen.queryByRole("button", { name: /^Add \d+ subscription/ })).toBeNull();
    expect(screen.getByText(/Choose up to 2 of these 12 for free/)).toBeTruthy();
    expect(fakeStorage.rows.size).toBe(8);
  });

  it("at the cap nothing is added, and the user is told to upgrade", async () => {
    resetFakes({ rows: tracked(10) });
    await withScanResults([found({ name: "A" })]);
    expect(screen.getByText(/You’re tracking 10 subscriptions free/)).toBeTruthy();
    await press("See Pro prices");
    expect(routerMock.push).toHaveBeenLastCalledWith("/paywall");
    expect([...fakeStorage.rows.values()].some((s) => s.name === "A")).toBe(false);
  });

  it("a paid plan is never capped", async () => {
    resetFakes({ rows: tracked(10) });
    useAuthStore.setState({ plan: "pro" });
    await withScanResults([found({ name: "A" })]);
    await press("Add 1 subscription");
    await confirmDates();
    expect([...fakeStorage.rows.values()].some((s) => s.name === "A")).toBe(true);
  });

  it("the found-money card totals a year of what was found and shares it", async () => {
    await withScanResults([found({ name: "Spotify", amount: 10 }), found({ name: "Hulu", amount: 5 })]);
    expect(screen.getByText("$180.00/year")).toBeTruthy();
    await press("Share what Zeno found");
    expect(screen.getByText("Estimated yearly cost")).toBeTruthy();
    expect(screen.getByText(/2 of 2 matches included/)).toBeTruthy();
    expect(mockShare).not.toHaveBeenCalled();
    await act(async () => { alert.mock.calls.at(-1)?.[2]?.[1]?.onPress?.(); });
    expect(mockShare).toHaveBeenCalledWith("I’m using Zeno to keep track of subscription renewals.");
    await press("Share what Zeno found");
    await act(async () => { alert.mock.calls.at(-1)?.[2]?.[2]?.onPress?.(); });
    expect(mockShare).toHaveBeenLastCalledWith(expect.stringContaining("$180.00/year"));
    expect(mockFunnel).toHaveBeenCalledWith("share_card_generated", "found_money");
  });

  it("Start over returns to the scan screen", async () => {
    await withScanResults([found({})]);
    await press("Start over");
    expect(screen.getByText("Discover")).toBeTruthy();
  });
});

describe("Discover, edges", () => {
  it("a result matching a tracked subscription by catalog slug alone (different name) is still 'already tracked'", async () => {
    // The seed tracks Netflix with serviceSlug "netflix"; the email names it differently.
    await withScanResults([found({ name: "NETFLIX.COM Premium", serviceId: "netflix" })]);
    expect(screen.getByText("Already tracked")).toBeTruthy();
    expect(screen.getByRole("checkbox", { name: "Select NETFLIX.COM Premium" }).props.accessibilityState).toMatchObject({ checked: false });
  });

  it("a medium-confidence result shows its confidence; a cancelled subscription does not count as already tracked", async () => {
    resetFakes({ rows: [{ ...tracked(1)[0]!, name: "Hulu", status: "cancelled" }] });
    await withScanResults([found({ name: "Hulu", confidence: "medium" })]);
    expect(screen.getByText("medium")).toBeTruthy();
    expect(screen.queryByText("Already tracked")).toBeNull();
    expect(screen.getByRole("checkbox", { name: "Deselect Hulu" })).toBeTruthy();
  });

  it("a failed inbox listing or disconnect never breaks the screen", async () => {
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID = "client.apps.googleusercontent.com";
    mockGmail.list.mockRejectedValueOnce(new Error("keychain locked"));
    await renderScreen(<DiscoverScreen />);
    expect(screen.getByRole("button", { name: "Connect Gmail" })).toBeTruthy();

    mockGmail.list.mockResolvedValue([{ address: "a@gmail.test", token: "1" }]);
    mockGmail.disconnect.mockRejectedValueOnce(new Error("revoke failed"));
    await renderScreen(<DiscoverScreen />);
    await press("Disconnect a@gmail.test");
    expect(screen.queryByText("a@gmail.test")).toBeNull();
  });

  it("reconnecting an inbox that is already listed does not list it twice", async () => {
    mockGmail.list.mockResolvedValue([{ address: "me@gmail.test", token: "t" }]);
    mockGmail.connect.mockResolvedValueOnce({ address: "me@gmail.test", token: "t2" });
    mockGmail.scan.mockImplementation(() => new Promise(() => {})); // stays scanning
    mockAuth.response = { type: "success", url: "zeno://auth?code=3" };
    await renderScreen(<DiscoverScreen />);
    expect(screen.getAllByText("me@gmail.test")).toHaveLength(1);
  });

  it("a catalog match is saved under its catalog slug, its category mapped to the app's", async () => {
    resetFakes({ rows: [] });
    const cases = [
      ["netflix", "entertainment"], ["xbox-game-pass-ultimate", "entertainment"], ["spotify-premium", "entertainment"],
      ["chatgpt-plus", "ai_tools"], ["adobe-creative-cloud", "productivity"], ["peloton", "health"], ["ynab", "finance"],
      ["duolingo-plus", "education"], ["icloud-plus", "developer_tools"], ["nordpass", "developer_tools"], ["patreon", "other"]
    ] as const;
    useAuthStore.setState({ plan: "pro" });
    await withScanResults(cases.map(([id]) => found({ name: `Found ${id}`, serviceId: id })));
    await press(`Add ${cases.length} subscriptions`);
    await confirmDates();
    const saved = new Map([...fakeStorage.rows.values()].map((s) => [s.name, s]));
    for (const [id, category] of cases) {
      expect([id, saved.get(`Found ${id}`)?.serviceSlug, saved.get(`Found ${id}`)?.category]).toEqual([id, services.find((x) => x.id === id)!.slug, category]);
    }
  });

  it("on a phone the picked file is read from its uri (no web File object)", async () => {
    const csvText = ["Date,Description,Amount", `${iso(-75).slice(0, 10)},HULU,-7.99`, `${iso(-45).slice(0, 10)},HULU,-7.99`, `${iso(-15).slice(0, 10)},HULU,-7.99`].join("\n");
    const fetchSpy = jest.spyOn(globalThis, "fetch").mockResolvedValue({ text: async () => csvText } as Response);
    mockPick.mockResolvedValue({ canceled: false, assets: [{ uri: "file:///cache/stmt.csv" }] });
    await renderScreen(<DiscoverScreen />);
    await press("Import CSV file");
    expect(fetchSpy).toHaveBeenCalledWith("file:///cache/stmt.csv");
    expect(screen.getByText(/^Found \d+ subscriptions$/)).toBeTruthy();
    fetchSpy.mockRestore();
  });

  it("on Android the confirmation is a toast, not an alert", async () => {
    const toast = jest.spyOn(ToastAndroid, "show").mockImplementation(() => {});
    const os = jest.replaceProperty(Platform, "OS", "android");
    try {
      await withScanResults([found({ name: "Spotify" })]);
      await press("Add 1 subscription");
      await confirmDates();
      expect(toast).toHaveBeenCalledWith("Added 1 subscription.", ToastAndroid.SHORT);
      expect(alert).toHaveBeenCalledTimes(1);
    } finally {
      // Only what this test replaced: the file-level Alert spy must survive.
      os.restore();
      toast.mockRestore();
    }
  });
});

describe("Discover, editing a result (F113)", () => {
  const open = async () => {
    await withScanResults([found({ name: "Spotify", amount: 11.99, nextRenewal: "2026-11-05T00:00:00.000Z" })]);
    await press("Edit Spotify");
  };
  const type = (label: string, text: string) => fireEvent.changeText(screen.getByLabelText(label), text);
  // Like a keyboard: each keystroke edits what the field CURRENTLY shows (after
  // the last re-render), not the string the test has in mind.
  const keys = (label: string, chars: string) => {
    for (const ch of chars) type(label, `${screen.getByLabelText(label).props.value}${ch}`);
  };
  const backspace = (label: string, times: number) => {
    for (let i = 0; i < times; i += 1) type(label, String(screen.getByLabelText(label).props.value).slice(0, -1));
  };

  it("the amount can be typed with cents, keystroke by keystroke", async () => {
    await open();
    backspace("Amount", 5); // "11.99" -> ""
    keys("Amount", "9.99");
    expect(screen.getByLabelText("Amount").props.value).toBe("9.99");
    await press("Save");
    expect(screen.getByText("$9.99")).toBeTruthy();
  });

  it("the renewal date can be cleared and retyped without crashing, and partial input is never rewritten", async () => {
    await open();
    expect(() => {
      backspace("Next renewal date", 10); // "2026-11-05" -> "" one key at a time
      keys("Next renewal date", "2026-12-01");
    }).not.toThrow();
    expect(screen.getByLabelText("Next renewal date").props.value).toBe("2026-12-01");
  });

  it("an incomplete or impossible date cannot be saved, and says why", async () => {
    await open();
    backspace("Next renewal date", 10);
    keys("Next renewal date", "2026-1");
    expect(screen.getByLabelText("Next renewal date").props.value).toBe("2026-1");
    expect(screen.getByText("Use YYYY-MM-DD")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save" }).props.accessibilityState).toMatchObject({ disabled: true });
    type("Next renewal date", "2000-02-01");
    expect(screen.getByText("Choose today or a future renewal date")).toBeTruthy();
    type("Next renewal date", "2026-02-30");
    expect(screen.getByRole("button", { name: "Save" }).props.accessibilityState).toMatchObject({ disabled: true });
  });

  it("name and cycle edits are saved; Cancel discards", async () => {
    await open();
    type("Service name", "Spotify Duo");
    await press("annual");
    await press("Save");
    expect(screen.getByText("Spotify Duo")).toBeTruthy();
    expect(screen.getByText("annual")).toBeTruthy();
    await press("Edit Spotify Duo");
    type("Service name", "Discarded");
    await press("Cancel");
    expect(screen.queryByText("Discarded")).toBeNull();
  });
});

describe("F244: arriving from the quick-pick arc", () => {
  it("?action=csv opens the file picker once and clears the param", async () => {
    routeParams.current = { action: "csv" };
    mockPick.mockResolvedValueOnce({ canceled: true, assets: [] });
    await renderScreen(<DiscoverScreen />, { settleMs: 300 });
    expect(mockPick).toHaveBeenCalledTimes(1);
    expect(routerMock.setParams).toHaveBeenCalledWith({ action: undefined });
  });

  it("?action=email starts the Gmail connect once", async () => {
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID = "client.apps.googleusercontent.com";
    routeParams.current = { action: "email" };
    await renderScreen(<DiscoverScreen />, { settleMs: 300 });
    expect(mockAuth.prompt).toHaveBeenCalledTimes(1);
    expect(routerMock.setParams).toHaveBeenCalledWith({ action: undefined });
  });

  it("?action=email in a build with no Gmail says so, and offers CSV instead of opening Google", async () => {
    routeParams.current = { action: "email" };
    await renderScreen(<DiscoverScreen />, { settleMs: 300 });
    expect(screen.getByText("Gmail is unavailable in this build. Try a CSV statement instead.")).toBeTruthy();
    expect(mockAuth.prompt).not.toHaveBeenCalled();
  });

  it("?action=email before Google's request is ready says to try again in a moment", async () => {
    process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID = "client.apps.googleusercontent.com";
    mockAuth.request = null;
    routeParams.current = { action: "email" };
    await renderScreen(<DiscoverScreen />, { settleMs: 300 });
    expect(screen.getByText("Gmail is still loading. Try again in a moment.")).toBeTruthy();
    expect(mockAuth.prompt).not.toHaveBeenCalled();
  });

  it("any other value does nothing", async () => {
    routeParams.current = { action: "nope" };
    await renderScreen(<DiscoverScreen />, { settleMs: 300 });
    expect(mockPick).not.toHaveBeenCalled();
    expect(mockAuth.prompt).not.toHaveBeenCalled();
  });
});

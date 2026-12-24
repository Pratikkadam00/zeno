import { act, fireEvent, screen } from "@testing-library/react-native";
import { BackHandler, Linking, Platform, StyleSheet } from "react-native";
import LoginScreen from "../../app/login";
import { renderScreen, resetFakes, routerMock, unnamedControls } from "../test-support/screen-harness";

/**
 * P3.8e-2: the sign-in screen (app/login.tsx). The auth store is faked (its
 * own suites cover every flow); this covers the screen's gate, its states and
 * what it calls.
 */
jest.mock("../storage/database", () => jest.requireActual("../test-support/screen-fakes").fakeDatabaseModule);
jest.mock("../storage/subscription-repository", () => jest.requireActual("../test-support/screen-fakes").fakeRepositoryModule);
jest.mock("../fx/rates", () => jest.requireActual("../test-support/screen-fakes").fakeFxModule);
jest.mock("../notifications/notificationService", () => jest.requireActual("../test-support/screen-fakes").fakeNotificationsModule);
jest.mock("expo-router", () => jest.requireActual("../test-support/screen-fakes").fakeExpoRouterModule);
jest.mock("../auth/authStore", () => {
  const { create } = jest.requireActual("zustand");
  return { useAuthStore: create(() => ({})) };
});
/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const { useAuthStore } = require("../auth/authStore") as { useAuthStore: { setState: (s: object) => void; getState: () => Record<string, jest.Mock> } };

const openURL = jest.spyOn(Linking, "openURL").mockResolvedValue(true);

beforeEach(() => {
  jest.useFakeTimers();
  resetFakes();
  openURL.mockClear();
  useAuthStore.setState({
    status: "anonymous", isAuthenticated: false, error: null,
    loginWithMagicLink: jest.fn(async () => {}),
    verifyMagicCode: jest.fn(async () => {}),
    loginWithDemoAccount: jest.fn(async () => {}),
    loginWithReviewAccount: jest.fn(async () => {}),
    loginWithApple: jest.fn(async () => {}),
    loginWithGoogle: jest.fn(async () => {}),
    continueLocalOnly: jest.fn(async () => {})
  });
  routerMock.canGoBack.mockReturnValue(true);
});
afterEach(() => jest.useRealTimers());

const open = () => renderScreen(<LoginScreen />, { settleMs: 300 });
const consent = () => screen.getByRole("checkbox", { name: /^I am at least 16 years old/ });
const agree = async () => { await act(async () => { fireEvent.press(consent()); }); };
const press = async (name: string) => {
  await act(async () => { fireEvent.press(screen.getAllByRole("button", { name }).at(-1)!); });
};
const disabled = (name: string) => screen.getAllByRole("button", { name }).at(-1)!.props.accessibilityState?.disabled;
const store = () => useAuthStore.getState();

describe("login, the consent gate", () => {
  it("every sign-in is disabled until the 16+ / Terms box is ticked; every control is named", async () => {
    const r = await open();
    expect(consent().props.accessibilityState).toMatchObject({ checked: false });
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Email address"), "me@x.com"); });
    expect(disabled("Send sign-in link")).toBe(true);
    expect(disabled("Continue with Apple")).toBe(true);
    expect(disabled("Continue with Google")).toBe(true);
    await press("Send sign-in link");
    await act(async () => { fireEvent(screen.getByLabelText("Email address"), "submitEditing"); });
    expect(store().loginWithMagicLink).not.toHaveBeenCalled();
    expect(unnamedControls(r.toJSON() as never)).toEqual([]);
    await agree();
    expect(consent().props.accessibilityState).toMatchObject({ checked: true });
    expect(disabled("Send sign-in link")).toBe(false);
    await agree();
    expect(consent().props.accessibilityState).toMatchObject({ checked: false });
  });

  it("the consent sentence may shrink, so it wraps inside the screen on a narrow phone", async () => {
    await open();
    // In a row, a Text without flex never wraps: on a 360dp phone the sentence
    // ran past the right edge (device sweep, 2026-12-24).
    const sentence = screen.getByText(/^I'm at least 16 and agree to the/);
    expect(StyleSheet.flatten(sentence.props.style)).toMatchObject({ flex: 1 });
  });

  it("the Terms and Privacy links open the site's legal pages", async () => {
    await open();
    const [terms, privacy] = screen.getAllByRole("link");
    await act(async () => { fireEvent.press(terms!); });
    expect(openURL).toHaveBeenLastCalledWith(expect.stringMatching(/^https:\/\/.+\/legal\/terms$/));
    await act(async () => { fireEvent.press(privacy!); });
    expect(openURL).toHaveBeenLastCalledWith(expect.stringMatching(/^https:\/\/.+\/legal\/privacy$/));
  });
});

describe("login, the magic link", () => {
  it("an email needs an @ and more than 3 characters", async () => {
    await open();
    await agree();
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Email address"), "abc"); });
    expect(disabled("Send sign-in link")).toBe(true);
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Email address"), "a@b."); });
    expect(disabled("Send sign-in link")).toBe(false);
  });

  it("sends the link and says to check the email (from the button or the keyboard)", async () => {
    await open();
    await agree();
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Email address"), "me@x.com"); });
    await press("Send sign-in link");
    expect(store().loginWithMagicLink).toHaveBeenCalledWith("me@x.com");
    expect(screen.getByText("We emailed you a 6-digit code. Enter it below.")).toBeTruthy();
    await act(async () => { fireEvent(screen.getByLabelText("Email address"), "submitEditing"); });
    expect(store().loginWithMagicLink).toHaveBeenCalledTimes(2);
  });

  it("after sending, asks for the 6-digit code from the email and signs in with it", async () => {
    await open();
    await agree();
    expect(screen.queryByLabelText("6-digit sign-in code")).toBeNull();
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Email address"), "me@x.com"); });
    await press("Send sign-in link");
    // The send button now offers a fresh code, and the code button waits for six digits.
    expect(screen.getByText("Send a new code")).toBeTruthy();
    expect(disabled("Sign in with code")).toBe(true);
    await act(async () => { fireEvent.changeText(screen.getByLabelText("6-digit sign-in code"), "12 34a5"); });
    expect(screen.getByLabelText("6-digit sign-in code").props.value).toBe("12345");
    expect(disabled("Sign in with code")).toBe(true);
    await press("Sign in with code");
    expect(store().verifyMagicCode).not.toHaveBeenCalled();
    await act(async () => { fireEvent.changeText(screen.getByLabelText("6-digit sign-in code"), "123456"); });
    expect(disabled("Sign in with code")).toBe(false);
    await press("Sign in with code");
    expect(store().verifyMagicCode).toHaveBeenCalledWith("123456");
  });

  it("the keyboard's done key signs in too, but only once all six digits are there", async () => {
    await open();
    await agree();
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Email address"), "me@x.com"); });
    await press("Send sign-in link");
    await act(async () => { fireEvent.changeText(screen.getByLabelText("6-digit sign-in code"), "123"); });
    await act(async () => { fireEvent(screen.getByLabelText("6-digit sign-in code"), "submitEditing"); });
    expect(store().verifyMagicCode).not.toHaveBeenCalled();
    await act(async () => { fireEvent.changeText(screen.getByLabelText("6-digit sign-in code"), "654321"); });
    await act(async () => { fireEvent(screen.getByLabelText("6-digit sign-in code"), "submitEditing"); });
    expect(store().verifyMagicCode).toHaveBeenCalledWith("654321");
  });

  it("a wrong code shows the store's message and leaves the code box open", async () => {
    store().verifyMagicCode!.mockImplementation(async () => {
      useAuthStore.setState({ error: "Invalid or expired magic link." });
      throw new Error("Invalid or expired magic link.");
    });
    await open();
    await agree();
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Email address"), "me@x.com"); });
    await press("Send sign-in link");
    await act(async () => { fireEvent.changeText(screen.getByLabelText("6-digit sign-in code"), "000000"); });
    await press("Sign in with code");
    expect(screen.getByText("Invalid or expired magic link.")).toBeTruthy();
    expect(screen.getByLabelText("6-digit sign-in code")).toBeTruthy();
  });

  it("a failure shows the store's message, not the success line", async () => {
    store().loginWithMagicLink!.mockImplementation(async () => {
      useAuthStore.setState({ error: "Too many requests." });
      throw new Error("Too many requests.");
    });
    await open();
    await agree();
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Email address"), "me@x.com"); });
    await press("Send sign-in link");
    expect(screen.getByText("Too many requests.")).toBeTruthy();
    expect(screen.queryByText("We emailed you a 6-digit code. Enter it below.")).toBeNull();
  });

  it("while a request is in flight, the form is locked and a spinner covers it", async () => {
    let finish: () => void = () => {};
    store().loginWithMagicLink!.mockImplementation(() => new Promise<void>((resolve) => { finish = resolve; }));
    await open();
    await agree();
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Email address"), "me@x.com"); });
    await press("Send sign-in link");
    expect(screen.getByLabelText("Email address").props.editable).toBe(false);
    expect(disabled("Continue with Google")).toBe(true);
    await act(async () => { finish(); });
    expect(screen.getByLabelText("Email address").props.editable).toBe(true);
  });

  it("the store's own loading state locks it too", async () => {
    useAuthStore.setState({ status: "pending" });
    await open();
    await agree();
    expect(disabled("Continue with Google")).toBe(true);
  });
});

describe("login, the other ways in", () => {
  it("Apple, Google and (in development) the demo account each call the store, failures stay on screen", async () => {
    store().loginWithGoogle!.mockRejectedValueOnce(new Error("cancelled"));
    await open();
    await agree();
    await press("Continue with Apple");
    expect(store().loginWithApple).toHaveBeenCalledTimes(1);
    await press("Continue with Google");
    expect(store().loginWithGoogle).toHaveBeenCalledTimes(1);
    await press("Developer login");
    expect(store().loginWithDemoAccount).toHaveBeenCalledWith("demo@zeno.local", expect.any(String));
  });

  it("Apple and demo failures are swallowed too (the store shows them)", async () => {
    store().loginWithApple!.mockRejectedValueOnce(new Error("x"));
    store().loginWithDemoAccount!.mockRejectedValueOnce(new Error("x"));
    await open();
    await agree();
    await press("Continue with Apple");
    await press("Developer login");
    expect(screen.getByRole("button", { name: "Developer login" })).toBeTruthy();
  });

  it("the store-review sign-in is folded away, needs the consent tick, and sends what was typed", async () => {
    const r = await open();
    expect(screen.queryByLabelText("Reviewer password")).toBeNull();
    const toggle = screen.getByRole("button", { name: "App store reviewer sign-in" });
    expect(toggle.props.accessibilityState).toMatchObject({ expanded: false });
    await act(async () => { fireEvent.press(toggle); });
    expect(screen.getByRole("button", { name: "App store reviewer sign-in" }).props.accessibilityState).toMatchObject({ expanded: true });
    expect(screen.getByLabelText("Reviewer password").props.secureTextEntry).toBe(true);
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Reviewer email"), "review@zenoapp.in"); });
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Reviewer password"), "the-review-password"); });
    expect(disabled("Sign in as reviewer")).toBe(true);
    expect(screen.getByText("Tick the box above first.")).toBeTruthy();
    await press("Sign in as reviewer");
    await act(async () => { fireEvent(screen.getByLabelText("Reviewer password"), "submitEditing"); });
    expect(store().loginWithReviewAccount).not.toHaveBeenCalled();
    await agree();
    expect(disabled("Sign in as reviewer")).toBe(false);
    expect(screen.queryByText("Tick the box above first.")).toBeNull();
    await press("Sign in as reviewer");
    expect(store().loginWithReviewAccount).toHaveBeenCalledWith("review@zenoapp.in", "the-review-password");
    await act(async () => { fireEvent(screen.getByLabelText("Reviewer password"), "submitEditing"); });
    expect(store().loginWithReviewAccount).toHaveBeenCalledTimes(2);
    expect(unnamedControls(r.toJSON() as never)).toEqual([]);
  });

  it("a reviewer sign-in failure stays on screen (the store shows it), and a blank password cannot be sent", async () => {
    store().loginWithReviewAccount!.mockRejectedValueOnce(new Error("Invalid review account credentials."));
    await open();
    await agree();
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "App store reviewer sign-in" })); });
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Reviewer email"), "review@zenoapp.in"); });
    expect(disabled("Sign in as reviewer")).toBe(true);
    await act(async () => { fireEvent.changeText(screen.getByLabelText("Reviewer password"), "wrong"); });
    await press("Sign in as reviewer");
    expect(store().loginWithReviewAccount).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Sign in as reviewer" })).toBeTruthy();
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "App store reviewer sign-in" })); });
    expect(screen.queryByLabelText("Reviewer password")).toBeNull();
  });

  it("F132: Android offers no Apple sign-in (it could only fail there)", async () => {
    const os = jest.replaceProperty(Platform, "OS", "android");
    try {
      await open();
      expect(screen.queryByRole("button", { name: "Continue with Apple" })).toBeNull();
      expect(screen.getByRole("button", { name: "Continue with Google" })).toBeTruthy();
    } finally {
      os.restore();
    }
  });

  it("once signed in, it goes to the ledger", async () => {
    useAuthStore.setState({ isAuthenticated: true });
    await open();
    expect(routerMock.replace).toHaveBeenCalledWith("/dashboard");
  });
});

describe("F243: the screen is not a dead end", () => {
  it("offers Continue without an account, which marks the device local-only and opens the ledger", async () => {
    await open();
    await press("Continue without an account");
    expect(store().continueLocalOnly).toHaveBeenCalledTimes(1);
    expect(routerMock.replace).toHaveBeenCalledWith("/dashboard");
  });

  it("the guest option needs no consent tick, because it creates no account", async () => {
    await open();
    expect(disabled("Continue without an account")).toBeFalsy();
  });

  it("but is locked while a sign-in is in flight, like every other control", async () => {
    useAuthStore.setState({ status: "pending" });
    await open();
    expect(disabled("Continue without an account")).toBe(true);
    await press("Continue without an account");
    expect(store().continueLocalOnly).not.toHaveBeenCalled();
  });

  // Onboarding's last slide: sign-in and the guest route side by side.
  const LAST_SLIDE = { pathname: "/", params: { step: "3" } };

  it("Back goes to onboarding's last slide for someone who cannot use the app, even with a stack to pop (a pop would bounce straight back here)", async () => {
    routerMock.canGoBack.mockReturnValue(true);
    await open();
    await press("Back");
    expect(routerMock.back).not.toHaveBeenCalled();
    expect(routerMock.replace).toHaveBeenCalledWith(LAST_SLIDE);
  });

  it("Back pops the stack for someone who can use the app (local-only), when there is one", async () => {
    useAuthStore.setState({ status: "local_only" });
    await open();
    await press("Back");
    expect(routerMock.back).toHaveBeenCalledTimes(1);
    expect(routerMock.replace).not.toHaveBeenCalledWith(LAST_SLIDE);
  });

  it("and goes to onboarding for them when there is nothing to pop", async () => {
    useAuthStore.setState({ status: "local_only" });
    routerMock.canGoBack.mockReturnValue(false);
    await open();
    await press("Back");
    expect(routerMock.back).not.toHaveBeenCalled();
    expect(routerMock.replace).toHaveBeenCalledWith(LAST_SLIDE);
  });

  it("the phone's back button follows the same rule, and is consumed", async () => {
    const listen = jest.spyOn(BackHandler, "addEventListener");
    await open();
    const registered = listen.mock.calls.find(([event]) => event === "hardwareBackPress");
    expect(registered).toBeDefined();
    let handled: unknown;
    await act(async () => { handled = (registered![1] as () => unknown)(); });
    expect(routerMock.replace).toHaveBeenCalledWith(LAST_SLIDE);
    expect(routerMock.back).not.toHaveBeenCalled();
    // true: the event did not fall through to the OS, which would leave the app.
    expect(handled).toBe(true);
    listen.mockRestore();
  });

  it("names both controls for a screen reader, and keeps every control named", async () => {
    const r = await open();
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Continue without an account" })).toBeTruthy();
    expect(unnamedControls(r.toJSON() as never)).toEqual([]);
  });
});

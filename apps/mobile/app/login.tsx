import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuthStore } from "../src/auth/authStore";
import { getLegalUrls } from "../src/config/site";
import { openExternalUrl } from "../src/utils/external-link";
import { useZenoTheme } from "../src/theme/theme-provider";
import { fonts } from "../src/theme/zeno";
import type { ThemeTokens } from "../src/theme/tokens";
import { spacing } from "../src/theme/spacing";
import { type } from "../src/theme/typography";
import { withAlpha } from "../src/utils/subscription-ui";

const { terms: TERMS_URL, privacy: PRIVACY_URL } = getLegalUrls();
// Minimum age to use Zeno. Matches the Privacy Policy (Children's Privacy) and
// keeps us clear of COPPA (under-13) and most minor-data regimes.
const MINIMUM_AGE = 16;
// The email carries a link and a code. Mail apps often drop a link that opens
// an app, so the message names the code, which always arrives.
const CODE_SENT_MESSAGE = "We emailed you a 6-digit code. Enter it below.";

// Brand button colors — intentionally theme-invariant (Apple/Google guidelines).
const APPLE_BUTTON_BG = "#FFFFFF";
const APPLE_BUTTON_TEXT = "#000000";
const GOOGLE_BRAND_BLUE = "#4285F4";

export default function LoginScreen() {
  const { theme } = useZenoTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const {
    status,
    isAuthenticated,
    error,
    loginWithMagicLink,
    verifyMagicCode,
    loginWithDemoAccount,
    loginWithReviewAccount,
    loginWithApple,
    loginWithGoogle,
    continueLocalOnly
  } = useAuthStore();

  const [email, setEmail] = useState("");
  // Only pre-fill the demo credentials in development builds; in production the
  // server disables demo login anyway, and we don't ship the values in the bundle UI.
  const demoEmail = __DEV__ ? "demo@zeno.local" : "";
  const demoPassword = __DEV__ ? "Zeno-Demo-2026!" : "";
  const [message, setMessage] = useState<string | null>(null);
  const [activeProvider, setActiveProvider] = useState<"magic" | "code" | "demo" | "review" | "apple" | "google" | null>(null);
  // After the email is sent, the screen asks for the 6-digit code in it. The
  // link in the same email still works where a mail app keeps it.
  const [codeSent, setCodeSent] = useState(false);
  const [code, setCode] = useState("");
  // The store-review account (Google Play / App Store reviewers, who cannot
  // read an inbox): hidden behind a small link, an address and a password the
  // server holds. Nothing about the account is in the app.
  const [reviewOpen, setReviewOpen] = useState(false);
  const [reviewEmail, setReviewEmail] = useState("");
  const [reviewPassword, setReviewPassword] = useState("");
  // Age + consent gate: must be checked before any sign-in method is enabled.
  const [ageConfirmed, setAgeConfirmed] = useState(false);

  const isBusy = status === "loading" || status === "pending" || activeProvider !== null;
  const canSubmitEmail = useMemo(
    () => email.trim().length > 3 && email.includes("@") && ageConfirmed && !isBusy,
    [email, ageConfirmed, isBusy]
  );
  const canSubmitCode = codeSent && code.replace(/\D/g, "").length === 6 && !isBusy;
  const canSubmitReview = reviewEmail.includes("@") && reviewPassword.length > 0 && ageConfirmed && !isBusy;
  const canSubmitDemo = useMemo(
    () => demoEmail.trim().length > 3 && demoPassword.length > 0 && ageConfirmed && !isBusy,
    [demoEmail, demoPassword, ageConfirmed, isBusy]
  );

  useEffect(() => {
    if (isAuthenticated) {
      router.replace("/dashboard");
    }
  }, [isAuthenticated]);

  async function handleMagicLink() {
    if (!canSubmitEmail) {
      return;
    }

    setActiveProvider("magic");
    setMessage(null);
    try {
      await loginWithMagicLink(email);
      setCode("");
      setCodeSent(true);
      setMessage(CODE_SENT_MESSAGE);
    } catch {
      // authStore already surfaces the failure via `error` state (rendered
      // below); rethrowing here would just be an unhandled promise rejection
      // since nothing awaits this onPress handler's return value.
    } finally {
      setActiveProvider(null);
    }
  }

  async function handleCode() {
    if (!canSubmitCode) {
      return;
    }
    setActiveProvider("code");
    try {
      await verifyMagicCode(code);
    } catch {
      // See handleMagicLink — authStore already surfaces the error via state.
    } finally {
      setActiveProvider(null);
    }
  }

  // Apple, Google and the demo account are reached only through their buttons,
  // which are disabled until consent is given and while anything is in flight.
  // (The magic link also has the keyboard's send key, hence its own guard.)
  async function handleApple() {
    setActiveProvider("apple");
    setMessage(null);
    try {
      await loginWithApple();
    } catch {
      // See handleMagicLink — authStore already surfaces the error via state.
    } finally {
      setActiveProvider(null);
    }
  }

  async function handleDemoLogin() {
    setActiveProvider("demo");
    setMessage(null);
    try {
      await loginWithDemoAccount(demoEmail, demoPassword);
    } catch {
      // See handleMagicLink — authStore already surfaces the error via state.
    } finally {
      setActiveProvider(null);
    }
  }

  async function handleReviewLogin() {
    if (!canSubmitReview) {
      return;
    }
    setActiveProvider("review");
    setMessage(null);
    try {
      await loginWithReviewAccount(reviewEmail, reviewPassword);
    } catch {
      // See handleMagicLink — authStore already surfaces the error via state.
    } finally {
      setActiveProvider(null);
    }
  }

  async function handleGoogle() {
    setActiveProvider("google");
    setMessage(null);
    try {
      await loginWithGoogle();
    } catch {
      // See handleMagicLink — authStore already surfaces the error via state.
    } finally {
      setActiveProvider(null);
    }
  }

  function openLink(url: string): void {
    void openExternalUrl(url);
  }

  // F243: this screen was a dead end. Reached from onboarding it sat on the
  // stack and the phone's back button popped to the slide it came from.
  // Reached the way the app itself sends you here (the root layout's
  // `router.replace("/login")`, as after "Exit local-only mode") the screen
  // beneath was the ledger, and a pop landed on it only for the layout to see
  // "cannot use the app" and replace straight back to sign-in: measured on the
  // device as back doing nothing. So a pop is never the answer for someone who
  // cannot use the app; onboarding is, where every way in is offered. Someone
  // who CAN use it (local-only, signed in) is popped, which is where they were.
  const canUseApp = isAuthenticated || status === "local_only";
  function handleBack(): void {
    if (canUseApp && router.canGoBack()) {
      router.back();
    } else {
      // The last slide: sign-in and "continue without an account" side by
      // side, which is the choice they came from. Slide one would be two
      // taps away from it (the nightly run measured exactly that).
      router.replace({ pathname: "/", params: { step: "3" } });
    }
  }

  // The phone's back button follows the same rule, for the same reason.
  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      handleBack();
      return true;
    });
    return () => subscription.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handleBack reads the latest status on each press
  }, [canUseApp]);

  // The control is disabled while a sign-in is in flight (`disabled={isBusy}`
  // below, tested), so no guard is repeated here: a line that cannot run is a
  // line that cannot be tested.
  async function handleContinueLocalOnly(): Promise<void> {
    await continueLocalOnly();
    router.replace("/dashboard");
  }

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.keyboard}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.topSection}>
            <View style={styles.backRow}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back"
                hitSlop={8}
                onPress={handleBack}
                style={({ pressed }) => [styles.backButton, { opacity: pressed ? 0.6 : 1 }]}
              >
                <Text style={styles.backText}>{"← Back"}</Text>
              </Pressable>
            </View>
            <View style={styles.brandBlock}>
              <View style={styles.iconContainer} accessible={false} importantForAccessibility="no-hide-descendants">
                <Text style={styles.brandIcon}>Z</Text>
              </View>
              <Text style={styles.appName}>Zeno</Text>
              <Text style={styles.tagline}>Know what you pay.</Text>
            </View>

            <View style={styles.formSection}>
          <View style={styles.bottomSection}>
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{ checked: ageConfirmed }}
              accessibilityLabel={`I am at least ${MINIMUM_AGE} years old and agree to the Terms and Privacy Policy`}
              onPress={() => setAgeConfirmed((prev) => !prev)}
              style={styles.consentRow}
            >
              <View style={[styles.checkbox, ageConfirmed ? styles.checkboxChecked : null]}>
                {ageConfirmed ? <Text style={styles.checkboxTick} accessible={false}>{"✓"}</Text> : null}
              </View>
              <Text style={[styles.privacyTextBase, styles.consentText]}>
                {`I'm at least ${MINIMUM_AGE} and agree to the`}
                <Text accessibilityRole="link" onPress={() => openLink(TERMS_URL)} style={styles.privacyLink}>
                  {" Terms"}
                </Text>
                <Text style={styles.privacyTextBase}> and </Text>
                <Text accessibilityRole="link" onPress={() => openLink(PRIVACY_URL)} style={styles.privacyLink}>
                  Privacy Policy
                </Text>
              </Text>
            </Pressable>
          </View>
          <Text style={styles.signHint}>SIGN THE LINE TO CONTINUE</Text>

              <View style={styles.inputBlock}>
                <Text style={styles.fieldLabel}>Email</Text>
                <View style={styles.inputContainer}>
                  <Text style={styles.inputIcon} accessible={false}>{"✉"}</Text>
                  <TextInput
                    accessibilityLabel="Email address"
                    autoCapitalize="none"
                    autoComplete="email"
                    autoCorrect={false}
                    cursorColor={theme.primary}
                    editable={!isBusy}
                    keyboardType="email-address"
                    onChangeText={setEmail}
                    onSubmitEditing={handleMagicLink}
                    placeholder="you@example.com"
                    placeholderTextColor={theme.quietText}
                    returnKeyType="send"
                    selectionColor={theme.primary}
                    style={styles.input}
                    value={email}
                  />
                </View>

                {message ? (
                  <View style={styles.successState}>
                    <Text style={styles.successText} accessible={false}>
                      {"✓"}
                    </Text>
                    <Text style={styles.successMessage}>{message}</Text>
                  </View>
                ) : null}

                {codeSent ? (
                  <>
                    <Text style={styles.fieldLabel}>6-digit code</Text>
                    <View style={styles.inputContainer}>
                    <Text style={styles.inputIcon} accessible={false}>{"#"}</Text>
                    <TextInput
                      accessibilityLabel="6-digit sign-in code"
                      autoComplete="one-time-code"
                      autoCorrect={false}
                      cursorColor={theme.primary}
                      editable={!isBusy}
                      keyboardType="number-pad"
                      maxLength={6}
                      onChangeText={(value) => setCode(value.replace(/\D/g, ""))}
                      onSubmitEditing={handleCode}
                      placeholder="123456"
                      placeholderTextColor={theme.quietText}
                      returnKeyType="done"
                      selectionColor={theme.primary}
                      style={styles.input}
                      textContentType="oneTimeCode"
                      value={code}
                    />
                    </View>
                  </>
                ) : null}

                {error ? (
                  <View style={styles.errorState}>
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                ) : null}
              </View>

              {codeSent ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ disabled: !canSubmitCode }}
                  disabled={!canSubmitCode}
                  onPress={handleCode}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    {
                      backgroundColor: canSubmitCode ? theme.buttonPrimaryBg : withAlpha(theme.buttonPrimaryBg, 0.4),
                      opacity: pressed ? 0.9 : 1
                    }
                  ]}
                >
                  {activeProvider === "code" ? <ActivityIndicator color={theme.buttonPrimaryText} /> : <Text style={styles.primaryButtonText}>Sign in with code</Text>}
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !canSubmitEmail }}
                disabled={!canSubmitEmail}
                onPress={handleMagicLink}
                style={({ pressed }) => [
                  styles.primaryButton,
                  {
                    backgroundColor: canSubmitEmail ? theme.buttonPrimaryBg : withAlpha(theme.buttonPrimaryBg, 0.4),
                    opacity: pressed ? 0.9 : 1
                  }
                ]}
              >
                {activeProvider === "magic" ? <ActivityIndicator color={theme.buttonPrimaryText} /> : <Text style={styles.primaryButtonText}>{codeSent ? "Send a new code" : "Send sign-in link"}</Text>}
              </Pressable>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerText}>or</Text>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.socialStack}>
                {/* F132: iOS only. On Android this button could only fail ("Sign in
                    with Apple is only available on supported Apple devices"). */}
                {Platform.OS === "ios" ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Continue with Apple"
                  accessibilityState={{ disabled: isBusy || !ageConfirmed }}
                  disabled={isBusy || !ageConfirmed}
                  onPress={handleApple}
                  style={({ pressed }) => [
                    styles.appleButton,
                    {
                      opacity: !ageConfirmed ? 0.5 : pressed ? 0.88 : 1
                    }
                  ]}
                >
                  {activeProvider === "apple" ? <ActivityIndicator color={APPLE_BUTTON_TEXT} /> : (
                    <>
                      <Text style={styles.appleIcon}>Apple</Text>
                      <Text style={styles.appleButtonText}>Continue with Apple</Text>
                    </>
                  )}
                </Pressable>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Continue with Google"
                  accessibilityState={{ disabled: isBusy || !ageConfirmed }}
                  disabled={isBusy || !ageConfirmed}
                  onPress={handleGoogle}
                  style={({ pressed }) => [
                    styles.googleButton,
                    {
                      opacity: !ageConfirmed ? 0.5 : pressed ? 0.88 : 1
                    }
                  ]}
                >
                  {activeProvider === "google" ? <ActivityIndicator color={theme.text} /> : (
                    <>
                      <View style={styles.googleMark} accessible={false} importantForAccessibility="no-hide-descendants">
                        <Text style={styles.googleMarkText}>G</Text>
                      </View>
                      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6} style={styles.googleButtonText}>Continue with Google</Text>
                    </>
                  )}
                </Pressable>

                {__DEV__ ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Developer login"
                    disabled={isBusy || !canSubmitDemo}
                    onPress={handleDemoLogin}
                    style={({ pressed }) => [
                      styles.devButton,
                      {
                        opacity: pressed ? 0.9 : 1
                      }
                    ]}
                  >
                    {activeProvider === "demo" ? <ActivityIndicator color={theme.text} /> : <Text style={styles.devButtonText}>{"🔧"} Dev login</Text>}
                  </Pressable>
                ) : null}
              </View>
            </View>
          </View>

          <View style={styles.localOnlyBlock}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Continue without an account"
              accessibilityState={{ disabled: isBusy }}
              disabled={isBusy}
              onPress={() => void handleContinueLocalOnly()}
              style={({ pressed }) => [styles.localOnlyLink, { opacity: pressed ? 0.6 : 1 }]}
            >
              <Text style={styles.localOnlyLinkText}>Continue without an account</Text>
            </Pressable>
            <Text style={styles.localOnlyHint}>
              Tracking, discovery, budgets and export all work on this phone alone. Sync, the AI coach and Family Vault need a sign-in.
            </Text>
          </View>

          <View style={styles.reviewBlock}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="App store reviewer sign-in"
              accessibilityState={{ expanded: reviewOpen }}
              onPress={() => setReviewOpen((open) => !open)}
              style={({ pressed }) => [styles.reviewToggle, { opacity: pressed ? 0.6 : 1 }]}
            >
              <Text style={styles.reviewToggleText}>App store reviewer? Sign in with a password</Text>
            </Pressable>
            {reviewOpen ? (
              <View style={styles.reviewForm}>
                <View style={styles.inputContainer}>
                  <TextInput
                    accessibilityLabel="Reviewer email"
                    autoCapitalize="none"
                    autoComplete="off"
                    autoCorrect={false}
                    cursorColor={theme.primary}
                    editable={!isBusy}
                    keyboardType="email-address"
                    onChangeText={setReviewEmail}
                    placeholder="Reviewer email"
                    placeholderTextColor={theme.quietText}
                    selectionColor={theme.primary}
                    style={styles.input}
                    value={reviewEmail}
                  />
                </View>
                <View style={styles.inputContainer}>
                  <TextInput
                    accessibilityLabel="Reviewer password"
                    autoCapitalize="none"
                    autoComplete="off"
                    autoCorrect={false}
                    cursorColor={theme.primary}
                    editable={!isBusy}
                    onChangeText={setReviewPassword}
                    onSubmitEditing={handleReviewLogin}
                    placeholder="Password"
                    placeholderTextColor={theme.quietText}
                    returnKeyType="go"
                    secureTextEntry
                    selectionColor={theme.primary}
                    style={styles.input}
                    value={reviewPassword}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Sign in as reviewer"
                  accessibilityState={{ disabled: !canSubmitReview }}
                  disabled={!canSubmitReview}
                  onPress={handleReviewLogin}
                  style={({ pressed }) => [
                    styles.primaryButton,
                    {
                      backgroundColor: canSubmitReview ? theme.buttonPrimaryBg : withAlpha(theme.buttonPrimaryBg, 0.4),
                      opacity: pressed ? 0.9 : 1
                    }
                  ]}
                >
                  {activeProvider === "review" ? <ActivityIndicator color={theme.buttonPrimaryText} /> : <Text style={styles.primaryButtonText}>Sign in as reviewer</Text>}
                </Pressable>
                {!ageConfirmed ? <Text style={styles.localOnlyHint}>Tick the box above first.</Text> : null}
              </View>
            ) : null}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {isBusy ? (
        <View style={styles.overlay}>
          <ActivityIndicator size="large" color={theme.primary} />
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function createStyles(theme: ThemeTokens) {
  return StyleSheet.create({
    safeArea: {
      flex: 1,
      backgroundColor: theme.background,
      position: "relative"
    },
    backRow: { flexDirection: "row", marginBottom: 8 },
    // 48 high: the touch-target floor (U3.3), with hitSlop on top.
    backButton: { minHeight: 48, justifyContent: "center", paddingRight: spacing.innerPad },
    backText: { ...type.subheadline, color: theme.primary },
    localOnlyBlock: { alignItems: "center", marginTop: spacing.sectionGap, marginBottom: spacing.innerPad },
    localOnlyLink: { minHeight: 48, justifyContent: "center", paddingHorizontal: spacing.innerPad },
    localOnlyLinkText: { ...type.subheadline, color: theme.primary, textDecorationLine: "underline" },
    localOnlyHint: { ...type.caption1, color: theme.quietText, textAlign: "center", marginTop: 6, paddingHorizontal: spacing.innerPad },
    // Small and last: the reviewer sign-in is for Google's and Apple's reviewers.
    reviewBlock: { alignItems: "stretch", marginBottom: spacing.sectionGap },
    reviewToggle: { minHeight: 48, justifyContent: "center", alignSelf: "center", paddingHorizontal: spacing.innerPad },
    reviewToggleText: { ...type.caption1, color: theme.quietText, textDecorationLine: "underline" },
    reviewForm: { gap: 12 },
    keyboard: {
      flex: 1
    },
    scrollContent: {
      flexGrow: 1,
      justifyContent: "space-between",
      paddingBottom: 40,
      paddingHorizontal: 24
    },
    topSection: {
      flex: 1,
      justifyContent: "center",
      paddingTop: 60
    },
    brandBlock: {
      alignItems: "center",
      marginBottom: 48
    },
    iconContainer: {
      width: 80,
      height: 80,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.primary,
      marginBottom: 20
    },
    brandIcon: {
      color: theme.onPrimary,
      fontSize: 40,
      fontWeight: "800",
      letterSpacing: -2
    },
    appName: {
      color: theme.text,
      fontSize: 28,
      fontWeight: "700",
      letterSpacing: -1
    },
    tagline: {
      ...type.callout,
      color: theme.mutedText,
      marginTop: 4,
      textAlign: "center"
    },
    formSection: {
      gap: spacing.sectionGap - 8
    },
    inputBlock: {
      gap: 8
    },
    fieldLabel: {
      ...type.footnote,
      color: theme.mutedText
    },
    inputContainer: { flexDirection: "row", alignItems: "center", gap: 10, borderWidth: 1, borderColor: theme.ruleStrong, borderRadius: 8, paddingHorizontal: 12, minHeight: 50 },
    inputIcon: {
      fontSize: 16,
      color: theme.mutedText
    },
    input: {
      flex: 1,
      ...type.body,
      color: theme.text,
      paddingVertical: 0
    },
    successState: { flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderBottomWidth: 1, borderColor: theme.rule, paddingVertical: 10, marginTop: 12 },
    successText: { fontFamily: fonts.mono.bold, fontSize: 14, color: theme.stampVerified },
    successMessage: {
      ...type.footnote,
      color: theme.successText
    },
    primaryButton: { width: "100%", borderRadius: 12, paddingVertical: 16, alignItems: "center", justifyContent: "center" },
    primaryButtonText: {
      color: theme.buttonPrimaryText,
      fontSize: 17,
      fontWeight: "600"
    },
    dividerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      marginBottom: 24
    },
    dividerLine: {
      flex: 1,
      height: 0.5,
      backgroundColor: theme.border
    },
    dividerText: { fontFamily: fonts.mono.bold, fontSize: 9.5, letterSpacing: 1.6, textTransform: "uppercase", color: theme.quietText, paddingHorizontal: 10 },
    socialStack: {
      gap: 12
    },
    appleButton: { width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, backgroundColor: APPLE_BUTTON_BG, borderWidth: 1, borderColor: theme.ruleStrong, borderRadius: 12, paddingVertical: 15 },
    appleIcon: {
      color: APPLE_BUTTON_TEXT,
      fontSize: 20,
      fontWeight: "700"
    },
    appleButtonText: {
      color: APPLE_BUTTON_TEXT,
      fontSize: 17,
      fontWeight: "600"
    },
    googleButton: { width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10, borderWidth: 1, borderColor: theme.ruleStrong, borderRadius: 12, paddingVertical: 15, paddingHorizontal: 12 },
    googleMark: {
      width: 22,
      height: 22,
      borderRadius: 11,
      backgroundColor: "#FFFFFF",
      alignItems: "center",
      justifyContent: "center"
    },
    googleMarkText: {
      color: GOOGLE_BRAND_BLUE,
      fontSize: 12,
      fontWeight: "700"
    },
    googleButtonText: {
      flexShrink: 1,
      color: theme.text,
      fontSize: 17,
      fontWeight: "600"
    },
    devButton: {
      width: "100%",
      backgroundColor: theme.surfaceAlt,
      borderRadius: 14,
      paddingVertical: 13,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      marginTop: 4
    },
    devButtonText: {
      color: theme.mutedText,
      fontSize: 15,
      fontWeight: "500"
    },
    errorState: { borderLeftWidth: 3, borderLeftColor: theme.stampAlert, paddingLeft: 12, marginTop: 12 },
    errorText: { fontSize: 13.5, fontFamily: fonts.sans.regular, color: theme.text, lineHeight: 20 },
    signHint: { fontFamily: fonts.mono.bold, fontSize: 9, letterSpacing: 1.4, color: theme.quietText, marginLeft: 2, marginBottom: 14 },
    bottomSection: { marginBottom: 4 },
    privacyTextBase: {
      ...type.caption1,
      color: theme.quietText,
      textAlign: "center"
    },
    privacyLink: {
      color: theme.primary,
      ...type.caption1
    },
    consentRow: { flexDirection: "row", alignItems: "flex-start", gap: 11, minHeight: 48 },
    // In a row, text only wraps when it may shrink: without this the sentence
    // ran past the right edge on a 360dp phone (the most common Android width).
    consentText: { flex: 1, textAlign: "left" },
    checkbox: { width: 22, height: 22, borderRadius: 5, borderWidth: 1.5, borderColor: theme.ruleStrong, alignItems: "center", justifyContent: "center", marginTop: 1 },
    checkboxChecked: {
      backgroundColor: theme.primary,
      borderColor: theme.primary
    },
    checkboxTick: {
      color: theme.onPrimary,
      fontSize: 14,
      fontWeight: "800",
      lineHeight: 16
    },
    overlay: {
      position: "absolute",
      inset: 0,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: theme.overlay
    }
  });
}

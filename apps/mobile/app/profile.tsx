import { useMemo } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { router } from "expo-router";
import { CreditCard, LogOut, ShieldCheck } from "lucide-react-native";
import { useShallow } from "zustand/react/shallow";
import { useAuthStore } from "../src/auth/authStore";
import { useLockStore } from "../src/security/lock-store";
import { ServiceAvatar } from "../src/components/zeno";
import { useZenoTheme } from "../src/theme/theme-provider";
import type { ThemeTokens } from "../src/theme/tokens";
import { fonts, palette } from "../src/theme/zeno";

export default function ProfileScreen() {
  const { theme } = useZenoTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { plan, accountId, email: signedInEmail, status, logout } = useAuthStore(
    useShallow((state) => ({
      plan: state.plan,
      accountId: state.accountId,
      email: state.email,
      status: state.status,
      logout: state.logout
    }))
  );
  const lockEnabled = useLockStore((s) => s.enabled);
  const biometricAvailable = useLockStore((s) => s.biometricAvailable);
  const isLocalOnly = status === "local_only";

  // F125: the signed-in email, never the account id or a made-up address.
  const email = isLocalOnly ? "Local-only mode" : signedInEmail ?? "Signed in";
  const planLabel = plan === "pro" ? "Pro" : plan === "family" ? "Family" : "Free plan";

  const confirmSignOut = () => {
    if (isLocalOnly) {
      Alert.alert(
        "Exit local-only mode",
        "This won't delete your data. You'll return to the welcome screen, where you can sign in or continue locally again.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Exit", style: "destructive", onPress: () => void logout() }
        ]
      );
      return;
    }
    Alert.alert("Sign out", "Are you sure you want to sign out?", [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => void logout() }
    ]);
  };

  return (
    <SafeAreaView style={styles.screen} edges={["bottom"]}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <ServiceAvatar name={email} size={72} shape="circle" color={palette.category.teal} />
          <Text style={styles.email} numberOfLines={1}>{email}</Text>
          <View style={[styles.planBadge, { backgroundColor: plan === "free" ? theme.surfaceAlt : theme.primarySurface }]}>
            <Text style={[styles.planBadgeText, { color: plan === "free" ? theme.mutedText : theme.primary }]}>{planLabel}</Text>
          </View>
        </View>

        <View style={styles.card}>
          <Pressable accessibilityRole="button" accessibilityLabel="Plan and billing" style={styles.row} onPress={() => router.push("/paywall")}>
            <View style={styles.rowIcon}>
              <CreditCard size={17} color={theme.mutedText} strokeWidth={2} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>Plan & billing</Text>
              <Text style={styles.rowSub}>{plan === "free" ? "Upgrade to Pro or Family" : `You're on ${planLabel}`}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>

          <View style={styles.separator} />

          <Pressable accessibilityRole="button" accessibilityLabel="Security" style={styles.row} onPress={() => router.push("/security" as never)}>
            <View style={styles.rowIcon}>
              <ShieldCheck size={17} color={theme.mutedText} strokeWidth={2} />
            </View>
            <View style={styles.rowText}>
              <Text style={styles.rowTitle}>App lock</Text>
              <Text style={styles.rowSub}>{/* F128: said "Face ID + PIN" on every device, biometrics or not. */}
              {lockEnabled ? (biometricAvailable ? "On · PIN + biometrics" : "On · PIN") : "Off"}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        </View>

        <Text style={styles.metaLabel}>ACCOUNT ID</Text>
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.accountId} numberOfLines={isLocalOnly ? 3 : 1}>{isLocalOnly ? "No account — data stays on this device" : accountId ?? "—"}</Text>
          </View>
        </View>

        <View style={styles.privacyNote}>
          <ShieldCheck size={16} color={theme.success} strokeWidth={2} />
          <Text style={styles.privacyText}>Your financial data is encrypted on this device. We never see your bank login.</Text>
        </View>

        <Pressable accessibilityRole="button" accessibilityLabel={isLocalOnly ? "Exit local-only mode" : "Sign out"} style={styles.signOut} onPress={confirmSignOut}>
          <LogOut size={17} color={theme.text} strokeWidth={2} />
          <Text style={styles.signOutText}>{isLocalOnly ? "Exit local-only mode" : "Sign out"}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(theme: ThemeTokens) {
  return StyleSheet.create({
    screen: { flex: 1, backgroundColor: theme.background },
    content: { padding: 20, paddingBottom: 60, gap: 12 },
    header: { alignItems: "center", gap: 10, paddingVertical: 12 },
    email: { fontFamily: fonts.display.bold, fontSize: 20, letterSpacing: -0.4, color: theme.text, maxWidth: "90%" },
    planBadge: { borderWidth: 1, borderColor: theme.ruleStrong, borderRadius: 4, paddingHorizontal: 10, paddingVertical: 4 },
    planBadgeText: { fontFamily: fonts.mono.bold, fontSize: 10, letterSpacing: 1.2, textTransform: "uppercase" as const },
    card: { backgroundColor: theme.card, borderWidth: 1, borderColor: theme.rule, borderRadius: 12, overflow: "hidden" },
    row: { minHeight: 44, flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 14, gap: 14 },
    rowIcon: { width: 30, height: 30, borderRadius: 6, borderWidth: 1, borderColor: theme.ruleStrong, alignItems: "center", justifyContent: "center" },
    rowText: { flex: 1, minWidth: 0 },
    rowTitle: { fontFamily: fonts.sans.semibold, fontSize: 15.5, color: theme.text },
    rowSub: { fontSize: 13, color: theme.mutedText, marginTop: 2 },
    chevron: { fontSize: 22, color: theme.quietText },
    separator: { height: 1, backgroundColor: theme.rule, marginLeft: 60 },
    metaLabel: { fontFamily: fonts.mono.bold, fontSize: 10.5, letterSpacing: 1.8, textTransform: "uppercase" as const, color: theme.quietText, marginTop: 8, marginLeft: 4 },
    accountId: { fontSize: 14, color: theme.mutedText, fontFamily: theme.numberFontFamily },
    privacyNote: { flexDirection: "row", alignItems: "flex-start", gap: 9, marginHorizontal: 20, marginTop: 16, paddingLeft: 12, paddingVertical: 2, borderLeftWidth: 3, borderLeftColor: theme.primary },
    privacyText: { flex: 1, fontSize: 14, color: theme.text, lineHeight: 21 },
    signOut: { marginTop: 8, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, height: 50, borderRadius: 14, backgroundColor: theme.surface, borderWidth: 1, borderColor: theme.border },
    signOutText: { fontSize: 16, fontWeight: "700", color: theme.text }
  });
}

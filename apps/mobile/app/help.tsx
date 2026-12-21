import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { getFeedbackMailto } from "../src/config/site";
import { useZenoTheme } from "../src/theme/theme-provider";
import { fonts } from "../src/theme/zeno";
import { openExternalUrl } from "../src/utils/external-link";

/**
 * C05: Help, by the problem a person actually has. Each topic first says how to
 * fix it in the app, without waiting for anyone, then offers email. Nothing
 * from the ledger goes anywhere: the email opens empty, addressed to Zeno, and
 * the person decides what to write.
 */
type Topic = {
  id: string;
  label: string;
  fix: string;
  action?: { label: string; route: string };
};

const TOPICS: readonly Topic[] = [
  {
    id: "amount",
    label: "Wrong amount",
    fix: "Open the subscription and tap Edit. Change the amount or its currency; the change is kept in its history, and a currency correction is not counted as a price rise.",
    action: { label: "Open your subscriptions", route: "/subscriptions" }
  },
  {
    id: "date",
    label: "Wrong date",
    fix: "Open the subscription and tap Edit to type the right renewal date. Reminders move with it; the old ones are removed.",
    action: { label: "Open your subscriptions", route: "/subscriptions" }
  },
  {
    id: "reminder",
    label: "Reminder missing",
    fix: "A saved date is not a reminder by itself. Check that Renewal reminders is on in Settings and that your phone allows Zeno's notifications. Reminders lists what is planned.",
    action: { label: "Open Reminders", route: "/notifications" }
  },
  {
    id: "cancel",
    label: "Couldn't cancel",
    fix: "Check who bills you under Billed through on the subscription: Apple, Google Play or the provider. Only that biller can stop it. If you're not sure it worked, leave the cancellation pending and check your statement after the renewal date.",
    action: { label: "Open your subscriptions", route: "/subscriptions" }
  },
  {
    id: "payment",
    label: "Payment problem",
    fix: "If you paid for Pro but don't have it, don't buy again. Restore purchases with the same store account. A store refund is requested from Apple or Google.",
    action: { label: "Restore purchases", route: "/paywall" }
  },
  {
    id: "other",
    label: "Other",
    fix: "Tell us what happened."
  }
];

export default function HelpScreen() {
  const { theme } = useZenoTheme();
  const [open, setOpen] = useState<string | null>(null);
  const mailto = getFeedbackMailto();

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 32 }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingHorizontal: 20, paddingTop: 16 }}>
          <Text style={{ fontFamily: fonts.mono.bold, fontSize: 10.5, letterSpacing: 1.8, color: theme.quietText }}>WHAT HAPPENED?</Text>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.display.bold, fontSize: 30, lineHeight: 34, letterSpacing: -0.8, color: theme.text, marginTop: 6 }}>
            Help
          </Text>
          <Text style={{ fontFamily: fonts.sans.regular, fontSize: 15, color: theme.mutedText, marginTop: 6, lineHeight: 22 }}>
            Most things can be fixed in the app right away. Pick what went wrong.
          </Text>
        </View>

        <View style={{ paddingHorizontal: 20, marginTop: 16 }}>
          {TOPICS.map((topic) => {
            const expanded = open === topic.id;
            return (
              <View key={topic.id} style={{ borderBottomWidth: 1, borderColor: theme.rule }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded }}
                  accessibilityLabel={topic.label}
                  onPress={() => setOpen(expanded ? null : topic.id)}
                  style={{ paddingVertical: 14, minHeight: 48, justifyContent: "center" }}
                >
                  <Text style={{ fontFamily: fonts.sans.semibold, fontSize: 16, color: theme.text }}>{topic.label}</Text>
                </Pressable>
                {expanded ? (
                  <View style={{ paddingBottom: 14 }}>
                    <Text style={{ fontFamily: fonts.sans.regular, fontSize: 14, lineHeight: 21, color: theme.mutedText }}>{topic.fix}</Text>
                    {topic.action ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => router.push(topic.action!.route as never)}
                        style={{ marginTop: 10, minHeight: 44, justifyContent: "center" }}
                      >
                        <Text style={{ fontFamily: fonts.sans.semibold, fontSize: 14, color: theme.primary }}>{topic.action.label}</Text>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>

        <View style={{ paddingHorizontal: 20, marginTop: 24 }}>
          <Text style={{ fontFamily: fonts.mono.bold, fontSize: 10.5, letterSpacing: 1.8, color: theme.quietText }}>STILL STUCK?</Text>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`Email Zeno at ${mailto.slice(7)}`}
            onPress={() => void openExternalUrl(mailto)}
            style={{ marginTop: 8, minHeight: 44, justifyContent: "center" }}
          >
            <Text selectable style={{ fontFamily: fonts.sans.semibold, fontSize: 15, color: theme.primary }}>{mailto.slice(7)}</Text>
          </Pressable>
          <Text style={{ fontFamily: fonts.sans.regular, fontSize: 13, lineHeight: 19, color: theme.quietText, marginTop: 6 }}>
            The email starts empty. Nothing from your ledger is attached or sent; add only what you choose. Leave out card and bank details.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

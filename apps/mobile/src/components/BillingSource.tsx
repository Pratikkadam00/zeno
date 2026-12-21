import type { Subscription } from "@zeno/shared";
import { Pressable, Text, View } from "react-native";
import { useZenoTheme } from "../theme/theme-provider";

const routes = [["direct", "Provider"], ["app_store", "Apple"], ["play_store", "Google Play"], [null, "Unsure"]] as const;

export function BillingSource({ subscription, onChange }: {
  subscription: Subscription;
  onChange: (route: Subscription["billedThrough"] | null) => void;
}) {
  const { theme } = useZenoTheme();
  return <View style={{ gap: 8 }}>
    <Text style={{ color: theme.quietText }}>
      Check who manages the plan on your receipt.{subscription.price.currency === "INR" ? " UPI is a payment method. Zeno can’t stop a mandate for you." : ""}
    </Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {routes.map(([route, label]) => {
        const selected = (subscription.billedThrough ?? null) === route;
        return <Pressable key={label} accessibilityRole="radio" accessibilityLabel={label}
          accessibilityState={{ checked: selected }}
          style={{ padding: 12, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: selected ? theme.primary : theme.rule }}
          onPress={() => { if (!selected) onChange(route); }}>
          <Text style={{ color: theme.text }}>{selected ? "✓ " : ""}{label}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

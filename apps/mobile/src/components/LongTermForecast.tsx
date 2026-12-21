import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { FxContext, Subscription } from "@zeno/shared";
import { longTermScenario, scenarioAmount } from "../finance/long-term";
import { useZenoTokens } from "../theme/useZenoTokens";
import { formatMoney } from "../utils/format";
import { Button, Card, Input, LedgerLine } from "./zeno";

type Props = { subscriptions: Subscription[]; capMinor: number; fx: FxContext };

export function LongTermForecast(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ marginTop: 16, gap: 8 }}>
      <Button variant="secondary" onPress={() => setOpen(!open)}>
        {open ? "Close forecast" : "Compare 1, 3 and 5 years"}
      </Button>
      {open ? <Scenario {...props} /> : null}
    </View>
  );
}

function Scenario({ subscriptions, capMinor, fx }: Props) {
  const t = useZenoTokens();
  const c = t.color;
  const [price, setPrice] = useState("");
  const [cycle, setCycle] = useState<"monthly" | "annual">("monthly");
  const [omitted, setOmitted] = useState<string[]>([]);
  const amount = scenarioAmount(price);
  const result = longTermScenario(subscriptions, fx, capMinor, omitted, amount ?? 0, cycle);
  const money = (minor: number) => formatMoney(minor, fx.homeCurrency);
  const copy = { fontFamily: t.fonts.sans.regular, fontSize: 14, lineHeight: 20, color: c.textSecondary };
  const heading = { fontFamily: t.fonts.sans.bold, fontSize: 16, color: c.textPrimary };
  return (
    <Card>
      <View style={{ gap: 12 }}>
        <Text style={heading}>What if your plans changed?</Text>
        <Text style={copy}>Preview only. Prices and exchange rates stay constant. Only active recurring plans count. Weekly plans use 52 charges a year.</Text>
        {result.missingRate + result.unknown > 0 ? (
          <Text style={copy}>Partial totals · {result.missingRate} missing exchange rates · {result.unknown} unknown schedules</Text>
        ) : null}
        <Input label="New tool price" prefix={fx.homeCurrency} value={price} onChangeText={setPrice}
          keyboardType="decimal-pad" placeholder="0.00" error={amount === null ? "Use a positive amount with up to two decimal places." : undefined} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["monthly", "annual"] as const).map(key => (
            <View key={key} style={{ flex: 1 }}>
              <Button size="md" variant={cycle === key ? "primary" : "secondary"} onPress={() => setCycle(key)}>
                {key === "annual" ? "Yearly" : "Monthly"}
              </Button>
            </View>
          ))}
        </View>
        {amount !== null ? (
          <View accessibilityLiveRegion="polite">
            <LedgerLine label="Monthly cap" value={money(capMinor)} />
            <LedgerLine label="Monthly average" value={money(result.monthly)} strong />
            <LedgerLine label={result.annualHeadroom < 0 ? "Over yearly cap" : "Left in yearly cap"}
              value={money(Math.abs(result.annualHeadroom))} />
            <Text style={copy}>Yearly cap = 12 × your monthly cap. Actual renewal months can cost more.</Text>
            {result.periods.map(row => (
              <View key={row.years} style={{ borderTopWidth: 1, borderColor: c.ruleStrong, marginTop: 12 }}>
                <LedgerLine strong label={row.years === 1 ? "1 year" : row.years + " years"} value={money(row.proposed)} />
                <Text style={copy}>Current {money(row.current)} · {row.change === 0 ? "No change" : money(Math.abs(row.change)) + (row.change > 0 ? " more" : " less")}</Text>
              </View>
            ))}
          </View>
        ) : null}
        {result.plans.length > 0 ? <Text style={heading}>Remove from preview</Text> : null}
        {result.plans.map(plan => {
          const checked = omitted.includes(plan.id);
          return (
            <Pressable key={plan.id} accessibilityRole="checkbox" accessibilityState={{ checked }}
              accessibilityLabel={`Exclude ${plan.name} from forecast`}
              onPress={() => setOmitted(ids => ids.includes(plan.id) ? ids.filter(id => id !== plan.id) : [...ids, plan.id])}
              style={{ flexDirection: "row", minHeight: 48, gap: 10, alignItems: "center" }}>
              <View style={{ width: 23, height: 23, borderRadius: 6, borderWidth: 1, borderColor: c.accent, alignItems: "center" }}>
                <Text style={heading}>{checked ? "✓" : ""}</Text>
              </View>
              <Text style={[copy, { flex: 1 }]}>{plan.name}</Text>
              <Text style={copy}>{money(plan.annual)}/yr</Text>
            </Pressable>
          );
        })}
        <Button variant="secondary" onPress={() => { setPrice(""); setCycle("monthly"); setOmitted([]); }}>Reset preview</Button>
        <Text style={copy}>Closing clears the preview. Your subscriptions, reminders and budget won’t change.</Text>
      </View>
    </Card>
  );
}

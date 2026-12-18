// src/components/family/fun/Badges.tsx
// Shared family badges: earned ones glow gold with the date, the rest wait greyed out with a hint.

import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";

import { colors, fonts, themedStyles } from "@/constants/archive";
import { BADGES, type Overview } from "@/lib/familyFun";
import { FamIcon } from "./icons";
import { CardHead, FunCard } from "./ui";

export default function Badges({ ov }: { ov: Overview }) {
  const [open, setOpen] = useState<string | null>(null);
  const earned = BADGES.filter((b) => ov.badges[b.id]).length;

  return (
    <FunCard tone="gold" delay={220}>
      <CardHead icon="trophy" title="Family badges" sub={`${earned} of ${BADGES.length} earned together. Tap one to see how.`} />
      <View style={styles.grid}>
        {BADGES.map((b, i) => {
          const at = ov.badges[b.id];
          const on = !!at;
          return (
            <Animated.View key={b.id} entering={ZoomIn.delay(i * 25).duration(220)} style={styles.cell}>
              <Pressable
                onPress={() => setOpen(open === b.id ? null : b.id)}
                style={[styles.badge, on ? styles.badgeOn : styles.badgeOff]}
                accessibilityRole="button"
                accessibilityLabel={`${b.title}: ${on ? "earned" : "not yet"}. ${b.hint}`}
              >
                <FamIcon name={b.icon} size={26} color={on ? colors.gold : colors.slate400} />
              </Pressable>
              <Text style={[styles.name, !on && { color: colors.slate400 }]} numberOfLines={2}>
                {b.title}
              </Text>
              {open === b.id && (
                <Text style={styles.hint}>
                  {on ? `Earned ${new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}` : b.hint}
                </Text>
              )}
            </Animated.View>
          );
        })}
      </View>
    </FunCard>
  );
}

const styles = themedStyles(() => ({
  grid: { flexDirection: "row", flexWrap: "wrap", marginTop: 12, rowGap: 14 },
  cell: { width: "25%", alignItems: "center", paddingHorizontal: 2 },
  badge: { width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", borderWidth: 2 },
  badgeOn: { backgroundColor: "#fff8e6", borderColor: colors.gold },
  badgeOff: { backgroundColor: "rgba(15,23,42,0.04)", borderColor: "rgba(15,23,42,0.1)", borderStyle: "dashed" },
  name: { marginTop: 5, fontFamily: fonts.serif, fontSize: 12, lineHeight: 15, color: colors.navy, textAlign: "center" },
  hint: { marginTop: 3, fontSize: 10.5, lineHeight: 13, color: colors.slate500, textAlign: "center" },
}));
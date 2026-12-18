// src/components/family/fun/Leaderboard.tsx
// This week's family leaderboard, the kind version: everyone gets a title
// ("Page Machine", "Most Consistent", "Comeback Reader", "Genre Explorer"...).

import { useState } from "react";
import { Text, View } from "react-native";
import Animated, { FadeIn, LinearTransition } from "react-native-reanimated";

import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import type { MemberMeta } from "@/lib/family";
import { hoursLabel, leaderboard, streakOf, type BoardMetric, type Overview } from "@/lib/familyFun";
import { FamIcon } from "./icons";
import { CardHead, Chip, FunCard, MemberRing } from "./ui";

export default function Leaderboard({
  ov,
  metaFor,
}: {
  ov: Overview;
  metaFor: (id: string) => MemberMeta;
}) {
  const [metric, setMetric] = useState<BoardMetric>("minutes");
  const rows = leaderboard(ov, metric);
  const max = Math.max(1, ...rows.map((r) => r.value));
  const weekStart = new Date(`${ov.week_start}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

  return (
    <FunCard delay={200}>
      <CardHead
        icon="trophy"
        title="This week's titles"
        sub={`Since Monday ${weekStart}. Everyone gets one!`}
      />
      <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
        <Chip label="Minutes" active={metric === "minutes"} onPress={() => setMetric("minutes")} />
        <Chip label="Pages" active={metric === "pages"} onPress={() => setMetric("pages")} />
      </View>
      <View style={{ marginTop: 8 }}>
        {rows.map((r) => {
          const meta = metaFor(r.user_id);
          const m = ov.members.find((x) => x.user_id === r.user_id)!;
          const s = streakOf(m, ov.today);
          return (
            <Animated.View key={r.user_id} layout={LinearTransition.duration(220)} entering={FadeIn} style={styles.row}>
              <MemberRing meta={meta} avatarSize="md" streak={s.streak} readToday={s.readToday} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.titleRow}>
                  <FamIcon name={r.icon} size={16} color={colors.gold} strokeWidth={1.8} />
                  <Text style={styles.title} numberOfLines={1}>
                    {r.title}
                  </Text>
                </View>
                <Text style={styles.name} numberOfLines={1}>
                  {meta.label} · {r.hint}
                </Text>
                <View style={styles.bar}>
                  <View style={[styles.fill, { width: `${(r.value / max) * 100}%`, backgroundColor: tc(meta.color) }]} />
                </View>
              </View>
              <Text style={styles.value}>
                {metric === "minutes" ? hoursLabel(r.value) : `${r.value.toLocaleString()} p`}
              </Text>
            </Animated.View>
          );
        })}
      </View>
    </FunCard>
  );
}

const styles = themedStyles(() => ({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(15,23,42,0.06)",
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { flexShrink: 1, fontFamily: fonts.serif, fontSize: 16, color: colors.navy },
  name: { marginTop: 1, fontSize: 12, color: colors.slate500 },
  bar: { height: 6, borderRadius: 3, marginTop: 6, backgroundColor: "rgba(15,23,42,0.07)", overflow: "hidden" },
  fill: { height: "100%", borderRadius: 3 },
  value: { fontSize: 13, fontWeight: "800", color: colors.navy, minWidth: 54, textAlign: "right" },
}));
// src/components/goals/ChallengesCard.tsx
// Your challenges with progress bars. Automatic ones count themselves from the books
// you finish; your own ones have − and + buttons.

import { bg, colors, fonts, themedStyles } from "@/constants/archive";
import { KIND_HINT, setChallengeProgress, type GoalProgress } from "@/lib/goals";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";

type Item = GoalProgress["challenges"][number];

export default function ChallengesCard({
  items,
  editable,
  onEdit,
  onError,
}: {
  items: Item[];
  editable: boolean;
  onEdit: () => void;
  onError: (message: string) => void;
}) {
  const [manual, setManual] = useState<Record<string, number>>({});
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    setManual(Object.fromEntries(items.filter((c) => c.kind === "manual").map((c) => [c.id, c.progress])));
  }, [items]);

  useEffect(() => {
    const t = timers.current;
    return () => Object.values(t).forEach(clearTimeout);
  }, []);

  // Save a moment after the last tap, so quick taps become one save
  const bump = (id: string, by: number) => {
    const next = Math.max(0, (manual[id] ?? 0) + by);
    setManual((m) => ({ ...m, [id]: next }));
    Haptics.selectionAsync().catch(() => {});
    clearTimeout(timers.current[id]);
    timers.current[id] = setTimeout(() => {
      setChallengeProgress(id, next).catch((e: Error) => onError(e.message));
    }, 600);
  };

  const done = items.filter((c) => (c.kind === "manual" ? manual[c.id] ?? c.progress : c.count) >= c.target).length;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Challenges</Text>
          <Text style={styles.muted}>
            {items.length ? `${done} of ${items.length} complete` : "Extra aims, like reading from your shelf or trying new authors."}
          </Text>
        </View>
        {editable && (
          <Pressable onPress={onEdit} hitSlop={8} accessibilityRole="button">
            <Text style={styles.link}>{items.length ? "Change" : "Add"}</Text>
          </Pressable>
        )}
      </View>

      {items.map((c) => {
        const count = c.kind === "manual" ? manual[c.id] ?? c.progress : c.count;
        const pct = Math.min(count / c.target, 1);
        const complete = count >= c.target;
        return (
          <View key={c.id} style={styles.row}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.name} numberOfLines={2}>
                  {complete ? "✓ " : ""}
                  {c.title}
                </Text>
                <Text style={styles.hint}>{KIND_HINT[c.kind]}</Text>
              </View>
              {c.kind === "manual" && editable ? (
                <View style={styles.counter}>
                  <Pressable onPress={() => bump(c.id, -1)} disabled={count <= 0} style={styles.cBtn} accessibilityLabel={`One less for ${c.title}`}>
                    <Text style={styles.cBtnText}>−</Text>
                  </Pressable>
                  <Text style={styles.count}>
                    {count}/{c.target}
                  </Text>
                  <Pressable onPress={() => bump(c.id, 1)} style={styles.cBtn} accessibilityLabel={`One more for ${c.title}`}>
                    <Text style={styles.cBtnText}>+</Text>
                  </Pressable>
                </View>
              ) : (
                <Text style={styles.count}>
                  {count}/{c.target}
                </Text>
              )}
            </View>
            <View style={styles.track} accessibilityRole="progressbar" accessibilityLabel={`${c.title}: ${count} of ${c.target}`}>
              <View style={[styles.fill, { width: `${pct * 100}%`, backgroundColor: bg(complete ? colors.gold : colors.sage) }]} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = themedStyles(() => ({
  card: { borderRadius: 24, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(15,23,42,0.06)", padding: 18 },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  title: { fontFamily: fonts.serif, fontSize: 21, lineHeight: 27, color: colors.navy },
  muted: { marginTop: 2, fontSize: 13.5, lineHeight: 19, color: colors.slate500 },
  link: { fontSize: 14, color: colors.sageDark, textDecorationLine: "underline", marginTop: 4 },
  row: { marginTop: 16 },
  name: { fontSize: 15, fontWeight: "600", color: colors.navy },
  hint: { fontSize: 12, color: colors.slate500, marginTop: 1 },
  counter: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 16, backgroundColor: "rgba(15,23,42,0.05)", padding: 3 },
  cBtn: { width: 34, height: 34, borderRadius: 14, backgroundColor: colors.field, alignItems: "center", justifyContent: "center" },
  cBtnText: { fontSize: 18, color: colors.navy },
  count: { minWidth: 44, textAlign: "center", fontSize: 14, fontWeight: "700", color: colors.navy },
  track: { marginTop: 8, height: 8, borderRadius: 4, backgroundColor: "rgba(15,23,42,0.06)", overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4 },
}));
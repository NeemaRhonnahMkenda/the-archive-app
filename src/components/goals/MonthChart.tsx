// src/components/goals/MonthChart.tsx
// Twelve bars, one per month: books finished or time read, with the monthly target as a line.

import { bg, colors, tc, themedStyles } from "@/constants/archive";
import { formatDuration } from "@/lib/goals";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

type Month = { label: string; books: number; minutes: number; month: number };

export default function MonthChart({
  months,
  currentMonth,
  booksPerMonth,
  minutesPerMonth,
}: {
  months: Month[];
  /** 1–12 for this year, 13 when the year is over, 0 when it hasn't started */
  currentMonth: number;
  booksPerMonth: number | null;
  minutesPerMonth: number | null;
}) {
  const hasTime = months.some((m) => m.minutes > 0);
  const [mode, setMode] = useState<"books" | "time">("books");
  const showing = mode === "time" && hasTime ? "time" : "books";
  const [picked, setPicked] = useState<number | null>(null);

  const value = (m: Month) => (showing === "books" ? m.books : m.minutes);
  const target = showing === "books" ? booksPerMonth : minutesPerMonth;
  const max = Math.max(1, ...months.map(value), target ?? 0);
  const H = 120;

  const sel = picked != null ? months[picked] : null;

  return (
    <View>
      <View style={styles.head}>
        <Text style={styles.caption} accessibilityLiveRegion="polite">
          {sel
            ? `${sel.label}: ${showing === "books" ? `${sel.books} ${sel.books === 1 ? "book" : "books"}` : formatDuration(sel.minutes)}`
            : target
              ? `Target: ${showing === "books" ? `${Math.round(target * 10) / 10} books` : formatDuration(target)} a month`
              : "Tap a month for details"}
        </Text>
        {hasTime && (
          <View style={styles.switch} accessibilityRole="tablist">
            {(["books", "time"] as const).map((k) => (
              <Pressable
                key={k}
                onPress={() => setMode(k)}
                style={[styles.switchBtn, showing === k && styles.switchOn]}
                accessibilityRole="tab"
                accessibilityState={{ selected: showing === k }}
              >
                <Text style={[styles.switchText, showing === k && styles.switchTextOn]}>{k === "books" ? "Books" : "Time"}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      <View style={[styles.chart, { height: H + 22 }]}>
        {target ? (
          <View
            pointerEvents="none"
            style={[styles.targetLine, { bottom: 22 + Math.min(target / max, 1) * H }]}
          />
        ) : null}
        {months.map((m, i) => {
          const v = value(m);
          const h = v > 0 ? Math.max(4, (v / max) * H) : 2;
          const isNow = m.month === currentMonth;
          const future = m.month > currentMonth;
          const met = target ? v >= target : false;
          return (
            <Pressable
              key={m.label}
              onPress={() => setPicked(picked === i ? null : i)}
              style={styles.col}
              accessibilityLabel={`${m.label}: ${showing === "books" ? `${m.books} books` : formatDuration(m.minutes)}`}
            >
              <View style={{ height: H, justifyContent: "flex-end", width: "100%", alignItems: "center" }}>
                <View
                  style={{
                    width: "62%",
                    height: h,
                    borderRadius: 6,
                    backgroundColor: bg(
                      future ? "rgba(15,23,42,0.06)" : met ? colors.gold : isNow ? colors.sage : "rgba(122,148,124,0.55)"
                    ),
                    opacity: picked != null && picked !== i ? 0.45 : 1,
                  }}
                />
              </View>
              <Text style={[styles.month, isNow && { color: tc(colors.navy), fontWeight: "700" }]}>{m.label.slice(0, 1)}</Text>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.legend}>
        <Legend color={colors.sage} text="Read" />
        {target ? <Legend color={colors.gold} text="Hit the month's target" /> : null}
        {target ? <Legend line text="Monthly target" /> : null}
      </View>
    </View>
  );
}

function Legend({ color, text, line }: { color?: string; text: string; line?: boolean }) {
  return (
    <View style={styles.legendItem}>
      {line ? <View style={styles.legendLine} /> : <View style={[styles.legendDot, { backgroundColor: bg(color!) }]} />}
      <Text style={styles.legendText}>{text}</Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10, minHeight: 34 },
  caption: { flex: 1, fontSize: 13, color: colors.slate500 },
  switch: { flexDirection: "row", padding: 3, borderRadius: 14, backgroundColor: "rgba(15,23,42,0.05)" },
  switchBtn: { paddingHorizontal: 12, height: 28, borderRadius: 11, justifyContent: "center" },
  switchOn: { backgroundColor: colors.field },
  switchText: { fontSize: 12.5, fontWeight: "600", color: colors.slate500 },
  switchTextOn: { color: colors.navy },
  chart: { marginTop: 10, flexDirection: "row", alignItems: "flex-end" },
  col: { flex: 1, alignItems: "center" },
  month: { marginTop: 6, fontSize: 11, color: colors.slate400, height: 16 },
  targetLine: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: 1.5,
    borderStyle: "dashed",
    borderColor: "rgba(15,23,42,0.35)",
  },
  legend: { marginTop: 10, flexDirection: "row", flexWrap: "wrap", columnGap: 14, rowGap: 6 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 9, height: 9, borderRadius: 3 },
  legendLine: { width: 14, borderTopWidth: 1.5, borderStyle: "dashed", borderColor: "rgba(15,23,42,0.45)" },
  legendText: { fontSize: 11.5, color: colors.slate500 },
}));
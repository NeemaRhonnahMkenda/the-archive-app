// src/components/diary/ReadingHeatmap.tsx
// Twelve weeks, one square per day. Sage by minutes read; lilac for journal-only days.
// Squares grow to fill the card on wider screens. Tap a square to see that day.

import { bd, bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  addDays,
  formatDay,
  formatMinutes,
  weekdayIndex,
  type DayStat,
} from "@/lib/diary";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

const WEEKS = 12;
const DAY_LABELS = ["Mon", "", "Wed", "", "Fri", "", ""];
const LEVELS = [
  { max: 0, color: "rgba(15,23,42,0.05)", label: "No reading" },
  { max: 14, color: "#d5e0d6", label: "Under 15 min" },
  { max: 29, color: "#adc1ae", label: "15 to 29 min" },
  { max: 59, color: "#7a947c", label: "30 to 59 min" },
  { max: Infinity, color: "#4f6651", label: "An hour or more" },
];
const NOTES_ONLY = { color: "#d8d0e3", label: "Journal notes only" };

function cellColor(stat: DayStat | undefined) {
  if (stat && stat.sessions === 0 && stat.notes > 0) return NOTES_ONLY.color;
  const minutes = stat?.minutes ?? 0;
  return LEVELS[LEVELS.findIndex((l) => minutes <= l.max)].color;
}

function describe(date: string, stat: DayStat | undefined) {
  const name = formatDay(date, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  if (!stat || (stat.sessions === 0 && stat.notes === 0))
    return `${name}: no reading`;
  const parts: string[] = [];
  if (stat.minutes) parts.push(formatMinutes(stat.minutes));
  if (stat.pages) parts.push(`${stat.pages} pages`);
  if (stat.notes)
    parts.push(`${stat.notes} ${stat.notes === 1 ? "note" : "notes"}`);
  return `${name}: ${parts.join(", ")}`;
}

export default function ReadingHeatmap({
  days,
  today,
}: {
  days: DayStat[];
  today: string;
}) {
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const byDate = new Map(days.map((d) => [d.date, d]));
  const firstMonday = addDays(
    addDays(today, -weekdayIndex(today)),
    -(WEEKS - 1) * 7,
  );
  const weeks = Array.from({ length: WEEKS }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => addDays(firstMonday, w * 7 + d)),
  );
  const activeDays = days.filter(
    (d) => d.date >= firstMonday && (d.sessions > 0 || d.notes > 0),
  ).length;

  // Fit 12 columns plus the day labels into the card, between 14 and 28 points a square
  const LABEL_W = 30;
  const GAP = 4;
  const cell = width
    ? Math.max(
        14,
        Math.min(28, Math.floor((width - LABEL_W - GAP * WEEKS) / WEEKS)),
      )
    : 16;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>Last 12 weeks</Text>
        <Text style={styles.sub}>
          {activeDays} reading {activeDays === 1 ? "day" : "days"}
        </Text>
      </View>

      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ flexDirection: "row", gap: GAP, overflow: "hidden" }}
      >
        <View style={{ width: LABEL_W - GAP, gap: GAP, paddingTop: 16 + GAP }}>
          {DAY_LABELS.map((label, i) => (
            <Text
              key={i}
              style={[styles.axis, { height: cell, lineHeight: cell }]}
              maxFontSizeMultiplier={1}
            >
              {label}
            </Text>
          ))}
        </View>
        {weeks.map((week, w) => {
          const monthStart = week.find((d) => d.endsWith("-01"));
          // First column names its month unless the next column starts a new one (they'd overlap)
          const nextStartsMonth =
            w === 0 && weeks[1].some((d) => d.endsWith("-01"));
          const label =
            w === 0
              ? monthStart || !nextStartsMonth
                ? formatDay(monthStart ?? week[0], { month: "short" })
                : ""
              : monthStart
                ? formatDay(monthStart, { month: "short" })
                : "";
          return (
            <View key={week[0]} style={{ gap: GAP }}>
              {/* Month label overhangs into the next column without widening this one */}
              <View style={{ height: 16, width: cell, overflow: "visible" }}>
                <Text
                  style={[
                    styles.axis,
                    { position: "absolute", left: 0, top: 0, width: 40 },
                  ]}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1}
                >
                  {label}
                </Text>
              </View>
              {week.map((date) => {
                if (date > today)
                  return (
                    <View key={date} style={{ width: cell, height: cell }} />
                  );
                const stat = byDate.get(date);
                const isToday = date === today;
                return (
                  <Pressable
                    key={date}
                    onPress={() => setPicked(picked === date ? null : date)}
                    accessibilityRole="button"
                    accessibilityLabel={describe(date, stat)}
                    style={[
                      {
                        width: cell,
                        height: cell,
                        borderRadius: Math.max(3, cell / 4),
                        backgroundColor: bg(cellColor(stat)),
                      },
                      isToday && { borderWidth: 2, borderColor: bd("#c5a24a") },
                      picked === date && {
                        borderWidth: 2,
                        borderColor: bd(colors.navy),
                      },
                    ]}
                  />
                );
              })}
            </View>
          );
        })}
      </View>

      {/* What the tapped day was */}
      <Text style={[styles.detail, !picked && { color: tc(colors.slate400) }]}>
        {picked
          ? describe(picked, byDate.get(picked))
          : "Tap a square to see that day."}
      </Text>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View
            style={[styles.swatch, { backgroundColor: bg(NOTES_ONLY.color) }]}
          />
          <Text style={styles.legendText}>{NOTES_ONLY.label}</Text>
        </View>
        <View style={styles.legendItem}>
          <Text style={styles.legendText}>Less</Text>
          {LEVELS.map((l) => (
            <View
              key={l.label}
              style={[styles.swatch, { backgroundColor: bg(l.color) }]}
            />
          ))}
          <Text style={styles.legendText}>More</Text>
        </View>
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: {
    borderRadius: 26,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
    padding: 18,
  },
  head: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 10,
    marginBottom: 14,
    flexWrap: "wrap",
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 22,
    lineHeight: 28,
    color: colors.navy,
  },
  sub: { fontSize: 13, color: colors.slate400 },
  axis: { fontSize: 10, color: colors.slate400 },
  detail: {
    marginTop: 12,
    fontSize: 13,
    color: colors.slate600,
    minHeight: 18,
  },
  legend: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    rowGap: 8,
    columnGap: 12,
  },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
  swatch: { width: 13, height: 13, borderRadius: 3 },
  legendText: { fontSize: 11, color: colors.slate400 },
}));
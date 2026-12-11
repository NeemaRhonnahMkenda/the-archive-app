// src/components/diary/WeekStrip.tsx
// Monday to Sunday. Sage = logged a session, lilac = journal notes only, gold ring = today.

import { colors, tc, themedStyles } from "@/constants/archive";
import {
  addDays,
  formatDay,
  formatMinutes,
  weekdayIndex,
  type DayStat,
} from "@/lib/diary";
import { Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";

const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

function describe(stat: DayStat | undefined) {
  if (!stat) return "no reading";
  const parts: string[] = [];
  if (stat.sessions > 0) parts.push(`read for ${formatMinutes(stat.minutes)}`);
  if (stat.notes > 0)
    parts.push(`${stat.notes} journal ${stat.notes === 1 ? "note" : "notes"}`);
  return parts.length ? parts.join(", ") : "no reading";
}

export default function WeekStrip({
  days,
  today,
  dot = 38,
}: {
  days: DayStat[];
  today: string;
  dot?: number;
}) {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const monday = addDays(today, -weekdayIndex(today));

  return (
    <View style={styles.row} accessibilityLabel="This week">
      {LETTERS.map((letter, i) => {
        const date = addDays(monday, i);
        const stat = byDate.get(date);
        const hasSession = !!stat && stat.sessions > 0;
        const notesOnly = !!stat && stat.sessions === 0 && stat.notes > 0;
        const isToday = date === today;
        const future = date > today;
        const label = `${formatDay(date, { weekday: "long", day: "numeric", month: "long" })}: ${future ? "still to come" : describe(stat)}`;

        return (
          <View
            key={date}
            style={styles.day}
            accessible
            accessibilityLabel={label}
          >
            <Text
              style={[
                styles.letter,
                isToday && { color: tc(colors.navy), fontWeight: "700" },
              ]}
              maxFontSizeMultiplier={1.1}
            >
              {letter}
            </Text>
            <View
              style={[
                {
                  width: dot,
                  height: dot,
                  borderRadius: dot / 2,
                  alignItems: "center",
                  justifyContent: "center",
                },
                hasSession
                  ? styles.session
                  : notesOnly
                    ? styles.notes
                    : future
                      ? styles.future
                      : styles.empty,
                isToday && !hasSession && !notesOnly && styles.todayRing,
              ]}
            >
              {hasSession && (
                <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
                  <Path
                    d="M5 12.5l4.5 4.5L19 7.5"
                    stroke={tc("#fff")}
                    strokeWidth={2.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </Svg>
              )}
              {notesOnly && (
                <Text
                  style={{ fontSize: 13, color: tc("#6c5c85") }}
                  maxFontSizeMultiplier={1}
                >
                  ✎
                </Text>
              )}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = themedStyles(() => ({
  row: { flexDirection: "row", justifyContent: "space-between" },
  day: { alignItems: "center", gap: 7 },
  letter: { fontSize: 11, fontWeight: "500", color: colors.slate400 },
  session: { backgroundColor: colors.sage },
  notes: { backgroundColor: colors.lilacMist },
  future: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(15,23,42,0.14)",
  },
  empty: { backgroundColor: "rgba(15,23,42,0.05)" },
  todayRing: { borderWidth: 2, borderColor: "rgba(197,162,74,0.8)" },
}));
// src/components/diary/StreakHero.tsx
// Your streak, this week, today's goal and the Log reading button: the top of the diary.
// Archie sits by your streak with a face to match (flame eyes when you're on a roll,
// worried or alarmed when it's at risk). Tap him and he dances.
// Side by side on tablets, stacked on phones.

import Archie from "@/components/archie/Archie";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import type { ArchieMood } from "@/lib/archie";
import { formatMinutes, todayMinutes, type ReadingStats } from "@/lib/diary";
import { useEffect, useState } from "react";
import { Pressable, Text, useWindowDimensions, View } from "react-native";
import GoalRing from "./GoalRing";
import StreakFlame from "./StreakFlame";
import WeekStrip from "./WeekStrip";

function streakState(stats: ReadingStats) {
  const { current_streak: streak, read_today: readToday, totals } = stats;
  if (totals.sessions === 0 && totals.notes === 0)
    return {
      pill: "No streak yet",
      message: "Log a session or write a journal note to light the flame.",
    };
  if (readToday)
    return {
      pill: "Streak safe today",
      message:
        streak === 1
          ? "Day one. Read again tomorrow to make it two."
          : "You've read today. Come back tomorrow to keep it going.",
    };
  if (streak > 0)
    return {
      pill: "Read today",
      message: `Read today to keep your ${streak}-day streak.`,
    };
  return {
    pill: "Streak ended",
    message: "Your streak went out. Read today to start a new one.",
  };
}

// Archie's face for where your streak stands
function archieMood(stats: ReadingStats, goalMet: boolean, hour: number): ArchieMood {
  const { current_streak: streak, read_today: readToday, totals } = stats;
  if (totals.sessions === 0 && totals.notes === 0) return "sleepy";
  if (readToday) return streak >= 3 || goalMet ? "fired" : "happy";
  if (streak > 0) return hour >= 21 ? "dire" : hour >= 17 ? "worried" : hour < 11 ? "sleepy" : "happy";
  return "sad";
}

export default function StreakHero({
  stats,
  onLog,
  onChangeGoal,
}: {
  stats: ReadingStats;
  onLog: () => void;
  onChangeGoal: () => void;
}) {
  const { width } = useWindowDimensions();
  const wide = width >= 760;
  const minutesToday = todayMinutes(stats);
  const goalMet = minutesToday >= stats.goal_minutes;
  const atRisk = !stats.read_today && stats.current_streak > 0;
  const { pill, message } = streakState(stats);
  const dot = width < 360 ? 32 : 38;
  const [hour, setHour] = useState(() => new Date().getHours());
  const mood = archieMood(stats, goalMet, hour);
  // Tap Archie for a little dance (only when there's something to celebrate)
  const [dancing, setDancing] = useState(false);
  const canDance = mood === "fired" || mood === "happy";

  useEffect(() => {
    const t = setInterval(() => setHour(new Date().getHours()), 5 * 60_000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (!dancing) return;
    const t = setTimeout(() => setDancing(false), 3400);
    return () => clearTimeout(t);
  }, [dancing]);

  return (
    <View style={[styles.card, wide && styles.cardWide]}>
      {/* Streak */}
      <View style={[{ minWidth: 0 }, wide && { flex: 1 }]}>
        <View style={[styles.pill, atRisk ? styles.pillRisk : styles.pillCalm]}>
          <View
            style={[
              styles.pillDot,
              { backgroundColor: bg(atRisk ? colors.gold : colors.lilac) },
            ]}
          />
          <Text
            style={[
              styles.pillText,
              { color: tc(atRisk ? "#8a6a22" : "#6c5c85") },
            ]}
          >
            {pill}
          </Text>
        </View>

        <View style={styles.streakRow}>
          <Archie
            mood={mood}
            size={78}
            dance={dancing}
            onPress={canDance ? () => setDancing(true) : undefined}
            accessibilityLabel={canDance ? "Archie. Tap to make him dance" : undefined}
          />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View
              style={styles.countRow}
              accessible
              accessibilityRole="header"
              accessibilityLabel={`${stats.current_streak} day streak`}
            >
              <View style={{ alignSelf: "center" }}>
                <StreakFlame
                  lit={stats.read_today}
                  size={34}
                  motion={atRisk ? "flicker" : stats.read_today ? "breathe" : "none"}
                />
              </View>
              <Text style={styles.count} maxFontSizeMultiplier={1.15}>
                {stats.current_streak}
              </Text>
              <Text style={styles.countLabel}>day streak</Text>
            </View>
            <Text style={styles.message}>{message}</Text>
          </View>
        </View>

        <View style={{ marginTop: 22 }}>
          <WeekStrip days={stats.days} today={stats.today} dot={dot} />
        </View>

        <Text style={styles.longest}>
          Longest streak{" "}
          <Text style={styles.longestValue}>
            {stats.longest_streak} {stats.longest_streak === 1 ? "day" : "days"}
          </Text>
        </Text>
      </View>

      {/* Today's goal + log */}
      <View
        style={[
          styles.goalCol,
          wide ? styles.goalColWide : styles.goalColStacked,
        ]}
      >
        <View
          style={[
            styles.goalRow,
            wide && { flexDirection: "column", alignItems: "center" },
          ]}
        >
          <GoalRing value={minutesToday} goal={stats.goal_minutes} size={104}>
            <Text style={styles.ringNum} maxFontSizeMultiplier={1.1}>
              {minutesToday}
            </Text>
            <Text style={styles.ringSub} maxFontSizeMultiplier={1.1}>
              of {stats.goal_minutes} min
            </Text>
          </GoalRing>
          <View
            style={[
              { flex: wide ? 0 : 1, minWidth: 0 },
              wide && { alignItems: "center" },
            ]}
          >
            <Text style={styles.goalTitle}>
              {goalMet ? "Goal complete" : "Today's goal"}
            </Text>
            <Text style={styles.goalSub}>
              {goalMet
                ? `${formatMinutes(minutesToday)} read today`
                : `${formatMinutes(stats.goal_minutes - minutesToday)} to go`}
            </Text>
            <Pressable
              onPress={onChangeGoal}
              hitSlop={8}
              accessibilityRole="button"
            >
              <Text style={styles.change}>Change goal</Text>
            </Pressable>
          </View>
        </View>

        <Pressable
          onPress={onLog}
          style={({ pressed }) => [styles.logBtn, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
        >
          <Text style={styles.logText} maxFontSizeMultiplier={1.2}>
            ✎ Log reading
          </Text>
        </Pressable>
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
    padding: 20,
    gap: 24,
  },
  cardWide: { flexDirection: "row", padding: 28, gap: 32 },
  pill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  pillCalm: {
    backgroundColor: colors.lilacSoft,
    borderColor: "rgba(154,134,185,0.2)",
  },
  pillRisk: {
    backgroundColor: "#fbf3e2",
    borderColor: "rgba(198,154,61,0.25)",
  },
  pillDot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 12, fontWeight: "600" },
  streakRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginTop: 18,
  },
  countRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 10,
    flexWrap: "wrap",
  },
  count: {
    fontFamily: fonts.serif,
    fontSize: 60,
    lineHeight: 66,
    color: colors.navy,
  },
  countLabel: { fontSize: 18, color: colors.slate500 },
  message: {
    marginTop: 4,
    fontSize: 14.5,
    lineHeight: 21,
    color: colors.slate600,
  },
  longest: { marginTop: 18, fontSize: 13.5, color: colors.slate400 },
  longestValue: { fontFamily: fonts.serif, fontSize: 15, color: colors.navy },
  goalCol: { gap: 18 },
  goalColWide: {
    width: 240,
    paddingLeft: 28,
    borderLeftWidth: 1,
    borderLeftColor: "rgba(15,23,42,0.07)",
    justifyContent: "center",
  },
  goalColStacked: {
    paddingTop: 20,
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.07)",
  },
  goalRow: { flexDirection: "row", alignItems: "center", gap: 18 },
  ringNum: {
    fontFamily: fonts.serif,
    fontSize: 28,
    lineHeight: 32,
    color: colors.navy,
  },
  ringSub: { fontSize: 11, color: colors.slate400, marginTop: 2 },
  goalTitle: {
    fontFamily: fonts.serif,
    fontSize: 20,
    lineHeight: 26,
    color: colors.navy,
  },
  goalSub: { fontSize: 14, color: colors.slate500 },
  change: {
    marginTop: 6,
    fontSize: 14,
    fontWeight: "600",
    color: colors.sageDark,
    textDecorationLine: "underline",
  },
  logBtn: {
    minHeight: 54,
    borderRadius: 27,
    backgroundColor: colors.sage,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  logText: { color: "#fff", fontSize: 16, fontWeight: "700" },
}));
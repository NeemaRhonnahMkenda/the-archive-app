// src/components/goals/GoalSummaryCard.tsx
// A small goal card for the Reading and Diary pages:
//   - with a goal: this year's progress ring, pace and what to do next
//   - without one: "Set your goal" (and in December, "Plan next year")
// Tapping it opens the Goals page.

import ProgressRing from "@/components/goals/ProgressRing";
import { colors, fonts, themedStyles } from "@/constants/archive";
import { localDateString } from "@/lib/diary";
import { computeProgress, formatDuration, loadGoals, loadProgress, onGoalChange, type GoalProgress, type YearGoal } from "@/lib/goals";
import { onLibraryChange } from "@/lib/library";
import { goToMainPage } from "@/lib/nav";
import { usePathname } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, Text, View } from "react-native";

export default function GoalSummaryCard({ userId }: { userId: string | null }) {
  const pathname = usePathname();
  const today = localDateString();
  const year = Number(today.slice(0, 4));
  const december = Number(today.slice(5, 7)) === 12;

  const [state, setState] = useState<{ goal: YearGoal | null; next: YearGoal | null; g: GoalProgress | null } | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const goals = await loadGoals(userId);
      const goal = goals.find((x) => x.year === year) ?? null;
      const next = goals.find((x) => x.year === year + 1) ?? null;
      const g = goal ? computeProgress(goal, await loadProgress(year), today) : null;
      setState({ goal, next, g });
    } catch {
      setState(null); // goals not set up yet: show nothing
    }
  }, [userId, year, today]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => onGoalChange(load), [load]);
  useEffect(() => onLibraryChange(load), [load]);

  if (!state) return null;
  const open = () => goToMainPage("/goals", pathname);
  const { goal, next, g } = state;

  if (!goal || !g) {
    return (
      <Pressable onPress={open} style={({ pressed }) => [styles.card, styles.cta, pressed && { opacity: 0.9 }]} accessibilityRole="button">
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>{december && !next ? `Plan your ${year + 1} reading goal` : `Set a ${year} reading goal`}</Text>
          <Text style={styles.sub}>
            {december && !next
              ? "Pick a target and get a plan that fits how fast you read."
              : "Books, daily time or pages. Everything you've read this year counts."}
          </Text>
        </View>
        <Text style={styles.chev}>›</Text>
      </Pressable>
    );
  }

  const target = goal.books_target;
  const status =
    g.status === "done" ? "Goal reached 🎉" : g.status === "ahead" ? "Ahead of pace" : g.status === "behind" ? "A little behind" : "On track";
  const nextStep = g.slumps.ongoing
    ? `${g.slumps.ongoing.days} days since you last read. Tap for a catch-up plan.`
    : target && g.plan.booksLeft > 0 && g.plan.minutesPerDay != null
      ? `${g.plan.booksLeft} to go: about ${formatDuration(g.plan.minutesPerDay)} a reading day`
      : goal.daily_minutes
        ? `${g.todayMinutes} of ${goal.daily_minutes} min today`
        : "";

  return (
    <Pressable onPress={open} style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]} accessibilityRole="button" accessibilityHint="Opens your reading goals">
      <ProgressRing
        value={target ? g.booksDone : g.todayMinutes}
        goal={target ?? goal.daily_minutes ?? 1}
        size={64}
        stroke={6}
        marker={target ? g.timing.elapsed / g.timing.total : null}
        label={target ? `${g.booksDone} of ${target} books` : `${g.todayMinutes} of ${goal.daily_minutes} minutes today`}
      >
        <Text style={styles.ringText}>{target ? g.booksDone : g.todayMinutes}</Text>
      </ProgressRing>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.eyebrow}>{year} goal · {status}</Text>
        <Text style={styles.title} numberOfLines={1}>
          {target ? `${g.booksDone} of ${target} books` : `${goal.daily_minutes} min a day`}
        </Text>
        {!!nextStep && (
          <Text style={styles.sub} numberOfLines={2}>
            {nextStep}
          </Text>
        )}
        {december && !next && <Text style={styles.plan}>Plan {year + 1} ›</Text>}
      </View>
      <Text style={styles.chev}>›</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 22,
    padding: 14,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
  cta: { backgroundColor: colors.lilacSoft, borderColor: "rgba(154,134,185,0.3)", paddingVertical: 16 },
  eyebrow: { fontSize: 11, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase", color: colors.sage },
  title: { marginTop: 2, fontFamily: fonts.serif, fontSize: 18, lineHeight: 24, color: colors.navy },
  sub: { marginTop: 2, fontSize: 13, lineHeight: 18, color: colors.slate500 },
  plan: { marginTop: 4, fontSize: 13, fontWeight: "700", color: colors.sageDark },
  ringText: { fontFamily: fonts.serif, fontSize: 20, color: colors.navy },
  chev: { fontSize: 24, color: colors.slate400 },
}));
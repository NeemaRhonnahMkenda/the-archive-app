// src/app/goals.tsx
// Reading goals for this year and next: books, pages and daily time, with a plan built
// from your own reading speed, pace (ahead / on track / behind), slumps and a catch-up plan,
// month-by-month progress and challenges.
//   - This year: set a goal any time; books you've already finished count straight away.
//   - Next year: plan it ahead (shown from December).
//   - Past years: read-only, to look back on.
// Needs supabase/yearly-goals.sql.

import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import Glow from "@/components/Glow";
import Toast, { type ToastState } from "@/components/book/Toast";
import CatchUpCard from "@/components/goals/CatchUpCard";
import ChallengesCard from "@/components/goals/ChallengesCard";
import GoalWizard from "@/components/goals/GoalWizard";
import MonthChart from "@/components/goals/MonthChart";
import ProgressRing from "@/components/goals/ProgressRing";
import ReminderPrompt from "@/components/goals/ReminderPrompt";
import ProfileMenu from "@/components/nav/ProfileMenu";
import { bd, bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import { confirmDialog } from "@/lib/dialog";
import { localDateString } from "@/lib/diary";
import {
  HEAVY_MINUTES,
  computeProgress,
  deleteGoal,
  draftFromGoal,
  formatDuration,
  formatShortDate,
  loadGoals,
  loadProgress,
  onGoalChange,
  roundNice,
  setBooksTarget,
  suggestGoal,
  yearTiming,
  type GoalDraft,
  type GoalProgress,
  type YearGoal,
  type YearProgress,
} from "@/lib/goals";
import { onLibraryChange } from "@/lib/library";
import { supabase } from "@/lib/supabase";

const SIDE = 16;
const MAX_WIDTH = 760;

export default function GoalsPage() {
  const insets = useSafeAreaInsets();
  const today = localDateString();
  const thisYear = Number(today.slice(0, 4));
  const nextYear = thisYear + 1;

  const [userId, setUserId] = useState<string | null>(null);
  const [goals, setGoals] = useState<YearGoal[]>([]);
  const [progress, setProgress] = useState<Record<number, YearProgress>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [year, setYear] = useState(thisYear);
  const [wizard, setWizard] = useState<{ year: number; step: number } | null>(null);
  const [toast, setToast] = useState<ToastState>(null);

  const showToast = (type: "success" | "error", message: string) => setToast({ type, message, key: Date.now() });

  // ============================================================
  // Load
  // ============================================================

  const load = useCallback(
    async (uid: string, quiet = false) => {
      if (!quiet) setLoading(true);
      setError("");
      try {
        const [g, p] = await Promise.all([loadGoals(uid), loadProgress(thisYear)]);
        setGoals(g);
        setProgress((old) => ({ ...old, [thisYear]: p }));
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [thisYear]
  );

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user.id ?? null;
      setUserId(uid);
      if (uid) load(uid);
      else router.replace("/login");
    });
  }, [load]);

  // Finishing a book elsewhere updates the numbers here
  useEffect(() => onLibraryChange(() => userId && load(userId, true)), [userId, load]);
  useEffect(() => onGoalChange(() => userId && load(userId, true)), [userId, load]);

  // Past years load when you open them
  useEffect(() => {
    if (year < thisYear && !progress[year]) {
      loadProgress(year)
        .then((p) => setProgress((old) => ({ ...old, [year]: p })))
        .catch((e: Error) => showToast("error", e.message));
    }
  }, [year, thisYear, progress]);

  const refresh = () => {
    if (!userId) return;
    setRefreshing(true);
    setProgress({});
    load(userId, true);
  };

  // ============================================================
  // Derived
  // ============================================================

  const goal = goals.find((g) => g.year === year) ?? null;
  const current = progress[thisYear] ?? null;
  const pastYears = goals.map((g) => g.year).filter((y) => y < thisYear);
  const nextGoal = goals.find((g) => g.year === nextYear) ?? null;
  const t = yearTiming(year, today);

  // Next year has no reading yet: use this year's for your speed
  const yearProgress: YearProgress | null = useMemo(() => {
    if (year > thisYear) return current ? { ...current, finished: [], days: [], note_days: [], prior_authors: [] } : null;
    return progress[year] ?? null;
  }, [year, thisYear, current, progress]);

  const g: GoalProgress | null = useMemo(
    () => (goal && yearProgress ? computeProgress(goal, yearProgress, today) : null),
    [goal, yearProgress, today]
  );

  const wizardInitial: GoalDraft | null = useMemo(() => {
    if (!wizard) return null;
    const existing = goals.find((x) => x.year === wizard.year);
    return existing ? draftFromGoal(existing) : suggestGoal(wizard.year, current, today);
  }, [wizard, goals, current, today]);

  // ============================================================
  // Actions
  // ============================================================

  const openWizard = (y: number, step = 0) => setWizard({ year: y, step });

  async function changeTarget(n: number) {
    if (!goal) return;
    const ok = await confirmDialog({
      title: `Change your goal to ${n} books?`,
      message: "Your progress stays the same. Only the target changes.",
      confirmText: "Change goal",
      icon: "info",
    });
    if (!ok) return;
    try {
      await setBooksTarget(goal.id, n);
      showToast("success", `Your ${goal.year} goal is now ${n} books.`);
    } catch (e) {
      showToast("error", (e as Error).message);
    }
  }

  async function removeGoal() {
    if (!goal) return;
    const ok = await confirmDialog({
      title: `Remove your ${goal.year} goal?`,
      message: "Your books and reading sessions stay. Only the goal and its challenges are removed.",
      confirmText: "Remove goal",
      tone: "danger",
      icon: "delete",
    });
    if (!ok) return;
    try {
      await deleteGoal(goal.id);
      showToast("success", "Goal removed.");
    } catch (e) {
      showToast("error", (e as Error).message);
    }
  }

  // ============================================================
  // Render
  // ============================================================

  const yearTabs = [...pastYears.slice(0, 3).reverse(), thisYear, nextYear];

  return (
    <View style={styles.screen}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <View style={styles.topBar}>
          <Text style={styles.wordmark} maxFontSizeMultiplier={1.2}>
            The Archive
          </Text>
          <ProfileMenu />
        </View>

        <ScrollView
          contentContainerStyle={{ paddingBottom: 60 + insets.bottom }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={tc(colors.sage)} colors={[bg(colors.sage)]} />}
        >
          <View style={styles.inner}>
            <Animated.View entering={FadeInDown.duration(400)}>
              <Text style={styles.eyebrow}>Your goals</Text>
              <Text style={styles.h1}>Reading goals</Text>
              <Text style={styles.lead}>Set what you&apos;d like to read, and get a plan that fits how you read.</Text>
            </Animated.View>

            {/* Year tabs */}
            <View style={styles.tabs} accessibilityRole="tablist">
              {yearTabs.map((y) => {
                const on = y === year;
                const has = goals.some((x) => x.year === y);
                return (
                  <Pressable
                    key={y}
                    onPress={() => setYear(y)}
                    style={[styles.tab, on && styles.tabOn]}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                  >
                    <Text style={[styles.tabText, on && styles.tabTextOn]}>{y}</Text>
                    <Text style={[styles.tabSub, on && styles.tabSubOn]}>
                      {y === thisYear ? "This year" : y === nextYear ? "Next year" : "Past"}
                      {has ? " ✓" : ""}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Plan next year (December) */}
            {!loading && !nextGoal && year === thisYear && Number(today.slice(5, 7)) === 12 && (
              <Pressable onPress={() => openWizard(nextYear)} style={({ pressed }) => [styles.banner, pressed && { opacity: 0.9 }]} accessibilityRole="button">
                <View style={{ flex: 1 }}>
                  <Text style={styles.bannerTitle}>{nextYear} starts in {yearTiming(nextYear, today).startsIn} days</Text>
                  <Text style={styles.bannerText}>Plan your goal now so you start the year ready.</Text>
                </View>
                <Text style={styles.bannerCta}>Plan {nextYear} ›</Text>
              </Pressable>
            )}

            {loading ? (
              <View style={styles.center}>
                <ActivityIndicator color={tc(colors.sage)} />
                <Text style={styles.muted}>Loading your goals…</Text>
              </View>
            ) : error ? (
              <View style={[styles.card, { marginTop: 18, alignItems: "center", gap: 12 }]}>
                <Text style={[styles.muted, { textAlign: "center" }]}>{error}</Text>
                <Pressable onPress={() => userId && load(userId)} style={styles.btnOutline}>
                  <Text style={styles.btnOutlineText}>Try again</Text>
                </Pressable>
              </View>
            ) : !goal ? (
              <NoGoal
                year={year}
                phase={t.phase}
                startsIn={t.startsIn}
                current={current}
                past={progress[year] ?? null}
                suggestion={suggestGoal(year, current, today)}
                onStart={() => openWizard(year)}
              />
            ) : !g ? (
              <View style={styles.center}>
                <ActivityIndicator color={tc(colors.sage)} />
              </View>
            ) : (
              <Dashboard
                goal={goal}
                g={g}
                progress={yearProgress!}
                onEdit={(step) => openWizard(goal.year, step)}
                onNewTarget={changeTarget}
                onRemove={removeGoal}
                onError={(m) => showToast("error", m)}
              />
            )}
          </View>
        </ScrollView>
      </SafeAreaView>

      {userId && wizard && wizardInitial && (
        <GoalWizard
          open
          onClose={() => setWizard(null)}
          userId={userId}
          existing={goals.find((x) => x.year === wizard.year) ?? null}
          initial={wizardInitial}
          progress={current}
          booksDoneThisYear={wizard.year === thisYear ? current?.finished.length ?? 0 : 0}
          startStep={wizard.step}
          onSaved={(y) => {
            setWizard(null);
            setYear(y);
            showToast("success", `Your ${y} goal is saved. Happy reading!`);
          }}
        />
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </View>
  );
}

// ============================================================
// No goal yet
// ============================================================

function NoGoal({
  year,
  phase,
  startsIn,
  current,
  past,
  suggestion,
  onStart,
}: {
  year: number;
  phase: "past" | "current" | "future";
  startsIn: number;
  current: YearProgress | null;
  past: YearProgress | null;
  suggestion: GoalDraft;
  onStart: () => void;
}) {
  const data = phase === "past" ? past : current;
  const finished = data?.finished.length ?? 0;
  const minutes = data?.days.reduce((s, d) => s + d.minutes, 0) ?? 0;
  const days = new Set([...(data?.days ?? []).map((d) => d.date), ...(data?.note_days ?? [])]).size;
  const pages = data?.finished.reduce((s, b) => s + (b.pages ?? 0), 0) ?? 0;

  return (
    <Animated.View entering={FadeInDown.duration(300)} style={{ marginTop: 18, gap: 14 }}>
      <View style={styles.card}>
        <Text style={styles.h2}>
          {phase === "future" ? `Plan ${year}` : phase === "current" ? `No goal for ${year} yet` : `No goal was set for ${year}`}
        </Text>
        <Text style={styles.body}>
          {phase === "future"
            ? `${year} starts in ${startsIn} days. ${
                finished ? `This year you've finished ${finished} ${finished === 1 ? "book" : "books"}. ` : ""
              }How about ${suggestion.books_target} books in ${year}?`
            : phase === "current"
              ? "It's not too late. Set one now and everything you've read since 1 January counts."
              : "Here's how that year went."}
        </Text>
        {phase !== "past" && (
          <Pressable onPress={onStart} style={({ pressed }) => [styles.btnDark, { marginTop: 16 }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <Text style={styles.btnDarkText}>{phase === "future" ? `Plan my ${year} goal` : `Set a ${year} goal`}</Text>
          </Pressable>
        )}
      </View>

      {phase !== "future" && data && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>{phase === "current" ? `Your ${year} so far` : `Your ${year}`}</Text>
          <View style={styles.tiles}>
            <Tile value={String(finished)} label={finished === 1 ? "book finished" : "books finished"} />
            <Tile value={minutes ? (minutes >= 600 ? `${Math.round(minutes / 60)} h` : formatDuration(minutes)) : "—"} label="reading time" />
            <Tile value={String(days)} label={days === 1 ? "day with reading" : "days with reading"} />
            <Tile value={pages ? pages.toLocaleString() : "—"} label="pages finished" />
          </View>
          {!minutes && <Text style={styles.hint}>Log sessions in the Diary to track your time and spot slumps.</Text>}
        </View>
      )}
    </Animated.View>
  );
}

// ============================================================
// Goal dashboard
// ============================================================

const STATUS: Record<string, { text: string; color: string; bg: string }> = {
  ahead: { text: "Ahead", color: "#3f5541", bg: "#e3ece3" },
  on_track: { text: "On track", color: "#3f5541", bg: "#eef3ee" },
  behind: { text: "Behind", color: "#7a5a17", bg: "#f6ecd6" },
  done: { text: "Goal reached", color: "#7a5a17", bg: "#f6ecd6" },
  not_started: { text: "Not started", color: "#475569", bg: "rgba(15,23,42,0.06)" },
};

function Dashboard({
  goal,
  g,
  progress,
  onEdit,
  onNewTarget,
  onRemove,
  onError,
}: {
  goal: YearGoal;
  g: GoalProgress;
  progress: YearProgress;
  onEdit: (step: number) => void;
  onNewTarget: (n: number) => void;
  onRemove: () => void;
  onError: (m: string) => void;
}) {
  const t = g.timing;
  const editable = t.phase !== "past";
  const status = STATUS[g.status];

  // The main ring: books, else pages, else time
  const main = goal.books_target
    ? { value: g.booksDone, target: goal.books_target, unit: "books", one: "book" }
    : goal.pages_target
      ? { value: g.pagesDone, target: goal.pages_target, unit: "pages", one: "page" }
      : {
          value: Math.round(g.minutesTotal / 60),
          target: Math.round(((goal.daily_minutes ?? 0) * t.total * goal.days_per_week) / 7 / 60),
          unit: "hours",
          one: "hour",
        };
  const left = Math.max(main.target - main.value, 0);
  const marker = t.phase === "current" ? t.elapsed / t.total : null;

  const diffText =
    g.status === "ahead" && goal.books_target
      ? `${Math.floor(g.diff)} ${Math.floor(g.diff) === 1 ? "book" : "books"} ahead of pace`
      : g.status === "behind" && goal.books_target
        ? `${Math.ceil(-g.diff)} ${Math.ceil(-g.diff) === 1 ? "book" : "books"} behind pace`
        : null;

  return (
    <Animated.View entering={FadeInDown.duration(300)} style={{ marginTop: 18, gap: 14 }}>
      {/* ---------- Hero ---------- */}
      <View style={styles.card}>
        <View style={styles.heroRow}>
          <ProgressRing value={main.value} goal={main.target} size={136} stroke={11} marker={marker} label={`${main.value} of ${main.target} ${main.unit}`}>
            <Text style={styles.ringBig}>{main.value.toLocaleString()}</Text>
            <Text style={styles.ringSmall}>of {main.target.toLocaleString()} {main.unit}</Text>
          </ProgressRing>
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <View style={[styles.pill, { backgroundColor: bg(status.bg) }]}>
              <Text style={[styles.pillText, { color: tc(status.color) }]}>{status.text}</Text>
            </View>
            {t.phase === "future" ? (
              <Text style={styles.heroLine}>Starts in {t.startsIn} days</Text>
            ) : g.status === "done" ? (
              <Text style={styles.heroLine}>You did it! Anything more is a bonus.</Text>
            ) : (
              <Text style={styles.heroLine}>
                {left.toLocaleString()} to go{t.phase === "current" ? `, ${t.remaining} days left` : ""}
              </Text>
            )}
            {diffText && <Text style={styles.heroSub}>{diffText}</Text>}
            {g.projection != null && goal.books_target && g.status !== "done" && (
              <Text style={styles.heroSub}>At this pace: about {g.projection} books by 31 December</Text>
            )}
            {t.phase === "past" && (
              <Text style={styles.heroSub}>{g.booksDone >= (goal.books_target ?? Infinity) ? "Goal reached 🎉" : "Final result"}</Text>
            )}
          </View>
        </View>
        {!!goal.note && <Text style={styles.motto}>“{goal.note}”</Text>}
        {marker != null && goal.books_target && (
          <Text style={styles.hint}>The small mark on the ring shows where you&apos;d be on an even pace.</Text>
        )}
      </View>

      {/* ---------- Reminders (asked once) ---------- */}
      {editable && <ReminderPrompt dailyMinutes={goal.daily_minutes} />}

      {/* ---------- Plan ---------- */}
      {t.phase !== "past" && g.status !== "done" && (goal.books_target || goal.daily_minutes) && <PlanCard goal={goal} g={g} onEdit={() => onEdit(0)} />}

      {/* ---------- Catch up / slump ---------- */}
      <CatchUpCard goal={goal} g={g} shortShelf={progress.short_shelf} onNewTarget={onNewTarget} />

      {/* ---------- Daily time ---------- */}
      {goal.daily_minutes && t.phase === "current" && <DailyCard goal={goal} g={g} />}

      {/* ---------- Pages ---------- */}
      {goal.pages_target && goal.books_target && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Pages</Text>
          <Text style={styles.body}>
            {g.pagesDone.toLocaleString()} of {goal.pages_target.toLocaleString()} pages from the books you&apos;ve finished
          </Text>
          <Bar value={g.pagesDone / goal.pages_target} />
        </View>
      )}

      {/* ---------- Months ---------- */}
      {t.phase !== "future" && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Month by month</Text>
          <MonthChart
            months={g.months}
            currentMonth={g.currentMonth}
            booksPerMonth={goal.books_target ? goal.books_target / 12 : null}
            minutesPerMonth={goal.daily_minutes ? (goal.daily_minutes * 30.44 * goal.days_per_week) / 7 : null}
          />
          {g.undatedThisYear > 0 && (
            <Text style={styles.hint}>
              {g.undatedThisYear} {g.undatedThisYear === 1 ? "book has" : "books have"} a year but no month, so {g.undatedThisYear === 1 ? "it isn't" : "they aren't"} in a bar.
            </Text>
          )}
        </View>
      )}

      {/* ---------- Slumps ---------- */}
      {t.phase !== "future" && <SlumpCard g={g} slumpDays={goal.slump_days} />}

      {/* ---------- Challenges ---------- */}
      {(g.challenges.length > 0 || editable) && (
        <ChallengesCard items={g.challenges} editable={editable} onEdit={() => onEdit(2)} onError={onError} />
      )}

      {progress.undated_finished > 0 && t.phase !== "future" && (
        <View style={[styles.card, styles.noteCard]}>
          <Text style={styles.body}>
            {progress.undated_finished} finished {progress.undated_finished === 1 ? "book has" : "books have"} no finish date, so{" "}
            {progress.undated_finished === 1 ? "it doesn't" : "they don't"} count towards any year. Add when you finished{" "}
            {progress.undated_finished === 1 ? "it" : "them"} on the book page.
          </Text>
        </View>
      )}

      {/* ---------- Actions ---------- */}
      {editable && (
        <View style={styles.actions}>
          <Pressable onPress={() => onEdit(0)} style={({ pressed }) => [styles.btnDark, { flex: 1 }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
            <Text style={styles.btnDarkText}>Edit goal</Text>
          </Pressable>
          <Pressable onPress={onRemove} style={({ pressed }) => [styles.btnGhost, pressed && { opacity: 0.7 }]} accessibilityRole="button">
            <Text style={styles.btnGhostText}>Remove</Text>
          </Pressable>
        </View>
      )}
    </Animated.View>
  );
}

// ============================================================
// Plan
// ============================================================

function PlanCard({ goal, g, onEdit }: { goal: YearGoal; g: GoalProgress; onEdit: () => void }) {
  const p = g.plan;
  const days = g.timing.phase === "future" ? g.timing.total : g.timing.remaining;
  const short = days < 60;
  const rows: { label: string; value: string }[] = [];

  if (goal.books_target && p.booksLeft > 0) {
    rows.push(
      short
        ? { label: "Books", value: `${p.booksLeft} in the next ${days} days` }
        : { label: "Books", value: `${roundNice(p.perMonth)} a month (${p.every})` }
    );
    if (p.minutesPerDay != null)
      rows.push({
        label: "Time",
        value: `${formatDuration(p.minutesPerDay)} on each reading day${goal.days_per_week < 7 ? `, ${goal.days_per_week} days a week` : ""}`,
      });
    if (p.pagesPerDay != null) rows.push({ label: "Pages", value: `about ${p.pagesPerDay} a reading day` });
  }
  if (goal.daily_minutes) {
    const n = p.booksFromTime ?? 0;
    const adds =
      g.timing.phase === "future"
        ? `about ${Math.floor(n)} books in ${goal.year}`
        : n < 1
          ? "less than a book before the year ends"
          : `about ${Math.floor(n)} more ${Math.floor(n) === 1 ? "book" : "books"} by 31 December`;
    rows.push({
      label: "Your habit",
      value: `${formatDuration(goal.daily_minutes)} a day${goal.days_per_week < 7 ? `, ${goal.days_per_week} days a week` : ""}: ${adds}`,
    });
  }

  const gap = goal.daily_minutes && p.minutesPerDay != null ? p.minutesPerDay - goal.daily_minutes : null;

  return (
    <View style={styles.card}>
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        <Text style={[styles.cardTitle, { flex: 1 }]}>{g.timing.phase === "future" ? "Your plan" : "Plan for the rest of the year"}</Text>
        <Pressable onPress={onEdit} hitSlop={8}>
          <Text style={styles.link}>Adjust</Text>
        </Pressable>
      </View>
      {rows.map((r, i) => (
        <View key={r.label} style={[styles.planRow, i > 0 && styles.rule]}>
          <Text style={styles.planLabel}>{r.label}</Text>
          <Text style={styles.planValue}>{r.value}</Text>
        </View>
      ))}
      {gap != null && gap > 5 && (
        <Text style={[styles.hint, { color: tc("#8a6a22") }]}>
          Your daily time is about {formatDuration(gap)} short of what the book goal needs.
          {p.minutesPerDay! > HEAVY_MINUTES ? " A smaller book target may be easier to reach." : ""}
        </Text>
      )}
      {gap != null && gap <= 5 && goal.books_target && p.booksLeft > 0 && (
        <Text style={[styles.hint, { color: tc(colors.sageDark) }]}>✓ Your daily time is enough for your book goal.</Text>
      )}
      <Text style={styles.speed}>
        {g.speed.fromMySessions ? `You read about ${g.speed.pagesPerHour} pages an hour` : `Using a typical ${g.speed.pagesPerHour} pages an hour`}, and{" "}
        {g.speed.fromMyBooks ? "your" : "a typical"} book is about {g.speed.bookPages} pages (≈ {roundNice(g.speed.hoursPerBook)} h).
        {!g.speed.fromMySessions && " Log sessions with page numbers in the Diary to use your own speed."}
      </Text>
    </View>
  );
}

// ============================================================
// Daily time
// ============================================================

function DailyCard({ goal, g }: { goal: YearGoal; g: GoalProgress }) {
  const target = goal.daily_minutes!;
  const met = g.todayMinutes >= target;
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Today and this week</Text>
      <View style={[styles.heroRow, { marginTop: 12 }]}>
        <ProgressRing value={g.todayMinutes} goal={target} size={96} stroke={8} label={`${g.todayMinutes} of ${target} minutes today`}>
          <Text style={styles.ringMid}>{g.todayMinutes}</Text>
          <Text style={styles.ringSmall}>of {target} min</Text>
        </ProgressRing>
        <View style={{ flex: 1, gap: 8 }}>
          <Text style={styles.heroLine}>{met ? "Today's reading done ✓" : `${target - g.todayMinutes} min to go today`}</Text>
          <View style={styles.week} accessibilityLabel={`Read on ${g.daysReadThisWeek} days this week`}>
            {g.week.map((d, i) => (
              <View key={d.date} style={{ alignItems: "center", gap: 4 }}>
                <View
                  style={[
                    styles.dot,
                    d.read && { backgroundColor: bg(colors.sage), borderColor: bd(colors.sage) },
                    d.today && !d.read && { borderColor: bd(colors.navy) },
                    d.future && { opacity: 0.4 },
                  ]}
                />
                <Text style={[styles.dotLabel, d.today && { color: tc(colors.navy), fontWeight: "700" }]}>{"MTWTFSS"[i]}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.heroSub}>
            {g.daysReadThisWeek} of {goal.days_per_week} reading days this week · average {formatDuration(g.avgMinutesPerDay)} a day this year
          </Text>
        </View>
      </View>
      <Pressable
        onPress={() => router.push({ pathname: "/diary", params: { log: "new" } })}
        style={({ pressed }) => [styles.btnOutline, { marginTop: 14 }, pressed && { opacity: 0.7 }]}
        accessibilityRole="button"
      >
        <Text style={styles.btnOutlineText}>Log a session</Text>
      </Pressable>
    </View>
  );
}

// ============================================================
// Slumps
// ============================================================

function SlumpCard({ g, slumpDays }: { g: GoalProgress; slumpDays: number }) {
  if (!g.hasSessions) {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Slumps</Text>
        <Text style={styles.body}>
          Log your reading sessions in the Diary and the app will spot slumps (gaps of {slumpDays}+ days) and help you catch up.
        </Text>
        {g.slumps.quietMonths.length > 0 && (
          <Text style={styles.hint}>Months with no finished books: {g.slumps.quietMonths.join(", ")}.</Text>
        )}
      </View>
    );
  }
  const list = [...(g.slumps.ongoing ? [g.slumps.ongoing] : []), ...g.slumps.past].slice(0, 4);
  return (
    <View style={styles.card}>
      <Text style={styles.cardTitle}>Slumps</Text>
      {list.length === 0 && !g.slumps.ongoing ? (
        <Text style={styles.body}>No slumps this year: you never went {slumpDays} days without reading. Lovely.</Text>
      ) : (
        <>
          <Text style={styles.body}>
            Gaps of {slumpDays} or more days without reading. {g.slumps.past.length + (g.slumps.ongoing ? 1 : 0)} this year
            {g.slumps.longest ? `, the longest ${g.slumps.longest.days} days` : ""}.
          </Text>
          {list.map((s) => (
            <View key={s.from} style={styles.slumpRow}>
              <Text style={styles.slumpDates}>
                {formatShortDate(s.from)} – {s.ongoing ? "now" : formatShortDate(s.to)}
              </Text>
              <View style={styles.slumpTrack}>
                <View style={[styles.slumpFill, s.ongoing && { backgroundColor: bg(colors.gold) }, { width: `${Math.min(100, (s.days / Math.max(g.slumps.longest?.days ?? s.days, 1)) * 100)}%` }]} />
              </View>
              <Text style={styles.slumpDays}>{s.days} d</Text>
            </View>
          ))}
        </>
      )}
      {g.slumps.quietMonths.length > 0 && <Text style={styles.hint}>Quiet months: {g.slumps.quietMonths.join(", ")}.</Text>}
    </View>
  );
}

// ============================================================
// Small pieces
// ============================================================

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

function Bar({ value }: { value: number }) {
  const v = Math.min(Math.max(value, 0), 1);
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${v * 100}%`, backgroundColor: bg(v >= 1 ? colors.gold : colors.sage) }]} />
    </View>
  );
}


// ============================================================
// Styles
// ============================================================

const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: colors.cream },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 20, paddingVertical: 8 },
  wordmark: { fontFamily: fonts.serif, fontSize: 20, color: colors.navy },
  inner: { width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center", paddingHorizontal: SIDE },
  center: { paddingVertical: 60, alignItems: "center", gap: 10 },
  eyebrow: { fontSize: 11.5, fontWeight: "600", letterSpacing: 2.4, textTransform: "uppercase", color: colors.sage },
  h1: { marginTop: 8, fontFamily: fonts.serif, fontSize: 40, lineHeight: 48, color: colors.navy },
  lead: { marginTop: 8, fontSize: 16, lineHeight: 24, color: colors.slate600 },
  h2: { fontFamily: fonts.serif, fontSize: 24, lineHeight: 30, color: colors.navy },
  cardTitle: { fontFamily: fonts.serif, fontSize: 21, lineHeight: 27, color: colors.navy },
  body: { marginTop: 6, fontSize: 14.5, lineHeight: 21, color: colors.slate600 },
  muted: { fontSize: 14, color: colors.slate500 },
  hint: { marginTop: 10, fontSize: 12.5, lineHeight: 18, color: colors.slate500 },
  speed: { marginTop: 12, fontSize: 12, lineHeight: 17, color: colors.slate500 },
  link: { fontSize: 14, color: colors.sageDark, textDecorationLine: "underline", marginTop: 4 },
  card: { borderRadius: 24, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(15,23,42,0.06)", padding: 18 },
  noteCard: { backgroundColor: colors.lilacSoft },

  tabs: { marginTop: 20, flexDirection: "row", gap: 8 },
  tab: {
    flex: 1,
    minHeight: 58,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: colors.field,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 6,
  },
  tabOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  tabText: { fontFamily: fonts.serif, fontSize: 18, color: colors.navy },
  tabTextOn: { color: colors.cream },
  tabSub: { fontSize: 11, color: colors.slate500, marginTop: 1 },
  tabSubOn: { color: "rgba(253,250,243,0.7)" },

  banner: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 20,
    padding: 16,
    backgroundColor: colors.lilacSoft,
    borderWidth: 1,
    borderColor: "rgba(154,134,185,0.35)",
  },
  bannerTitle: { fontFamily: fonts.serif, fontSize: 17, color: colors.navy },
  bannerText: { marginTop: 2, fontSize: 13, color: colors.slate600 },
  bannerCta: { fontSize: 14, fontWeight: "700", color: colors.navy },

  heroRow: { flexDirection: "row", alignItems: "center", gap: 18 },
  ringBig: { fontFamily: fonts.serif, fontSize: 38, lineHeight: 44, color: colors.navy },
  ringMid: { fontFamily: fonts.serif, fontSize: 28, lineHeight: 32, color: colors.navy },
  ringSmall: { fontSize: 11.5, color: colors.slate500, textAlign: "center" },
  pill: { alignSelf: "flex-start", borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  pillText: { fontSize: 12.5, fontWeight: "700" },
  heroLine: { fontSize: 16, fontWeight: "600", lineHeight: 22, color: colors.navy },
  heroSub: { fontSize: 13, lineHeight: 18, color: colors.slate500 },
  motto: { marginTop: 14, fontFamily: fonts.serifItalic, fontSize: 16, lineHeight: 22, color: colors.slate600 },

  planRow: { paddingVertical: 12, gap: 2 },
  rule: { borderTopWidth: 1, borderTopColor: "rgba(15,23,42,0.06)" },
  planLabel: { fontSize: 11.5, fontWeight: "700", letterSpacing: 1, textTransform: "uppercase", color: colors.slate400 },
  planValue: { fontSize: 15.5, lineHeight: 22, color: colors.navy },

  week: { flexDirection: "row", justifyContent: "space-between", maxWidth: 240 },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, borderColor: "rgba(15,23,42,0.15)" },
  dotLabel: { fontSize: 10.5, color: colors.slate400 },

  slumpRow: { marginTop: 10, flexDirection: "row", alignItems: "center", gap: 10 },
  slumpDates: { width: 110, fontSize: 13, color: colors.slate600 },
  slumpTrack: { flex: 1, height: 8, borderRadius: 4, backgroundColor: "rgba(15,23,42,0.06)", overflow: "hidden" },
  slumpFill: { height: "100%", borderRadius: 4, backgroundColor: colors.goldLight },
  slumpDays: { width: 36, textAlign: "right", fontSize: 13, fontWeight: "700", color: colors.navy },

  tiles: { marginTop: 12, flexDirection: "row", flexWrap: "wrap", gap: 10 },
  tile: { flexBasis: "47%", flexGrow: 1, borderRadius: 16, padding: 14, backgroundColor: colors.cardSoft, borderWidth: 1, borderColor: "rgba(15,23,42,0.05)" },
  tileValue: { fontFamily: fonts.serif, fontSize: 24, color: colors.navy },
  tileLabel: { marginTop: 2, fontSize: 12.5, color: colors.slate500 },

  track: { marginTop: 10, height: 10, borderRadius: 5, backgroundColor: "rgba(15,23,42,0.06)", overflow: "hidden" },
  fill: { height: "100%", borderRadius: 5 },

  actions: { flexDirection: "row", gap: 10, marginTop: 4 },
  btnDark: { minHeight: 50, borderRadius: 25, backgroundColor: colors.navy, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 },
  btnDarkText: { color: colors.cream, fontSize: 15, fontWeight: "600" },
  btnGhost: { minHeight: 50, paddingHorizontal: 22, borderRadius: 25, borderWidth: 1, borderColor: "rgba(161,78,67,0.35)", justifyContent: "center" },
  btnGhostText: { fontSize: 15, color: "#a14e43", fontWeight: "600" },
  btnOutline: { minHeight: 46, paddingHorizontal: 18, borderRadius: 23, borderWidth: 1, borderColor: colors.sage, alignItems: "center", justifyContent: "center" },
  btnOutlineText: { fontSize: 14.5, fontWeight: "600", color: colors.sageDark },
}));
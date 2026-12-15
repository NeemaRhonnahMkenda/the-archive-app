// src/lib/goals.ts
// Reading goals: loading and saving (yearly_goals, goal_challenges, get_goal_progress),
// plus the maths that turns a goal into a plan:
//   - pace: ahead, on track or behind, and where you'll end the year
//   - plan: books a month, minutes a day, from your own reading speed
//   - slumps: gaps with no reading, and a catch-up plan
//   - challenges: counted automatically from the books you finish
// Needs supabase/yearly-goals.sql.

import { localDateString } from "@/lib/diary";
import { supabase } from "@/lib/supabase";

// ============================================================
// Types
// ============================================================

export type ChallengeKind =
  | "manual"
  | "from_shelf"
  | "new_authors"
  | "long_books"
  | "short_books"
  | "audiobooks"
  | "ebooks"
  | "print"
  | "loved";

export interface Challenge {
  id: string;
  goal_id: string;
  kind: ChallengeKind;
  title: string;
  target: number;
  progress: number; // manual challenges only
  position: number;
}

export interface YearGoal {
  id: string;
  user_id: string;
  year: number;
  books_target: number | null;
  pages_target: number | null;
  daily_minutes: number | null;
  days_per_week: number;
  slump_days: number;
  note: string | null;
  challenges: Challenge[];
}

/** What the goal setup sheet edits */
export interface GoalDraft {
  year: number;
  books_target: number | null;
  pages_target: number | null;
  daily_minutes: number | null;
  days_per_week: number;
  slump_days: number;
  note: string;
  challenges: {
    id?: string;
    kind: ChallengeKind;
    title: string;
    target: number;
    progress?: number;
  }[];
}

export interface FinishedBook {
  id: string;
  title: string;
  author: string | null;
  pages: number | null;
  format: string | null;
  month: number | null;
  rating: number | null;
  added_at: string;
}

export interface ShelfBook {
  id: string;
  title: string;
  author: string | null;
  pages: number | null;
  cover_url: string | null;
}

export interface YearProgress {
  finished: FinishedBook[];
  prior_authors: string[];
  days: { date: string; minutes: number; pages: number }[];
  note_days: string[];
  speed: { pages: number; minutes: number; sessions: number } | null;
  avg_pages: number | null;
  avg_pages_all: number | null;
  short_shelf: ShelfBook[];
  reading_now: ShelfBook[];
  undated_finished: number;
}

// ============================================================
// Challenge presets
// ============================================================

export const CHALLENGE_PRESETS: {
  kind: ChallengeKind;
  title: string;
  target: number;
  hint: string;
}[] = [
  {
    kind: "from_shelf",
    title: "Read from my shelf",
    target: 10,
    hint: "Books you owned before the year began",
  },
  {
    kind: "new_authors",
    title: "Try new authors",
    target: 5,
    hint: "Authors you haven't finished before",
  },
  {
    kind: "long_books",
    title: "Tackle big books",
    target: 3,
    hint: "400 pages or more",
  },
  {
    kind: "short_books",
    title: "Quick reads",
    target: 6,
    hint: "Under 200 pages",
  },
  {
    kind: "audiobooks",
    title: "Listen to audiobooks",
    target: 4,
    hint: "Books saved as audiobooks",
  },
  {
    kind: "ebooks",
    title: "Read ebooks",
    target: 4,
    hint: "Books saved as ebooks",
  },
  {
    kind: "loved",
    title: "Find new favourites",
    target: 5,
    hint: "Books you rate 4 stars or more",
  },
];

export const KIND_HINT: Record<ChallengeKind, string> = {
  manual: "You count this one yourself",
  ...Object.fromEntries(CHALLENGE_PRESETS.map((p) => [p.kind, p.hint])),
} as Record<ChallengeKind, string>;

// ============================================================
// Changes (so other pages refresh their goal card)
// ============================================================

const listeners = new Set<() => void>();
export function onGoalChange(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const emitGoalChange = () => listeners.forEach((l) => l());

// ============================================================
// Database
// ============================================================

const GOAL_SELECT =
  "id, user_id, year, books_target, pages_target, daily_minutes, days_per_week, slump_days, note, challenges:goal_challenges(id, goal_id, kind, title, target, progress, position)";

export async function loadGoals(userId: string): Promise<YearGoal[]> {
  const { data, error } = await supabase
    .from("yearly_goals")
    .select(GOAL_SELECT)
    .eq("user_id", userId)
    .order("year", { ascending: false });
  if (error) {
    console.warn("Goals load failed:", error.message);
    throw new Error(
      error.code === "42P01"
        ? "Goals aren't set up yet. Run yearly-goals.sql in Supabase."
        : "Your goals couldn't load.",
    );
  }
  return ((data ?? []) as unknown as YearGoal[]).map((g) => ({
    ...g,
    challenges: [...(g.challenges ?? [])].sort(
      (a, b) => a.position - b.position,
    ),
  }));
}

export async function loadProgress(year: number): Promise<YearProgress> {
  const { data, error } = await supabase.rpc("get_goal_progress", {
    p_year: year,
  });
  if (error) {
    console.warn("Goal progress failed:", error.message);
    throw new Error("Your reading for this year couldn't load.");
  }
  const p = (data ?? {}) as Partial<YearProgress>;
  return {
    finished: p.finished ?? [],
    prior_authors: p.prior_authors ?? [],
    days: p.days ?? [],
    note_days: p.note_days ?? [],
    speed: p.speed ?? null,
    avg_pages: p.avg_pages ?? null,
    avg_pages_all: p.avg_pages_all ?? null,
    short_shelf: p.short_shelf ?? [],
    reading_now: p.reading_now ?? [],
    undated_finished: p.undated_finished ?? 0,
  };
}

/** Creates or updates the goal for draft.year, and its challenges */
export async function saveGoalDraft(
  userId: string,
  draft: GoalDraft,
  existing: YearGoal | null,
) {
  const row = {
    user_id: userId,
    year: draft.year,
    books_target: draft.books_target,
    pages_target: draft.pages_target,
    daily_minutes: draft.daily_minutes,
    days_per_week: draft.days_per_week,
    slump_days: draft.slump_days,
    note: draft.note.trim() || null,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await supabase
    .from("yearly_goals")
    .upsert(row, { onConflict: "user_id,year" })
    .select("id")
    .single();
  if (error || !data) {
    console.warn("Goal save failed:", error?.message);
    throw new Error("Your goal couldn't be saved. Try again.");
  }
  const goalId = (data as { id: string }).id;

  // Challenges: remove the ones taken out, update the rest, add new ones
  const keep = new Set(
    draft.challenges.map((c) => c.id).filter(Boolean) as string[],
  );
  const removed = (existing?.challenges ?? [])
    .filter((c) => !keep.has(c.id))
    .map((c) => c.id);
  if (removed.length) {
    const { error: delError } = await supabase
      .from("goal_challenges")
      .delete()
      .in("id", removed);
    if (delError) console.warn("Challenge delete failed:", delError.message);
  }

  const rows = draft.challenges.map((c, position) => ({
    ...(c.id ? { id: c.id } : {}),
    goal_id: goalId,
    user_id: userId,
    kind: c.kind,
    title: c.title.trim().slice(0, 80) || "Challenge",
    target: Math.max(1, Math.round(c.target)),
    progress: c.progress ?? 0,
    position,
  }));
  const updates = rows.filter((r) => "id" in r);
  const inserts = rows.filter((r) => !("id" in r));
  const results = await Promise.all([
    updates.length ? supabase.from("goal_challenges").upsert(updates) : null,
    inserts.length ? supabase.from("goal_challenges").insert(inserts) : null,
  ]);
  const challengeError = results.find((r) => r?.error)?.error;
  if (challengeError) {
    console.warn("Challenge save failed:", challengeError.message);
    throw new Error(
      "Your goal was saved, but some challenges weren't. Try again.",
    );
  }

  // This year's daily time also drives the Diary's goal ring
  if (draft.year === new Date().getFullYear() && draft.daily_minutes) {
    const { error: dailyError } = await supabase.from("reading_goals").upsert(
      {
        user_id: userId,
        daily_minutes: draft.daily_minutes,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id" },
    );
    if (dailyError) console.warn("Diary goal sync failed:", dailyError.message);
  }

  emitGoalChange();
  return goalId;
}

export async function setBooksTarget(goalId: string, target: number) {
  const { error } = await supabase
    .from("yearly_goals")
    .update({ books_target: target, updated_at: new Date().toISOString() })
    .eq("id", goalId);
  if (error) throw new Error("The goal couldn't be changed. Try again.");
  emitGoalChange();
}

export async function setChallengeProgress(id: string, progress: number) {
  const { error } = await supabase
    .from("goal_challenges")
    .update({ progress: Math.max(0, progress) })
    .eq("id", id);
  if (error) throw new Error("That couldn't be saved. Try again.");
}

export async function deleteGoal(goalId: string) {
  const { error } = await supabase
    .from("yearly_goals")
    .delete()
    .eq("id", goalId);
  if (error) throw new Error("The goal couldn't be removed. Try again.");
  emitGoalChange();
}

// ============================================================
// Dates
// ============================================================

const DAY = 86400000;
const toDate = (s: string) => new Date(`${s}T00:00:00`);
const daysBetween = (a: string, b: string) =>
  Math.round((toDate(b).getTime() - toDate(a).getTime()) / DAY);

export const isLeap = (y: number) =>
  (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysInYear = (y: number) => (isLeap(y) ? 366 : 365);

export type YearPhase = "past" | "current" | "future";

export function yearTiming(year: number, today = localDateString()) {
  const thisYear = Number(today.slice(0, 4));
  const total = daysInYear(year);
  const phase: YearPhase =
    year < thisYear ? "past" : year > thisYear ? "future" : "current";
  const elapsed =
    phase === "past"
      ? total
      : phase === "future"
        ? 0
        : daysBetween(`${year}-01-01`, today) + 1;
  const left = total - elapsed;
  const startsIn = phase === "future" ? daysBetween(today, `${year}-01-01`) : 0;
  return {
    phase,
    total,
    elapsed,
    left,
    remaining: phase === "current" ? left + 1 : left,
    startsIn,
    today,
  };
}

export const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export function formatShortDate(date: string) {
  return toDate(date).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}

// ============================================================
// Reading speed
// ============================================================

export const TYPICAL_PAGES_PER_HOUR = 30;
export const TYPICAL_BOOK_PAGES = 320;

export function readingSpeed(p: YearProgress | null) {
  const s = p?.speed;
  const mine = !!s && s.minutes >= 60 && s.sessions >= 3 && s.pages > 0;
  const pagesPerHour = mine
    ? Math.round((s!.pages / s!.minutes) * 60)
    : TYPICAL_PAGES_PER_HOUR;
  const bookPages = p?.avg_pages ?? p?.avg_pages_all ?? TYPICAL_BOOK_PAGES;
  return {
    pagesPerHour: Math.min(Math.max(pagesPerHour, 5), 200),
    bookPages,
    hoursPerBook: bookPages / Math.min(Math.max(pagesPerHour, 5), 200),
    fromMySessions: mine,
    fromMyBooks: p?.avg_pages != null,
  };
}

export type Speed = ReturnType<typeof readingSpeed>;

// ============================================================
// Turning goals into numbers
// ============================================================

/** Minutes a reading day needed to finish `books` books in `days` days */
export function minutesForBooks(
  books: number,
  days: number,
  daysPerWeek: number,
  speed: Speed,
) {
  if (books <= 0) return 0;
  const readingDays = Math.max(1, (days * daysPerWeek) / 7);
  return Math.ceil(
    (((books * speed.bookPages) / speed.pagesPerHour) * 60) / readingDays,
  );
}

/** Books you'd finish reading `minutes` a reading day for `days` days */
export function booksForMinutes(
  minutes: number,
  days: number,
  daysPerWeek: number,
  speed: Speed,
) {
  const readingDays = (days * daysPerWeek) / 7;
  return (minutes * readingDays * (speed.pagesPerHour / 60)) / speed.bookPages;
}

export function describeEvery(books: number, days: number) {
  if (books <= 0) return null;
  const every = days / books;
  if (every < 1.5)
    return `about ${Math.round((books / days) * 7)} books a week`;
  if (every < 10) return `a book every ${Math.round(every)} days`;
  return `a book every ${Math.round(every / 7)} weeks`;
}

export const roundNice = (n: number) =>
  n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;

export function formatDuration(minutes: number) {
  const m = Math.max(0, Math.round(minutes));
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h} h ${r} min` : `${h} h`;
}

// ============================================================
// Progress for one goal
// ============================================================

export type PaceStatus =
  | "ahead"
  | "on_track"
  | "behind"
  | "not_started"
  | "done";

export function computeProgress(
  goal: YearGoal,
  p: YearProgress,
  today = localDateString(),
) {
  const t = yearTiming(goal.year, today);
  const speed = readingSpeed(p);

  // ---------- Books and pages ----------
  const booksDone = p.finished.length;
  const pagesDone = p.finished.reduce((sum, b) => sum + (b.pages ?? 0), 0);

  // ---------- Time ----------
  const minutesTotal = p.days.reduce((s, d) => s + d.minutes, 0);
  const activeDays = new Set([
    ...p.days.filter((d) => d.minutes > 0 || d.pages > 0).map((d) => d.date),
    ...p.note_days,
  ]);
  const todayMinutes = p.days.find((d) => d.date === today)?.minutes ?? 0;

  // This week (Monday to Sunday)
  const now = toDate(today);
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    const date = localDateString(d);
    return {
      date,
      read: activeDays.has(date),
      future: date > today,
      today: date === today,
    };
  });
  const daysReadThisWeek = week.filter((d) => d.read).length;

  // ---------- Pace ----------
  const share = t.elapsed / t.total;
  const target = goal.books_target;
  let status: PaceStatus = "not_started";
  let expected = 0;
  let diff = 0;
  if (t.phase === "future") status = "not_started";
  else if (target && booksDone >= target) status = "done";
  else if (target) {
    expected = target * share;
    diff = booksDone - expected;
    status = diff >= 1 ? "ahead" : diff <= -1 ? "behind" : "on_track";
  } else if (goal.daily_minutes) {
    // Time-only goal: compare average minutes a reading day with the goal
    const expectedMinutes =
      (goal.daily_minutes * (t.elapsed * goal.days_per_week)) / 7;
    const r = expectedMinutes ? minutesTotal / expectedMinutes : 1;
    status = r >= 1.1 ? "ahead" : r < 0.85 ? "behind" : "on_track";
  }

  // Where you'll end up at this pace (from three weeks in)
  const projection =
    t.phase === "current" && t.elapsed >= 21
      ? Math.floor(booksDone / share)
      : null;

  // ---------- The plan for the rest of the year ----------
  const days = t.phase === "future" ? t.total : t.remaining;
  const booksLeft = target ? Math.max(target - booksDone, 0) : 0;
  const plan = {
    booksLeft,
    perMonth: booksLeft / Math.max(days / 30.44, 0.5),
    perWeek: booksLeft / Math.max(days / 7, 1),
    every: describeEvery(booksLeft, days),
    minutesPerDay: target
      ? minutesForBooks(booksLeft, days, goal.days_per_week, speed)
      : null,
    pagesPerDay: target
      ? Math.ceil(
          (booksLeft * speed.bookPages) /
            Math.max(1, (days * goal.days_per_week) / 7),
        )
      : null,
    // What the daily time goal alone would add up to
    booksFromTime: goal.daily_minutes
      ? booksForMinutes(goal.daily_minutes, days, goal.days_per_week, speed)
      : null,
  };

  // ---------- Months ----------
  const months = MONTHS.map((label, i) => ({
    label,
    books: 0,
    minutes: 0,
    month: i + 1,
  }));
  let undatedThisYear = 0;
  for (const b of p.finished) {
    if (b.month && b.month >= 1 && b.month <= 12) months[b.month - 1].books++;
    else undatedThisYear++;
  }
  for (const d of p.days)
    months[Number(d.date.slice(5, 7)) - 1].minutes += d.minutes;
  const currentMonth =
    t.phase === "current"
      ? Number(today.slice(5, 7))
      : t.phase === "past"
        ? 13
        : 0;

  // ---------- Slumps ----------
  const slumps = findSlumps(goal, [...activeDays], months, t, today);

  // ---------- Challenges ----------
  const challenges = goal.challenges.map((c) => ({
    ...c,
    count: countChallenge(c, p, goal.year),
  }));

  return {
    timing: t,
    speed,
    booksDone,
    pagesDone,
    minutesTotal,
    activeDays: activeDays.size,
    todayMinutes,
    week,
    daysReadThisWeek,
    avgMinutesPerDay: t.elapsed ? minutesTotal / t.elapsed : 0,
    status,
    expected,
    diff,
    projection,
    plan,
    months,
    currentMonth,
    undatedThisYear,
    slumps,
    challenges,
    hasSessions: p.days.length > 0 || p.note_days.length > 0,
  };
}

export type GoalProgress = ReturnType<typeof computeProgress>;

// ============================================================
// Slumps
// ============================================================

export interface Slump {
  from: string;
  to: string;
  days: number;
  ongoing: boolean;
}

function findSlumps(
  goal: YearGoal,
  dates: string[],
  months: { label: string; books: number; minutes: number }[],
  t: ReturnType<typeof yearTiming>,
  today: string,
) {
  const limit = goal.slump_days;
  const sorted = dates.filter((d) => d.startsWith(String(goal.year))).sort();
  const list: Slump[] = [];
  const end = t.phase === "current" ? today : `${goal.year}-12-31`;

  // A slow start: nothing logged in the first weeks of the year
  if (sorted.length) {
    const lead = daysBetween(`${goal.year}-01-01`, sorted[0]);
    if (lead >= limit)
      list.push({
        from: `${goal.year}-01-01`,
        to: addDay(sorted[0], -1),
        days: lead,
        ongoing: false,
      });
  }

  for (let i = 1; i < sorted.length; i++) {
    const gap = daysBetween(sorted[i - 1], sorted[i]) - 1;
    if (gap >= limit)
      list.push({
        from: addDay(sorted[i - 1], 1),
        to: addDay(sorted[i], -1),
        days: gap,
        ongoing: false,
      });
  }

  // Since the last day you read
  const last = sorted[sorted.length - 1] ?? null;
  const sinceLast = last ? daysBetween(last, end) : null;
  if (last && sinceLast !== null && t.phase !== "future") {
    // This year: today isn't over, so only full days missed count
    const gap = t.phase === "current" ? sinceLast - 1 : sinceLast;
    if (gap >= limit)
      list.push({
        from: addDay(last, 1),
        to: t.phase === "current" ? addDay(end, -1) : end,
        days: gap,
        ongoing: t.phase === "current",
      });
  }

  // Quiet months: finished months with no books finished and very little time
  const activeMonths = months.filter((m) => m.minutes > 0);
  const avgMinutes = activeMonths.length
    ? activeMonths.reduce((s, m) => s + m.minutes, 0) / activeMonths.length
    : 0;
  const lastFullMonth =
    t.phase === "current"
      ? Number(today.slice(5, 7)) - 1
      : t.phase === "past"
        ? 12
        : 0;
  const quietMonths = months
    .slice(0, Math.max(lastFullMonth, 0))
    .filter(
      (m) =>
        m.books === 0 && (avgMinutes ? m.minutes < avgMinutes * 0.35 : true),
    )
    .map((m) => m.label);

  const ongoing = list.find((s) => s.ongoing) ?? null;
  const past = list.filter((s) => !s.ongoing).sort((a, b) => b.days - a.days);
  return {
    ongoing,
    past,
    longest: [...list].sort((a, b) => b.days - a.days)[0] ?? null,
    quietMonths,
    daysSinceLast: sinceLast,
    cooling:
      !ongoing &&
      sinceLast !== null &&
      sinceLast >= Math.ceil(limit / 2) &&
      t.phase === "current",
  };
}

function addDay(date: string, n: number) {
  const d = toDate(date);
  d.setDate(d.getDate() + n);
  return localDateString(d);
}

// ============================================================
// Catch-up plans
// ============================================================

export function catchUpPlans(goal: YearGoal, g: GoalProgress) {
  if (g.timing.phase !== "current" || !goal.books_target || g.status === "done")
    return null;
  const behind = Math.ceil(g.expected - g.booksDone);
  if (behind < 1 && !g.slumps.ongoing) return null;

  const speed = g.speed;
  const days = g.timing.remaining;
  const base = goal.daily_minutes ?? 0;
  const dpw = goal.days_per_week;

  // 1. Spread over the rest of the year
  const spread = minutesForBooks(g.plan.booksLeft, days, dpw, speed);

  // 2. Four-week sprint to close the gap, then back to the normal plan
  //    (only when there's enough of the year left for it to make sense)
  const sprintDays = 28;
  const normalPerDay = minutesForBooks(
    Math.max(g.plan.booksLeft - Math.max(behind, 0), 0),
    days,
    dpw,
    speed,
  );
  const sprintExtra =
    behind > 0 ? minutesForBooks(behind, sprintDays, dpw, speed) : 0;
  const sprint =
    days >= 42 && behind > 0
      ? {
          days: sprintDays,
          minutes: normalPerDay + sprintExtra,
          extra: sprintExtra,
        }
      : null;

  // 3. A realistic new target
  const realistic = Math.max(
    g.booksDone + Math.round(booksForMinutes(base || 20, days, dpw, speed)),
    g.projection ?? 0,
    g.booksDone + 1,
  );

  return {
    behind: Math.max(behind, 0),
    spread: {
      minutes: spread,
      extra: base ? Math.max(spread - base, 0) : null,
    },
    sprint,
    realistic: Math.min(realistic, goal.books_target - 1),
    shortBooksNeeded: behind,
  };
}

export const SLUMP_TIPS = [
  {
    title: "Start tiny",
    body: "Read for 10 minutes today. Small sessions rebuild the habit faster than big plans.",
  },
  {
    title: "Pick something short",
    body: "A short book or a novella gives a quick win and gets you moving again.",
  },
  {
    title: "Switch format",
    body: "Try an audiobook on a walk or commute. Listening counts.",
  },
  {
    title: "Reread a favourite",
    body: "A comfort book you already love is easy to sink back into.",
  },
  {
    title: "Same time, same place",
    body: "Tie reading to something you do daily: your morning tea, or bedtime.",
  },
  {
    title: "Drop what isn't working",
    body: "If a book feels like homework, it's fine to stop and start another.",
  },
];

// ============================================================
// Challenges
// ============================================================

export function countChallenge(c: Challenge, p: YearProgress, year: number) {
  const f = p.finished;
  const yearStart = `${year}-01-01`;
  switch (c.kind) {
    case "manual":
      return c.progress;
    case "from_shelf":
      return f.filter((b) => b.added_at && b.added_at.slice(0, 10) < yearStart)
        .length;
    case "new_authors": {
      const before = new Set(p.prior_authors);
      const fresh = new Set(
        f
          .map((b) => b.author?.trim().toLowerCase())
          .filter((a): a is string => !!a && !before.has(a)),
      );
      return fresh.size;
    }
    case "long_books":
      return f.filter((b) => (b.pages ?? 0) >= 400).length;
    case "short_books":
      return f.filter((b) => b.pages != null && b.pages > 0 && b.pages < 200)
        .length;
    case "audiobooks":
      return f.filter((b) => b.format === "audiobook").length;
    case "ebooks":
      return f.filter((b) => b.format === "ebook").length;
    case "print":
      return f.filter((b) => !b.format || b.format === "print").length;
    case "loved":
      return f.filter((b) => (b.rating ?? 0) >= 4).length;
  }
}

// ============================================================
// Suggestions for a new goal
// ============================================================

/** A sensible starting point for a year's goal, from how you read this year */
export function suggestGoal(
  year: number,
  thisYear: YearProgress | null,
  today = localDateString(),
): GoalDraft {
  const speed = readingSpeed(thisYear);
  const t = yearTiming(year, today);
  const nowYear = Number(today.slice(0, 4));
  let books = 12;

  if (thisYear) {
    const done = thisYear.finished.length;
    const elapsed = yearTiming(nowYear, today).elapsed;
    const pace = elapsed >= 30 ? (done / elapsed) * daysInYear(nowYear) : done;
    if (year > nowYear)
      books = Math.max(6, Math.round(pace * 1.1)); // a little more than this year
    else books = Math.max(done + 1, Math.round(pace)); // this year: where you're heading
  }
  const days = t.phase === "future" ? t.total : t.remaining;
  const doneSoFar =
    t.phase === "current" ? (thisYear?.finished.length ?? 0) : 0;
  const minutes = Math.min(
    180,
    Math.max(10, roundTo5(minutesForBooks(books - doneSoFar, days, 7, speed))),
  );

  return {
    year,
    books_target: books,
    pages_target: null,
    daily_minutes: minutes,
    days_per_week: 7,
    slump_days: 7,
    note: "",
    challenges: [],
  };
}

export const roundTo5 = (n: number) => Math.max(5, Math.round(n / 5) * 5);

/** More than this a day is hard to keep up, so the app suggests a smaller target */
export const HEAVY_MINUTES = 180;

export function draftFromGoal(g: YearGoal): GoalDraft {
  return {
    year: g.year,
    books_target: g.books_target,
    pages_target: g.pages_target,
    daily_minutes: g.daily_minutes,
    days_per_week: g.days_per_week,
    slump_days: g.slump_days,
    note: g.note ?? "",
    challenges: g.challenges.map((c) => ({
      id: c.id,
      kind: c.kind,
      title: c.title,
      target: c.target,
      progress: c.progress,
    })),
  };
}

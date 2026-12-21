// src/lib/familyFun.ts
// The interactive Family page: data from the ff_* functions in supabase/family-fun.sql,
// plus everything worked out on the phone (streaks, leaderboard titles, badges,
// taste match, family stats, overlaps and Archie's family greeting).

import type { FamIconName } from "@/components/family/fun/icons";
import type { ArchieLine, ArchieMood } from "@/lib/archie";
import { addDays, localDateString } from "@/lib/diary";
import type { FamilyBook, MemberMeta } from "@/lib/family";
import { signCovers } from "@/lib/library";
import { moodMeta } from "@/lib/moods";
import { supabase } from "@/lib/supabase";
import { buildIndex, matchBook } from "@/lib/wishlist";

// ============================================================
// Types (shapes returned by the SQL functions)
// ============================================================

export interface MiniBook {
  id: string | null;
  title: string;
  author: string | null;
  cover_url: string | null;
  custom_cover_path?: string | null;
  pages?: number | null;
  user_id?: string;
  isbn_13?: string | null;
  isbn_10?: string | null;
}

export interface LovedBook extends MiniBook {
  moods: string[];
  rating: number;
}

export interface MemberStats {
  user_id: string;
  days: { d: string; m: number; p: number }[]; // last 60 days, newest first
  minutes_week: number;
  pages_week: number;
  days_week: number;
  minutes_last_week: number;
  minutes_month: number;
  pages_year: number;
  minutes_year: number;
  finished_year: number;
  genres_week: number;
  current: (MiniBook & { page: number | null; count: number }) | null;
  loved: LovedBook[];
  moods: Record<string, number>;
}

export interface Challenge {
  id: string;
  title: string;
  kind: "books" | "hours" | "pages";
  target: number;
  starts_on: string;
  ends_on: string;
  created_by: string;
  shares: Record<string, number>;
}

export interface ClubProgress {
  user_id: string;
  page: number;
  chapter: string | null;
  rating: number | null;
  joined: boolean;
  updated_at: string | null;
}

export interface Club {
  id: string;
  title: string;
  author: string | null;
  cover_url: string | null;
  book_id: string | null;
  total_pages: number | null;
  status: "active" | "finished";
  started_by: string;
  created_at: string;
  finished_at: string | null;
  notes: number;
  progress: ClubProgress[];
}

export interface ClubNote {
  id: string;
  user_id: string;
  page: number;
  created_at: string;
  locked: boolean;
  body: string | null;
}

export interface ReadAlong {
  id: string;
  title: string;
  note: string | null;
  starts_at: string;
  local_date: string;
  minutes: number;
  created_by: string;
  rsvps: Record<string, boolean>;
  joined: Record<string, { pages: number; minutes: number }> | null;
}

export interface Rec {
  id: string;
  from_user: string;
  note: string | null;
  created_at: string;
  book: MiniBook & { user_id: string };
}

export type LoanStatus =
  | "requested"
  | "lent"
  | "returned"
  | "declined"
  | "cancelled";
export interface Loan {
  id: string;
  status: LoanStatus;
  owner_id: string;
  borrower_id: string;
  due_on: string | null;
  note: string | null;
  created_at: string;
  lent_at: string | null;
  returned_at: string | null;
  book: MiniBook;
}

export interface Cheer {
  id: string;
  from_user: string;
  kind: "clap" | "keep_going";
  created_at: string;
  seen: boolean;
}

export interface Overview {
  family_id: string;
  today: string;
  week_start: string;
  members: MemberStats[];
  weekdays: Record<string, number>;
  challenges: Challenge[];
  clubs: Club[];
  readalongs: ReadAlong[];
  recs: Rec[];
  loans: Loan[];
  badges: Record<string, string>;
  cheers_in: Cheer[];
  cheers_sent_today: string[];
  share_review_text: boolean;
}

export type FeedKind =
  | "finished"
  | "started"
  | "added"
  | "club_started"
  | "club_finished"
  | "readalong"
  | "challenge"
  | "badge";

export interface FeedItem {
  key: string;
  kind: FeedKind;
  user_id: string | null;
  day: string;
  at: string;
  book: MiniBook | null;
  rating: number | null;
  count: number | null;
  extra: Record<string, unknown> | string[] | null;
  reactions: { emoji: string; users: string[] }[];
}

export interface WishItem {
  id: string;
  user_id: string;
  title: string;
  author: string | null;
  isbn_13: string | null;
  isbn_10: string | null;
  cover_url: string | null;
  created_at: string;
  claimed_by: string | null;
  owned_by: string[];
}

export interface FamilyReview {
  user_id: string;
  book_id: string;
  status: string | null;
  rating: number | null;
  finished_year: number | null;
  finished_month: number | null;
  review_text: string | null;
}

export interface Wrap {
  month: string;
  minutes: number;
  pages: number;
  days: number;
  books: number;
  per_member: Record<string, { minutes: number; pages: number; books: number }>;
  loved: (MiniBook & { rating: number; user_id: string }) | null;
  busiest_day: string | null;
}

/** Reactions are stored by these keys (see family-fun.sql); the page draws them as line icons */
export const REACTIONS = ["👏", "📚", "🔥", "❤️"] as const;
export const REACTION_META: Record<
  (typeof REACTIONS)[number],
  { icon: FamIconName; label: string; color: string }
> = {
  "👏": { icon: "star", label: "Well done", color: "#c69a3d" },
  "📚": { icon: "book", label: "Want to read it", color: "#5f7a62" },
  "🔥": { icon: "flame", label: "On fire", color: "#d0743c" },
  "❤️": { icon: "heart", label: "Love it", color: "#c0566b" },
};

// ============================================================
// Errors: the SQL functions raise friendly messages; show those
// ============================================================

function friendly(
  error: { message?: string; code?: string } | null,
  fallback: string,
) {
  if (!error) return null;
  console.warn("Family:", error.message);
  if (
    error.code === "PGRST202" ||
    /function .* does not exist|schema cache/i.test(error.message ?? "")
  )
    return new Error(
      "This needs a database update. Run family-fun.sql in Supabase.",
    );
  if (error.code === "P0001" && error.message) return new Error(error.message);
  return new Error(fallback);
}

async function call<T>(
  fn: string,
  args: Record<string, unknown>,
  fallback: string,
): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  const err = friendly(error, fallback);
  if (err) throw err;
  return data as T;
}

// ============================================================
// Changes (so the page and the host refresh together)
// ============================================================

const listeners = new Set<() => void>();
export function onFamilyChange(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const emitFamilyChange = () => listeners.forEach((fn) => fn());

async function act<T>(
  fn: string,
  args: Record<string, unknown>,
  fallback: string,
) {
  const out = await call<T>(fn, args, fallback);
  emitFamilyChange();
  return out;
}

// ============================================================
// Loading
// ============================================================

/** Covers for the small books in the overview (private photos need signed links) */
async function signAll(list: (MiniBook | null | undefined)[]) {
  const books = list.filter(
    (b): b is MiniBook & { custom_cover_path: string } =>
      !!b?.custom_cover_path,
  );
  if (books.length) await signCovers(books).catch(() => {});
}

export async function loadOverview(): Promise<Overview | null> {
  const data = await call<Overview | null>(
    "ff_overview",
    { p_today: localDateString() },
    "Your family's reading couldn't load.",
  );
  if (!data) return null;
  await signAll([
    ...data.members.map((m) => m.current),
    ...data.members.flatMap((m) => m.loved),
    ...data.recs.map((r) => r.book),
    ...data.loans.map((l) => l.book),
  ]);
  return data;
}

export async function loadFeed(): Promise<FeedItem[]> {
  const items = await call<FeedItem[]>(
    "ff_feed",
    { p_today: localDateString(), p_limit: 40 },
    "The family feed couldn't load.",
  );
  await signAll(items.map((i) => i.book));
  return items ?? [];
}

export const loadClubNotes = (clubId: string, myPage: number) =>
  call<ClubNote[]>(
    "ff_club_notes",
    { p_club: clubId, p_my_page: myPage },
    "Notes couldn't load.",
  );

export const loadWishlists = () =>
  call<WishItem[]>("ff_wishlists", {}, "Family wishlists couldn't load.");

export const loadFamilyReviews = (
  isbn13: string | null,
  isbn10: string | null,
  title: string,
) =>
  call<FamilyReview[]>(
    "ff_book_reviews",
    { p_isbn13: isbn13, p_isbn10: isbn10, p_title: title },
    "Family reviews couldn't load.",
  );

export async function loadWrap(month: Date): Promise<Wrap | null> {
  const first = localDateString(
    new Date(month.getFullYear(), month.getMonth(), 1),
  );
  const wrap = await call<Wrap | null>(
    "ff_wrap",
    { p_month: first },
    "The wrap couldn't be made.",
  );
  if (wrap?.loved) await signAll([wrap.loved]);
  return wrap;
}

// ============================================================
// Actions
// ============================================================

export const react = (key: string, emoji: string) =>
  call<boolean>(
    "ff_react",
    { p_key: key, p_emoji: emoji },
    "That reaction didn't save.",
  );

export const createChallenge = (c: {
  title: string;
  kind: Challenge["kind"];
  target: number;
  starts: string;
  ends: string;
}) =>
  act<string>(
    "ff_create_challenge",
    {
      p_title: c.title,
      p_kind: c.kind,
      p_target: c.target,
      p_starts: c.starts,
      p_ends: c.ends,
    },
    "The challenge couldn't be created.",
  );
export const updateChallenge = (
  id: string,
  c: {
    title: string;
    kind: Challenge["kind"];
    target: number;
    starts: string;
    ends: string;
  },
) =>
  act<void>(
    "ff_update_challenge",
    {
      p_id: id,
      p_title: c.title,
      p_kind: c.kind,
      p_target: c.target,
      p_starts: c.starts,
      p_ends: c.ends,
    },
    "The challenge couldn't be saved.",
  );
export const deleteChallenge = (id: string) =>
  act<void>(
    "ff_delete_challenge",
    { p_id: id },
    "The challenge couldn't be deleted.",
  );

export const startClub = (bookId: string) =>
  act<string>(
    "ff_start_club",
    { p_book_id: bookId },
    "The book club couldn't be started.",
  );
export const saveClubProgress = (
  clubId: string,
  page: number,
  chapter: string | null,
  rating: number | null,
) =>
  act<void>(
    "ff_club_progress",
    { p_club: clubId, p_page: page, p_chapter: chapter, p_rating: rating },
    "Your progress couldn't be saved.",
  );
export const finishClub = (clubId: string) =>
  act<void>(
    "ff_finish_club",
    { p_club: clubId },
    "The book club couldn't be finished.",
  );
export const changeClubBook = (clubId: string, bookId: string) =>
  act<void>(
    "ff_change_club_book",
    { p_club: clubId, p_book_id: bookId },
    "The club book couldn't be changed.",
  );
export const deleteClub = (clubId: string) =>
  act<void>(
    "ff_delete_club",
    { p_club: clubId },
    "The book club couldn't be deleted.",
  );
export const addClubNote = (clubId: string, page: number, body: string) =>
  act<void>(
    "ff_club_note",
    { p_club: clubId, p_page: page, p_body: body },
    "Your note couldn't be saved.",
  );

export const createReadAlong = (r: {
  title: string;
  startsAt: Date;
  minutes: number;
  note: string;
}) =>
  act<string>(
    "ff_create_readalong",
    {
      p_title: r.title,
      p_starts: r.startsAt.toISOString(),
      p_local_date: localDateString(r.startsAt),
      p_minutes: r.minutes,
      p_note: r.note,
    },
    "The read-along couldn't be planned.",
  );
export const rsvp = (id: string, going: boolean) =>
  act<void>(
    "ff_rsvp",
    { p_id: id, p_going: going },
    "Your answer couldn't be saved.",
  );
export const updateReadAlong = (
  id: string,
  r: { title: string; startsAt: Date; minutes: number; note: string },
) =>
  act<void>(
    "ff_update_readalong",
    {
      p_id: id,
      p_title: r.title,
      p_starts: r.startsAt.toISOString(),
      p_local_date: localDateString(r.startsAt),
      p_minutes: r.minutes,
      p_note: r.note,
    },
    "The read-along couldn't be saved.",
  );
export const deleteReadAlong = (id: string) =>
  act<void>(
    "ff_delete_readalong",
    { p_id: id },
    "The read-along couldn't be deleted.",
  );

export const recommend = (to: string, bookId: string, note: string) =>
  act<void>(
    "ff_recommend",
    { p_to: to, p_book_id: bookId, p_note: note },
    "The recommendation couldn't be sent.",
  );
export const updateRec = (id: string, status: "borrowed" | "dismissed") =>
  act<void>(
    "ff_rec_update",
    { p_id: id, p_status: status },
    "That couldn't be saved.",
  );

export const requestLoan = (bookId: string, note: string | null) =>
  act<void>(
    "ff_request_loan",
    { p_book_id: bookId, p_note: note },
    "The request couldn't be sent.",
  );
export const lendBook = (bookId: string, borrower: string, due: string) =>
  act<void>(
    "ff_lend",
    { p_book_id: bookId, p_borrower: borrower, p_due: due },
    "The loan couldn't be saved.",
  );
export const loanAction = (
  id: string,
  action: "accept" | "decline" | "cancel" | "returned" | "extend",
  due: string | null = null,
) =>
  act<void>(
    "ff_loan_action",
    { p_id: id, p_action: action, p_due: due },
    "That couldn't be saved.",
  );

export const claimWish = (wishId: string, claim: boolean) =>
  call<void>(
    "ff_claim",
    { p_wish_id: wishId, p_claim: claim },
    "That couldn't be saved.",
  );

export const setShareReviewText = (share: boolean) =>
  act<void>(
    "ff_set_prefs",
    { p_share_review_text: share },
    "That setting couldn't be saved.",
  );

export const awardBadge = (badge: BadgeId) =>
  call<boolean>(
    "ff_award_badge",
    { p_badge: badge },
    "Badge couldn't be saved.",
  );

export const cheer = (to: string, kind: Cheer["kind"]) =>
  act<void>(
    "ff_cheer",
    { p_to: to, p_kind: kind, p_today: localDateString() },
    "Your cheer couldn't be sent.",
  );

export const markCheersSeen = () =>
  supabase
    .rpc("ff_cheers_seen")
    .then(({ error }) => error && console.warn("Cheers seen:", error.message));

export const registerPushToken = (token: string, platform: "android" | "ios") =>
  supabase
    .rpc("ff_register_push", { p_token: token, p_platform: platform })
    .then(
      ({ error }) =>
        error && console.warn("Push token not saved:", error.message),
    );

// ============================================================
// Streaks and today
// ============================================================

export function streakOf(
  m: MemberStats | undefined,
  today = localDateString(),
) {
  if (!m)
    return { streak: 0, readToday: false, minutesToday: 0, pagesToday: 0 };
  const byDay = new Map(m.days.map((d) => [d.d, d]));
  const todayRow = byDay.get(today);
  let day = todayRow ? today : addDays(today, -1);
  let streak = 0;
  while (byDay.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return {
    streak,
    readToday: !!todayRow,
    minutesToday: todayRow?.m ?? 0,
    pagesToday: todayRow?.p ?? 0,
  };
}

/** 7, 14, 30, 50, 100... days glow gold */
export const isMilestone = (streak: number) =>
  streak > 0 && (streak % 7 === 0 || [30, 50, 100, 365].includes(streak));

export function currentProgress(m: MemberStats) {
  const c = m.current;
  if (!c || !c.pages || !c.page) return null;
  return Math.max(0, Math.min(1, c.page / c.pages));
}

// ============================================================
// Names
// ============================================================

/** "The Khanda Family" -> "The Khandas"; anything else stays as it is */
export function familyShortName(name: string) {
  const m = /^(?:the\s+)?([A-Za-z'-]+)\s+family$/i.exec(name.trim());
  if (!m) return name.trim();
  const base = m[1];
  return `The ${/s$/i.test(base) ? base : `${base}s`}`;
}

const firstName = (meta: MemberMeta) => meta.name.replace(/^@/, "");

export function hoursLabel(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const h = minutes / 60;
  return `${h >= 10 ? Math.round(h) : Math.round(h * 10) / 10} ${h === 1 ? "hour" : "hours"}`;
}

// ============================================================
// Archie's family greeting
// ============================================================

export function familyGreeting(
  familyName: string,
  ov: Overview,
  metaFor: (id: string) => MemberMeta,
  myId: string,
  now = new Date(),
): { mood: ArchieMood; headline: string; lines: ArchieLine[] } {
  const short = familyShortName(familyName);
  const today = ov.today;
  const pulses = ov.members.map((m) => ({ m, ...streakOf(m, today) }));
  const weekMinutes = ov.members.reduce((s, m) => s + m.minutes_week, 0);
  const weekPages = ov.members.reduce((s, m) => s + m.pages_week, 0);
  const readToday = pulses.filter((p) => p.readToday);
  const best = [...pulses].sort((a, b) => b.streak - a.streak)[0];
  const others = pulses.filter((p) => p.m.user_id !== myId);
  const hour = now.getHours();
  const who = (id: string) =>
    id === myId ? "You're" : `${firstName(metaFor(id))}'s`;
  const whose = (id: string) =>
    id === myId ? "your" : `${firstName(metaFor(id))}'s`;

  // Bad news first worked out, so Archie can react to it
  const atRisk = pulses.filter((p) => p.streak >= 3 && !p.readToday);
  const myOverdue = ov.loans.filter(
    (l) =>
      l.status === "lent" &&
      l.borrower_id === myId &&
      !!l.due_on &&
      l.due_on < today,
  );
  const theirOverdue = ov.loans.filter(
    (l) =>
      l.status === "lent" &&
      l.owner_id === myId &&
      !!l.due_on &&
      l.due_on < today,
  );
  const dayOfWeek = (new Date(`${today}T00:00:00`).getDay() + 6) % 7; // 0 = Monday
  const quietWeek = weekMinutes === 0 && weekPages === 0 && dayOfWeek >= 3;
  const doneChallenge = ov.challenges.find(
    (c) => c.ends_on >= today && challengeTotal(c) >= c.target,
  );

  const lines: ArchieLine[] = [];
  lines.push(
    weekMinutes > 0
      ? {
          text: `${short} read ${hoursLabel(weekMinutes)} this week${weekPages ? ` (${weekPages.toLocaleString()} pages)` : ""}.`,
          mood: weekMinutes >= 600 ? "ecstatic" : "happy",
        }
      : {
          text: `${short} haven't logged any reading this week yet.`,
          mood: quietWeek ? "angry" : "worried",
        },
  );
  if (best && best.streak >= 2)
    lines.push({
      text: `${who(best.m.user_id)} on a ${best.streak}-day streak!`,
      mood: isMilestone(best.streak) ? "ecstatic" : "celebrate",
    });
  for (const p of atRisk.slice(0, 2))
    lines.push({
      text:
        hour >= 21
          ? `${whose(p.m.user_id)[0].toUpperCase()}${whose(p.m.user_id).slice(1)} ${p.streak}-day streak ends at midnight!`
          : `${whose(p.m.user_id)[0].toUpperCase()}${whose(p.m.user_id).slice(1)} ${p.streak}-day streak needs reading today.`,
      mood: hour >= 21 ? "dire" : "worried",
    });
  if (readToday.length)
    lines.push(
      readToday.length === ov.members.length
        ? { text: "Everyone has read today. What a family!", mood: "ecstatic" }
        : {
            text: `${readToday.length} of ${ov.members.length} have read today.`,
            mood: "happy",
          },
    );
  for (const l of myOverdue.slice(0, 1))
    lines.push({
      text: `"${l.book.title}" was due back to ${firstName(metaFor(l.owner_id))} ${dueLabel(l.due_on, today).replace(" overdue", "")} ago!`,
      mood: "angry",
    });
  for (const l of theirOverdue.slice(0, 1))
    lines.push({
      text: `${firstName(metaFor(l.borrower_id))} still has your "${l.book.title}". It's ${dueLabel(l.due_on, today)}.`,
      mood: "worried",
    });
  if (doneChallenge)
    lines.push({
      text: `Challenge complete: "${doneChallenge.title}"!`,
      mood: "ecstatic",
    });
  const reading = ov.members.filter((m) => m.current);
  if (reading.length)
    lines.push({
      text: `${reading.length === 1 ? "1 book" : `${reading.length} books`} on the go: ${reading
        .slice(0, 2)
        .map((m) => `"${m.current!.title}"`)
        .join(" and ")}${reading.length > 2 ? "…" : ""}`,
      mood: "happy",
    });
  const club = ov.clubs.find((c) => c.status === "active");
  if (club)
    lines.push({
      text: `Book club: "${club.title}". Who'll finish first?`,
      mood: "happy",
    });
  if (!others.length)
    lines.push({
      text: "Invite someone and I'll keep score for the whole family.",
      mood: "happy",
    });

  // Headline: the biggest news wins
  const everyone =
    ov.members.length > 1 && readToday.length === ov.members.length;
  let mood: ArchieMood;
  let headline: string;
  if (everyone) {
    mood = "ecstatic";
    headline = "Everyone read today!";
  } else if (best && isMilestone(best.streak) && best.readToday) {
    mood = "ecstatic";
    headline = `${who(best.m.user_id)} on a ${best.streak}-day streak!`;
  } else if (myOverdue.length) {
    mood = "angry";
    headline = `"${myOverdue[0].book.title}" is overdue! Time to give it back.`;
  } else if (atRisk.length && hour >= 21) {
    mood = "dire";
    headline =
      atRisk.length === 1
        ? `${whose(atRisk[0].m.user_id)[0].toUpperCase()}${whose(atRisk[0].m.user_id).slice(1)} ${atRisk[0].streak}-day streak is about to end!`
        : `${atRisk.length} streaks end at midnight!`;
  } else if (quietWeek) {
    mood = "angry";
    headline = "Nobody has read since Monday?!";
  } else if (readToday.length) {
    mood = best && best.streak >= 3 ? "celebrate" : "happy";
    headline =
      best && best.streak >= 3
        ? `${who(best.m.user_id)} on a ${best.streak}-day streak!`
        : `${short} read ${hoursLabel(weekMinutes)} this week`;
  } else if (hour >= 18) {
    mood = "worried";
    headline = "Nobody has read today yet...";
  } else {
    mood = hour < 11 ? "sleepy" : "happy";
    headline = hour < 12 ? `Morning, ${short}!` : `Hello, ${short}!`;
  }
  return { mood, headline, lines };
}

// ============================================================
// Weekly leaderboard (kind version: everyone gets a title)
// ============================================================

export type BoardMetric = "minutes" | "pages";

export interface BoardRow {
  user_id: string;
  value: number;
  title: string;
  icon: FamIconName;
  hint: string;
}

export function leaderboard(ov: Overview, metric: BoardMetric): BoardRow[] {
  const ms = ov.members;
  const taken = new Map<
    string,
    { title: string; icon: FamIconName; hint: string }
  >();
  const give = (
    pick: MemberStats | undefined,
    title: string,
    icon: FamIconName,
    hint: string,
  ) => {
    if (pick && !taken.has(pick.user_id))
      taken.set(pick.user_id, { title, icon, hint });
  };
  const top = <T>(list: T[], score: (x: T) => number) =>
    [...list]
      .filter((x) => score(x) > 0)
      .sort((a, b) => score(b) - score(a))[0];

  const free = () => ms.filter((m) => !taken.has(m.user_id));
  give(
    top(free(), (m) => m.pages_week),
    "Page Machine",
    "books",
    "Most pages this week",
  );
  give(
    top(free(), (m) => m.days_week),
    "Most Consistent",
    "calendar",
    "Read on the most days",
  );
  give(
    top(free(), (m) =>
      m.minutes_week >= 30 && m.minutes_week > m.minutes_last_week * 1.5
        ? m.minutes_week - m.minutes_last_week
        : 0,
    ),
    "Comeback Reader",
    "trend",
    "Way up on last week",
  );
  give(
    top(free(), (m) => (m.genres_week >= 2 ? m.genres_week : 0)),
    "Genre Explorer",
    "globe",
    "Most genres this week",
  );
  give(
    top(free(), (m) => m.minutes_week),
    "Night Owl",
    "moon",
    "Putting in the hours",
  );
  for (const m of free()) {
    if (m.minutes_week > 0 || m.pages_week > 0)
      give(m, "Steady Reader", "sprout", "Every page counts");
    else give(m, "Saving Up", "cup", "A fresh week awaits");
  }

  return ms
    .map((m) => ({
      user_id: m.user_id,
      value: metric === "minutes" ? m.minutes_week : m.pages_week,
      ...taken.get(m.user_id)!,
    }))
    .sort((a, b) => b.value - a.value);
}

// ============================================================
// Badges
// ============================================================

export type BadgeId =
  | "first_club"
  | "pages_1000_week"
  | "everyone_today"
  | "week_together"
  | "shelf_100"
  | "shelf_500"
  | "first_rec"
  | "first_loan"
  | "first_readalong"
  | "challenge_done"
  | "hours_24_month";

export const BADGES: {
  id: BadgeId;
  icon: FamIconName;
  title: string;
  hint: string;
}[] = [
  {
    id: "everyone_today",
    icon: "users",
    title: "All Together",
    hint: "Every member read on the same day",
  },
  {
    id: "week_together",
    icon: "flame",
    title: "Family Fire",
    hint: "Everyone read every day for a week",
  },
  {
    id: "pages_1000_week",
    icon: "books",
    title: "1,000 Pages",
    hint: "1,000 family pages in one week",
  },
  {
    id: "hours_24_month",
    icon: "hourglass",
    title: "A Whole Day",
    hint: "24 family hours in one month",
  },
  {
    id: "first_club",
    icon: "trophy",
    title: "Club Finishers",
    hint: "Finish your first book club book",
  },
  {
    id: "first_readalong",
    icon: "moon",
    title: "Read-Along",
    hint: "Plan your first read-along night",
  },
  {
    id: "first_rec",
    icon: "envelope",
    title: "Matchmaker",
    hint: "Recommend a book to family",
  },
  {
    id: "first_loan",
    icon: "swap",
    title: "Sharing Shelves",
    hint: "Lend a book to family",
  },
  {
    id: "challenge_done",
    icon: "target",
    title: "Goal Getters",
    hint: "Complete a family challenge",
  },
  {
    id: "shelf_100",
    icon: "columns",
    title: "100 Books",
    hint: "100 books across the family",
  },
  {
    id: "shelf_500",
    icon: "crown",
    title: "Grand Library",
    hint: "500 books across the family",
  },
];

/** Badges whose condition holds right now (the page awards any not yet earned) */
export function badgesDue(ov: Overview, totalBooks: number): BadgeId[] {
  const due: BadgeId[] = [];
  const many = ov.members.length > 1;
  const pulses = ov.members.map((m) => streakOf(m, ov.today));
  if (many && pulses.every((p) => p.readToday)) due.push("everyone_today");
  if (many) {
    const week = Array.from({ length: 7 }, (_, i) =>
      addDays(ov.today, -i - (pulses.every((p) => p.readToday) ? 0 : 1)),
    );
    if (
      ov.members.every((m) => week.every((d) => m.days.some((x) => x.d === d)))
    )
      due.push("week_together");
  }
  if (ov.members.reduce((s, m) => s + m.pages_week, 0) >= 1000)
    due.push("pages_1000_week");
  if (ov.members.reduce((s, m) => s + m.minutes_month, 0) >= 24 * 60)
    due.push("hours_24_month");
  if (ov.clubs.some((c) => c.status === "finished")) due.push("first_club");
  if (ov.readalongs.length) due.push("first_readalong");
  if (ov.loans.some((l) => l.status === "lent" || l.status === "returned"))
    due.push("first_loan");
  if (ov.challenges.some((c) => challengeTotal(c) >= c.target))
    due.push("challenge_done");
  if (totalBooks >= 100) due.push("shelf_100");
  if (totalBooks >= 500) due.push("shelf_500");
  return due.filter((b) => !ov.badges[b]);
}

export const challengeTotal = (c: Challenge) =>
  Object.values(c.shares).reduce((s, v) => s + Number(v || 0), 0);

// ============================================================
// Taste match
// ============================================================

export interface TasteMatch {
  user_id: string;
  percent: number;
  sharedMood: string | null;
  picks: LovedBook[];
}

function share(counts: Record<string, number>) {
  const total = Object.values(counts).reduce((s, v) => s + v, 0);
  const out: Record<string, number> = {};
  if (!total) return out;
  for (const [k, v] of Object.entries(counts)) out[k] = v / total;
  return out;
}

/** How alike your moods are (overlap of the two mood mixes), and their best books you don't have */
export function tasteMatches(
  ov: Overview,
  myId: string,
  familyBooks: FamilyBook[],
): TasteMatch[] {
  const me = ov.members.find((m) => m.user_id === myId);
  if (!me) return [];
  const mine = share(me.moods);
  const myIndex = buildIndex(
    familyBooks
      .filter((b) => b.user_id === myId)
      .map((b) => ({
        isbn13: b.isbn_13,
        isbn10: b.isbn_10,
        title: b.title,
        author: b.author,
      })),
  );
  const myTop =
    Object.entries(me.moods).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  return ov.members
    .filter((m) => m.user_id !== myId && Object.keys(m.moods).length > 0)
    .map((m) => {
      const theirs = share(m.moods);
      const keys = new Set([...Object.keys(mine), ...Object.keys(theirs)]);
      let overlap = 0;
      for (const k of keys) overlap += Math.min(mine[k] ?? 0, theirs[k] ?? 0);
      // Moods you both lean towards most
      const shared =
        [...keys]
          .filter((k) => (mine[k] ?? 0) > 0 && (theirs[k] ?? 0) > 0)
          .sort(
            (a, b) =>
              (mine[b] ?? 0) +
              (theirs[b] ?? 0) -
              (mine[a] ?? 0) -
              (theirs[a] ?? 0),
          )[0] ?? null;
      const want = shared ?? myTop;
      const picks = m.loved
        .filter(
          (b) =>
            !matchBook(myIndex, {
              isbn13: b.isbn_13 ?? null,
              isbn10: b.isbn_10 ?? null,
              title: b.title,
              author: b.author,
            }),
        )
        .sort(
          (a, b) =>
            Number(!!want && b.moods.includes(want)) -
              Number(!!want && a.moods.includes(want)) || b.rating - a.rating,
        )
        .slice(0, 4);
      return {
        user_id: m.user_id,
        percent: Math.round(overlap * 100),
        sharedMood: want,
        picks,
      };
    })
    .sort((a, b) => b.percent - a.percent);
}

export function moodWord(mood: string | null) {
  const m = mood ? moodMeta(mood) : null;
  return m ? m.label.toLowerCase() : "";
}

// ============================================================
// Family stats and overlaps
// ============================================================

const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export function familyStats(books: FamilyBook[], ov: Overview | null) {
  const authors = new Map<string, number>();
  for (const b of books)
    if (b.status === "finished" && b.author?.trim())
      authors.set(b.author.trim(), (authors.get(b.author.trim()) ?? 0) + 1);
  const topAuthor =
    [...authors.entries()].sort((a, b) => b[1] - a[1])[0] ?? null;

  const moods: Record<string, number> = {};
  for (const m of ov?.members ?? [])
    for (const [k, v] of Object.entries(m.moods))
      moods[k] = (moods[k] ?? 0) + v;
  const topMood = Object.entries(moods).sort((a, b) => b[1] - a[1])[0] ?? null;

  const busiest = Object.entries(ov?.weekdays ?? {}).sort(
    (a, b) => Number(b[1]) - Number(a[1]),
  )[0];

  return {
    books: books.length,
    pagesYear: (ov?.members ?? []).reduce((s, m) => s + m.pages_year, 0),
    hoursYear: Math.round(
      (ov?.members ?? []).reduce((s, m) => s + m.minutes_year, 0) / 60,
    ),
    finishedYear: (ov?.members ?? []).reduce((s, m) => s + m.finished_year, 0),
    topAuthor: topAuthor ? { name: topAuthor[0], count: topAuthor[1] } : null,
    topMood: topMood ? { mood: topMood[0], count: topMood[1] } : null,
    busiestDay:
      busiest && Number(busiest[1]) > 0
        ? WEEKDAYS[Number(busiest[0]) - 1]
        : null,
  };
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "");
const bookKey = (b: FamilyBook) =>
  b.isbn_13 ? `i:${b.isbn_13}` : `t:${norm(b.title)}`;

export interface OverlapGroup {
  key: string;
  books: FamilyBook[]; // one per owner
  owners: string[];
}

/** Copies more than one person owns, and books everyone has finished */
export function overlaps(books: FamilyBook[], memberIds: string[]) {
  // Group by ISBN when there is one, joining titles that match too
  const groups = new Map<string, FamilyBook[]>();
  const titleToKey = new Map<string, string>();
  for (const b of books) {
    const t = `t:${norm(b.title)}`;
    const key = titleToKey.get(t) ?? bookKey(b);
    titleToKey.set(t, key);
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }
  const list: OverlapGroup[] = [...groups.entries()].map(([key, bs]) => {
    const byOwner = new Map<string, FamilyBook>();
    for (const b of bs) if (!byOwner.has(b.user_id)) byOwner.set(b.user_id, b);
    return { key, books: [...byOwner.values()], owners: [...byOwner.keys()] };
  });
  const duplicates = list
    .filter((g) => g.owners.length > 1)
    .sort((a, b) => b.owners.length - a.owners.length);
  const everyoneRead =
    memberIds.length > 1
      ? list.filter((g) =>
          memberIds.every((id) =>
            g.books.some((b) => b.user_id === id && b.status === "finished"),
          ),
        )
      : [];
  return { duplicates, everyoneRead };
}

// ============================================================
// Little date helpers
// ============================================================

export function relativeDay(day: string, today = localDateString()) {
  if (day === today) return "Today";
  if (day === addDays(today, -1)) return "Yesterday";
  const d = new Date(`${day}T00:00:00`);
  const diff = Math.round(
    (new Date(`${today}T00:00:00`).getTime() - d.getTime()) / 86_400_000,
  );
  if (diff > 0 && diff < 7)
    return d.toLocaleDateString("en-GB", { weekday: "long" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

export function dueLabel(due: string | null, today = localDateString()) {
  if (!due) return "";
  const days = Math.round(
    (new Date(`${due}T00:00:00`).getTime() -
      new Date(`${today}T00:00:00`).getTime()) /
      86_400_000,
  );
  if (days < 0) return `${-days} ${days === -1 ? "day" : "days"} overdue`;
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days < 14) return `Due in ${days} days`;
  return `Due ${new Date(`${due}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
}

export const stars = (rating: number | null) => {
  if (!rating) return "";
  const full = Math.floor(rating);
  const part = rating - full;
  return "★".repeat(full) + (part >= 0.75 ? "★" : part >= 0.25 ? "½" : "");
};

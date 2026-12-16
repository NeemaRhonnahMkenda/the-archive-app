// src/lib/discover.ts
// The fun bits of the Library page:
//   - Archie's greeting (your streak today and a few facts about your shelves)
//   - "What should I read next?" (picks from your Want to read shelf)
//   - "Waiting the longest" (books you've owned longest without starting)

import type { ArchieMood } from "@/lib/archie";
import { addDays, localDateString } from "@/lib/diary";
import {
    emitBookChange,
    signCovers,
    type Book,
    type LibraryStats,
} from "@/lib/library";
import { supabase } from "@/lib/supabase";

// ============================================================
// Reading streak (from your diary sessions)
// ============================================================

export interface ReadingPulse {
  readToday: boolean;
  streak: number; // days in a row, counting today or (if not yet) yesterday
  lastRead: string | null;
  minutesToday: number;
}

export async function loadReadingPulse(userId: string): Promise<ReadingPulse> {
  const today = localDateString();
  const { data, error } = await supabase
    .from("reading_sessions")
    .select("session_date, minutes_read")
    .eq("user_id", userId)
    .gte("session_date", addDays(today, -400))
    .order("session_date", { ascending: false })
    .limit(1500);
  if (error) {
    console.warn("Reading days failed:", error.message);
    return { readToday: false, streak: 0, lastRead: null, minutesToday: 0 };
  }
  const rows = (data ?? []) as {
    session_date: string;
    minutes_read: number | null;
  }[];
  const days = new Set(rows.map((r) => r.session_date));
  const minutesToday = rows
    .filter((r) => r.session_date === today)
    .reduce((sum, r) => sum + (r.minutes_read ?? 0), 0);

  const readToday = days.has(today);
  let day = readToday ? today : addDays(today, -1);
  let streak = 0;
  while (days.has(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return {
    readToday,
    streak,
    lastRead: rows[0]?.session_date ?? null,
    minutesToday,
  };
}

// ============================================================
// Archie's greeting
// ============================================================

export interface Greeting {
  mood: ArchieMood;
  headline: string;
  /** Lines Archie cycles through when you tap him; the first one is the shelf summary */
  lines: string[];
}

const TIPS = [
  "Tip: keep your next book on your pillow. Bedtime pages count!",
  "Tip: ten pages a day is about 12 books a year.",
  "Tip: an audiobook on the commute still counts as reading.",
  "Tip: stuck in a book? It's fine to put it down and try another.",
  "Tip: tag a book's mood and I can find you something to match.",
];

const plural = (n: number, one: string, many = `${one}s`) =>
  `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** A page is about 0.05 mm thick (two pages to a sheet) */
function stackHeight(pages: number) {
  const mm = pages * 0.05;
  if (mm < 10) return "a few millimetres";
  if (mm < 1000) return `about ${Math.round(mm / 10)} cm`;
  return `about ${(mm / 1000).toFixed(1)} m`;
}

export function buildGreeting(
  stats: LibraryStats | null,
  pulse: ReadingPulse | null,
  firstName: string | null,
  now = new Date(),
): Greeting {
  const hour = now.getHours();
  const hello =
    hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const name = firstName ? `, ${firstName}` : "";

  // Facts about your shelves
  const lines: string[] = [];
  if (stats && stats.total > 0) {
    const waiting = stats.counts.want_to_read;
    lines.push(
      `${plural(stats.total, "book")} on your shelves.${waiting ? ` ${waiting.toLocaleString()} still waiting for you.` : ""}`,
    );
    if (stats.counts.reading)
      lines.push(
        `You're reading ${plural(stats.counts.reading, "book")} right now.`,
      );
    if (stats.finishedThisYear)
      lines.push(
        `${plural(stats.finishedThisYear, "book")} finished in ${now.getFullYear()}. Look at you go!`,
      );
    if (stats.pages > 0)
      lines.push(
        `That's ${stats.pages.toLocaleString()} pages read. Stacked up, that's ${stackHeight(stats.pages)} of paper!`,
      );
    if (stats.topAuthor)
      lines.push(
        `Your most collected author is ${stats.topAuthor.name}, with ${stats.topAuthor.count} books.`,
      );
  } else {
    lines.push("Hi, I'm Archie! Scan a book and I'll look after it for you.");
  }
  lines.push(...TIPS);

  // How today is going
  if (!stats || stats.total === 0)
    return { mood: "happy", headline: `${hello}${name}!`, lines };

  const streak = pulse?.streak ?? 0;
  const milestone = streak > 0 && streak % 7 === 0;

  if (pulse?.readToday) {
    return {
      mood: milestone ? "celebrate" : "happy",
      headline: milestone
        ? `${streak}-day streak! Amazing${name}!`
        : pulse.minutesToday
          ? `${pulse.minutesToday} min read today. Nice${name}!`
          : `You've read today. Nice${name}!`,
      lines,
    };
  }
  if (streak > 0) {
    const hoursLeft = 24 - hour;
    return hour >= 17
      ? {
          mood: "worried",
          headline: `Only ${hoursLeft}h left to keep your ${streak}-day streak!`,
          lines,
        }
      : {
          mood: hour < 11 ? "sleepy" : "happy",
          headline: `${hello}${name}! Read today to keep your ${streak}-day streak.`,
          lines,
        };
  }
  // No streak going: sad if one ended in the last week, sleepy otherwise
  const recentlyEnded =
    !!pulse?.lastRead && pulse.lastRead >= addDays(localDateString(now), -7);
  return recentlyEnded && hour >= 12
    ? {
        mood: "sad",
        headline: "Your streak ended. A few pages starts a new one!",
        lines,
      }
    : {
        mood: "sleepy",
        headline:
          hour < 12
            ? `${hello}${name}! A few pages starts a streak.`
            : `${hello}${name}! Fancy a chapter?`,
        lines,
      };
}

// ============================================================
// Your Want to read shelf (for the picker and "Waiting the longest")
// ============================================================

export interface ShelfPick extends Book {
  format: string | null;
  moods: string[];
}

/** Want to read books, oldest first. Works before book-moods.sql or book-format.sql are run. */
export async function loadWantToRead(userId: string): Promise<ShelfPick[]> {
  const base =
    "id, title, author, cover_url, custom_cover_path, status, created_at, pages";
  let optional = ["format", "moods"];
  let result = await supabase
    .from("books")
    .select([base, ...optional].join(", "))
    .eq("user_id", userId)
    .eq("status", "want_to_read")
    .order("created_at", { ascending: true })
    .limit(1000);
  for (let tries = 0; result.error && tries < 2; tries++) {
    const message = result.error.message;
    const missing = optional.filter((c) => message.includes(c));
    if (!missing.length) break;
    optional = optional.filter((c) => !missing.includes(c));
    result = await supabase
      .from("books")
      .select([base, ...optional].join(", "))
      .eq("user_id", userId)
      .eq("status", "want_to_read")
      .order("created_at", { ascending: true })
      .limit(1000);
  }
  if (result.error) throw result.error;
  const books = (
    (result.data ?? []) as unknown as (Book & {
      format?: string | null;
      moods?: string[] | null;
    })[]
  ).map((b) => ({ ...b, format: b.format ?? null, moods: b.moods ?? [] }));
  await signCovers(books);
  return books;
}

// ============================================================
// "What should I read next?"
// ============================================================

export type LengthFilter = "any" | "short" | "medium" | "long";
export type FormatFilter = "any" | "print" | "ebook" | "audiobook";

export const LENGTHS: { value: LengthFilter; label: string; hint: string }[] = [
  { value: "any", label: "Any length", hint: "" },
  { value: "short", label: "Short", hint: "Under 250 pages" },
  { value: "medium", label: "Medium", hint: "250–450 pages" },
  { value: "long", label: "Long", hint: "Over 450 pages" },
];

export const FORMAT_FILTERS: { value: FormatFilter; label: string }[] = [
  { value: "any", label: "Any format" },
  { value: "print", label: "Print" },
  { value: "ebook", label: "E-book" },
  { value: "audiobook", label: "Audio" },
];

export interface PickFilters {
  mood: string | null;
  length: LengthFilter;
  format: FormatFilter;
}

function fitsLength(pages: number | null, length: LengthFilter) {
  if (length === "any") return true;
  if (!pages) return false; // unknown length doesn't match a length filter
  if (length === "short") return pages < 250;
  if (length === "medium") return pages >= 250 && pages <= 450;
  return pages > 450;
}

export function filterPicks(books: ShelfPick[], f: PickFilters) {
  return books.filter(
    (b) =>
      (!f.mood || b.moods.includes(f.mood)) &&
      fitsLength(b.pages, f.length) &&
      // Books without a format count as print (most people only set it for e-books and audio)
      (f.format === "any" || (b.format ?? "print") === f.format),
  );
}

/** A random pick, nudged towards books that have waited longer. Avoids repeating the last one. */
export function pickOne(books: ShelfPick[], avoidId?: string | null) {
  const pool = books.length > 1 ? books.filter((b) => b.id !== avoidId) : books;
  if (!pool.length) return null;
  const now = Date.now();
  const weights = pool.map((b) => {
    const months = (now - new Date(b.created_at).getTime()) / (30 * 86_400_000);
    return 1 + Math.min(months, 24) / 12; // up to 3x for books waiting 2 years
  });
  let roll = Math.random() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll <= 0) return pool[i];
  }
  return pool[pool.length - 1];
}

/** "Waiting 1 year 3 months" / "Waiting 5 months" / "Added 3 weeks ago" */
export function waitingLabel(createdAt: string, now = new Date()) {
  const days = Math.floor(
    (now.getTime() - new Date(createdAt).getTime()) / 86_400_000,
  );
  if (days < 14) return days <= 1 ? "Added today" : `Added ${days} days ago`;
  if (days < 60) return `Added ${Math.round(days / 7)} weeks ago`;
  const months = Math.floor(days / 30.4);
  const years = Math.floor(months / 12);
  const rest = months % 12;
  if (!years) return `Waiting ${months} months`;
  return `Waiting ${plural(years, "year")}${rest ? ` ${plural(rest, "month")}` : ""}`;
}

// ============================================================
// "Waiting the longest" (shelf of shame, said kindly)
// ============================================================

const FORGOTTEN_AFTER_DAYS = 90;
const SNOOZE_DAYS = 60;
const SNOOZE_KEY = "archive.forgotten.snoozed";

const store = () => (globalThis as { localStorage?: Storage }).localStorage;

function readSnoozed(): Record<string, number> {
  try {
    return JSON.parse(store()?.getItem(SNOOZE_KEY) ?? "{}");
  } catch {
    return {};
  }
}

/** "Not now": hides the book from this list for two months */
export function snoozeForgotten(bookId: string) {
  try {
    const now = Date.now();
    const kept = Object.fromEntries(
      Object.entries(readSnoozed()).filter(([, until]) => until > now),
    );
    kept[bookId] = now + SNOOZE_DAYS * 86_400_000;
    store()?.setItem(SNOOZE_KEY, JSON.stringify(kept));
  } catch {
    // storage unavailable: it just shows again next time
  }
}

export function forgottenBooks(books: ShelfPick[], limit = 6) {
  const cutoff = Date.now() - FORGOTTEN_AFTER_DAYS * 86_400_000;
  const snoozed = readSnoozed();
  const now = Date.now();
  return books
    .filter(
      (b) =>
        new Date(b.created_at).getTime() < cutoff &&
        !((snoozed[b.id] ?? 0) > now),
    )
    .slice(0, limit); // already oldest first
}

// ============================================================
// Start reading a book (from the picker or "Give it 10 pages?")
// ============================================================

export async function startReading(bookId: string, userId: string) {
  const today = localDateString();
  let { error } = await supabase
    .from("books")
    .update({ status: "reading", started_on: today })
    .eq("id", bookId)
    .eq("user_id", userId);
  // Reading dates need reading-dates.sql; without it, just change the status
  if (error && /started_on/.test(error.message)) {
    ({ error } = await supabase
      .from("books")
      .update({ status: "reading" })
      .eq("id", bookId)
      .eq("user_id", userId));
  }
  if (error) {
    console.warn("Start reading failed:", error.message);
    throw new Error("That book couldn't be moved to Reading. Try again.");
  }
  emitBookChange({ id: bookId, status: "reading" });
}

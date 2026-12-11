// src/lib/book.ts
// Everything the book page needs: types, the same helpers as the website, and the Supabase calls.

import { COVER_BUCKET } from "@/lib/library";
import { supabase } from "@/lib/supabase";

// ============================================================
// Types
// ============================================================

export type BookStatus =
  | "want_to_read"
  | "reading"
  | "finished"
  | "did_not_finish";

export interface BookRow {
  id: string;
  user_id: string;
  title: string;
  author: string | null;
  cover_url: string | null;
  custom_cover_path: string | null;
  status: string | null;
  pages: number | null;
  started_on?: string | null; // need reading-dates.sql
  finished_on?: string | null;
  bought_from?: string | null; // where it came from
  format?: string | null; // print | ebook | audiobook (needs book-format.sql)
}

export interface Review {
  id: string;
  rating: number | null;
  review_text: string | null;
  finished_year: number | null;
  finished_month: number | null;
  created_at: string;
  updated_at: string;
}

export interface JournalEntry {
  id: string;
  entry_date: string;
  content: string;
  chapter: string | null;
  page_number: number | null;
  created_at: string;
  updated_at: string;
}

// ============================================================
// Labels (same wording as the website)
// ============================================================

export const STATUS_OPTIONS: {
  value: BookStatus;
  label: string;
  icon: string;
}[] = [
  { value: "want_to_read", label: "Want to read", icon: "♡" },
  { value: "reading", label: "Reading", icon: "✎" },
  { value: "finished", label: "Finished", icon: "★" },
  { value: "did_not_finish", label: "Did not finish", icon: "×" },
];

export const STATUS_TOAST: Record<BookStatus, string> = {
  want_to_read: "Moved to Want to read.",
  reading: "Marked as currently reading. Enjoy!",
  finished: "Marked as finished. Nice one.",
  did_not_finish: "Marked as did not finish. Not every book is for everyone.",
};

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export const RATING_LABEL: Record<number, string> = {
  1: "It wasn't for me",
  2: "It was okay",
  3: "I liked it",
  4: "I really liked it",
  5: "A new favourite",
};

export const REVIEW_PROMPTS = [
  "What stayed with me:",
  "Favourite character:",
  "A line I loved:",
  "What didn't work for me:",
  "I'd recommend it to:",
];

// ============================================================
// Helpers
// ============================================================

export const RATING_STEP = 0.25;
export const RATING_MAX = 5;

export const clampRating = (v: number) =>
  Math.min(RATING_MAX, Math.max(0, Math.round(v / RATING_STEP) * RATING_STEP));
export const formatRating = (v: number) => String(Number(v.toFixed(2)));
export const ratingLabel = (v: number) =>
  RATING_LABEL[Math.min(5, Math.max(1, Math.floor(v)))];
export function fractionHint(v: number) {
  return ["", "and a quarter", "and a half", "and three quarters"][
    Math.round((v % 1) * 4)
  ];
}

/** Local date as YYYY-MM-DD (not UTC, so late-evening notes don't land on tomorrow) */
export function todayLocal() {
  const d = new Date();
  return toISODate(d);
}
export function toISODate(d: Date) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
export const fromISODate = (s: string) => new Date(`${s}T00:00:00`);

export function formatDay(date: string, style: "short" | "long" = "short") {
  return fromISODate(date).toLocaleDateString(
    "en-GB",
    style === "long"
      ? { weekday: "long", day: "numeric", month: "long", year: "numeric" }
      : { day: "numeric", month: "short", year: "numeric" },
  );
}

export function formatFinished(
  year: number | null | undefined,
  month: number | null | undefined,
) {
  if (!year) return "";
  return month ? `${MONTHS[month - 1]} ${year}` : String(year);
}

/** Inclusive days between two YYYY-MM-DD dates: 3 Mar → 9 Mar = 7 */
export function daysBetween(start: string, end: string) {
  const a = Date.UTC(
    +start.slice(0, 4),
    +start.slice(5, 7) - 1,
    +start.slice(8, 10),
  );
  const b = Date.UTC(+end.slice(0, 4), +end.slice(5, 7) - 1, +end.slice(8, 10));
  return Math.round((b - a) / 86_400_000) + 1;
}

export function chapterLabel(chapter: string) {
  return /^\d+$/.test(chapter.trim())
    ? `Chapter ${chapter.trim()}`
    : chapter.trim();
}

/** "Chapter 12, page 143" */
export function locationLabel(chapter: string | null, page: number | null) {
  const hasChapter = !!chapter?.trim();
  if (hasChapter && page != null)
    return `${chapterLabel(chapter!)}, page ${page}`;
  if (hasChapter) return chapterLabel(chapter!);
  if (page != null) return `Page ${page}`;
  return "";
}

/** A number, null (empty) or "invalid" */
export function parsePage(value: string): number | null | "invalid" {
  const t = value.trim();
  if (!t) return null;
  if (!/^\d+$/.test(t)) return "invalid";
  const n = Number(t);
  return n < 1 || n > 100000 ? "invalid" : n;
}
export const digitsOnly = (v: string) => v.replace(/[^\d]/g, "");

const chapterCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

export function sortByRecent(entries: JournalEntry[]) {
  return [...entries].sort(
    (a, b) =>
      b.entry_date.localeCompare(a.entry_date) ||
      b.created_at.localeCompare(a.created_at),
  );
}

/** Page order; notes without a page go last, by chapter then date */
export function sortByPage(entries: JournalEntry[]) {
  return [...entries].sort((a, b) => {
    if (
      a.page_number != null &&
      b.page_number != null &&
      a.page_number !== b.page_number
    )
      return a.page_number - b.page_number;
    if (a.page_number != null && b.page_number == null) return -1;
    if (a.page_number == null && b.page_number != null) return 1;
    if (a.chapter && b.chapter) {
      const c = chapterCollator.compare(a.chapter, b.chapter);
      if (c !== 0) return c;
    }
    if (a.chapter && !b.chapter) return -1;
    if (!a.chapter && b.chapter) return 1;
    return a.created_at.localeCompare(b.created_at);
  });
}

// ============================================================
// Queries
// ============================================================

const BOOK_SELECT =
  "id, user_id, title, author, cover_url, custom_cover_path, status, pages";
const REVIEW_SELECT =
  "id, rating, review_text, finished_year, finished_month, created_at, updated_at";
const JOURNAL_SELECT =
  "id, entry_date, content, chapter, page_number, created_at, updated_at";

export async function loadBookPage(bookId: string, userId: string) {
  // Some columns come from optional SQL files (reading-dates.sql, book-format.sql).
  // If one hasn't been run yet, load the book without those columns.
  let optional = ["bought_from", "format", "started_on", "finished_on"];
  let bookResult = await supabase
    .from("books")
    .select([BOOK_SELECT, ...optional].join(", "))
    .eq("id", bookId)
    .eq("user_id", userId)
    .maybeSingle();
  for (let tries = 0; bookResult.error && tries < 3; tries++) {
    const message = bookResult.error.message;
    const missing = optional.filter((c) => message.includes(c));
    if (!missing.length) break;
    optional = optional.filter((c) => !missing.includes(c));
    bookResult = await supabase
      .from("books")
      .select([BOOK_SELECT, ...optional].join(", "))
      .eq("id", bookId)
      .eq("user_id", userId)
      .maybeSingle();
  }
  const datesAvailable = optional.includes("started_on");
  const formatAvailable = optional.includes("format");

  const [reviewResult, journalResult, diaryResult] = await Promise.all([
    supabase
      .from("book_reviews")
      .select(REVIEW_SELECT)
      .eq("book_id", bookId)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase
      .from("book_journal_entries")
      .select(JOURNAL_SELECT)
      .eq("book_id", bookId)
      .eq("user_id", userId)
      .order("entry_date", { ascending: false })
      .order("created_at", { ascending: false }),
    // Furthest page from your diary sessions for this book (optional)
    supabase
      .from("reading_sessions")
      .select("end_page")
      .eq("book_id", bookId)
      .eq("user_id", userId)
      .not("end_page", "is", null)
      .order("end_page", { ascending: false })
      .limit(1),
  ]);

  if (reviewResult.error)
    console.warn("Review load failed:", reviewResult.error.message);
  if (journalResult.error)
    console.warn("Journal load failed:", journalResult.error.message);

  const diaryTop = (
    diaryResult.data as { end_page: number | null }[] | null
  )?.[0]?.end_page;

  return {
    book: (bookResult.data as BookRow | null) ?? null,
    review: (reviewResult.data as Review | null) ?? null,
    entries: (journalResult.data ?? []) as JournalEntry[],
    diaryPage: diaryTop != null ? Number(diaryTop) : null,
    datesAvailable,
    formatAvailable,
  };
}

export async function updateBook(
  bookId: string,
  userId: string,
  patch: Partial<BookRow>,
) {
  const { error } = await supabase
    .from("books")
    .update(patch)
    .eq("id", bookId)
    .eq("user_id", userId);
  return error;
}

export async function insertNote(
  userId: string,
  bookId: string,
  note: {
    entry_date: string;
    content: string;
    chapter: string | null;
    page_number: number | null;
  },
) {
  return supabase
    .from("book_journal_entries")
    .insert({ user_id: userId, book_id: bookId, ...note })
    .select(JOURNAL_SELECT)
    .single();
}

export async function updateNote(
  userId: string,
  id: string,
  patch: {
    entry_date: string;
    content: string;
    chapter: string | null;
    page_number: number | null;
  },
) {
  return supabase
    .from("book_journal_entries")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("user_id", userId)
    .select(JOURNAL_SELECT)
    .single();
}

export async function deleteNote(userId: string, id: string) {
  const { error } = await supabase
    .from("book_journal_entries")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);
  return error;
}

export async function saveReview(
  userId: string,
  bookId: string,
  r: {
    rating: number;
    review_text: string | null;
    finished_year: number | null;
    finished_month: number | null;
  },
) {
  return supabase
    .from("book_reviews")
    .upsert(
      {
        user_id: userId,
        book_id: bookId,
        ...r,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,book_id" },
    )
    .select(REVIEW_SELECT)
    .single();
}

export function reviewErrorMessage(code?: string, message?: string) {
  if (code === "23514")
    return message?.includes("rating")
      ? "Quarter-star ratings need a database update. Run book-reviews-quarter-stars.sql."
      : "That finishing date isn't allowed. Check the year and month.";
  if (code === "22P02")
    return "Quarter-star ratings need a database update. Run book-reviews-quarter-stars.sql.";
  return "Your review couldn't be saved. Try again.";
}

// ============================================================
// Cover photo (private bucket, same rules as the website)
// ============================================================

export const MAX_COVER_BYTES = 5 * 1024 * 1024;
const COVER_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export async function uploadCoverPhoto(
  book: BookRow,
  userId: string,
  file: { uri: string; mimeType?: string | null; fileSize?: number | null },
) {
  const type =
    file.mimeType && COVER_TYPES[file.mimeType] ? file.mimeType : "image/jpeg";
  const body = await (await fetch(file.uri)).arrayBuffer();
  if (body.byteLength > MAX_COVER_BYTES)
    throw new Error("That image is over 5 MB. Choose a smaller one.");

  const path = `${userId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.${COVER_TYPES[type]}`;
  const upload = await supabase.storage
    .from(COVER_BUCKET)
    .upload(path, body, {
      contentType: type,
      cacheControl: "31536000",
      upsert: false,
    });
  if (upload.error) throw new Error("The cover didn't upload. Try again.");

  const error = await updateBook(book.id, userId, { custom_cover_path: path });
  if (error) {
    await supabase.storage.from(COVER_BUCKET).remove([path]);
    throw new Error("The cover couldn't be saved to this book. Try again.");
  }
  if (book.custom_cover_path)
    await supabase.storage.from(COVER_BUCKET).remove([book.custom_cover_path]);
  return path;
}

export async function removeCoverPhoto(book: BookRow, userId: string) {
  if (!book.custom_cover_path) return;
  const error = await updateBook(book.id, userId, { custom_cover_path: null });
  if (error) throw new Error("The cover photo couldn't be removed. Try again.");
  await supabase.storage.from(COVER_BUCKET).remove([book.custom_cover_path]);
}

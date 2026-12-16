// src/lib/library.ts
// Library data for the app: the same tables, statuses and cover rules as the website.

import { colors } from "@/constants/archive";
import { supabase } from "@/lib/supabase";

// ============================================================
// Types
// ============================================================

export type BookStatus =
  | "want_to_read"
  | "reading"
  | "finished"
  | "did_not_finish";
export type StatusFilter = "all" | BookStatus;
export type SortKey = "newest" | "oldest" | "title" | "author";

export interface Book {
  id: string;
  title: string;
  author: string | null;
  cover_url: string | null;
  custom_cover_path: string | null;
  status: string | null;
  created_at: string;
  pages: number | null;
  moods?: string[] | null; // mood tags (needs book-moods.sql)
}

// One light row per book, for the stats and filter counts
export interface Facet {
  id: string;
  status: string | null;
  author: string | null;
  pages: number | null;
  created_at: string;
  finished_year: number | null;
  moods: string[];
}

// ============================================================
// Config
// ============================================================

export const PAGE_SIZE = 30;
export const COVER_BUCKET =
  process.env.EXPO_PUBLIC_SUPABASE_COVER_BUCKET || "book-covers";
const BOOK_COLUMNS =
  "id, title, author, cover_url, custom_cover_path, status, created_at, pages";

export const STATUS_ORDER: BookStatus[] = [
  "reading",
  "want_to_read",
  "finished",
  "did_not_finish",
];

export const STATUS_META: Record<
  BookStatus,
  { label: string; short: string; dot: string; bg: string; ink: string }
> = {
  reading: {
    label: "Currently reading",
    short: "Reading",
    dot: colors.sage,
    bg: "#eef3ee",
    ink: "#4a5c4b",
  },
  want_to_read: {
    label: "Want to read",
    short: "Want to read",
    dot: colors.lilac,
    bg: "#f1edf6",
    ink: "#5f4f7a",
  },
  finished: {
    label: "Finished",
    short: "Finished",
    dot: colors.navy,
    bg: "rgba(15,23,42,0.07)",
    ink: colors.navy,
  },
  did_not_finish: {
    label: "Did not finish",
    short: "Didn't finish",
    dot: "#b07a6a",
    bg: "#f6ebe7",
    ink: "#7a3f33",
  },
};

export const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: "newest", label: "Recently added" },
  { value: "oldest", label: "Oldest first" },
  { value: "title", label: "Title A–Z" },
  { value: "author", label: "Author A–Z" },
];

export function normaliseStatus(status: string | null): BookStatus {
  return status === "reading" ||
    status === "finished" ||
    status === "did_not_finish"
    ? status
    : "want_to_read";
}

// ============================================================
// Queries
// ============================================================

// Make typed search safe inside a PostgREST or() filter (same as the website)
function toSearchPattern(term: string) {
  const cleaned = term
    .replace(/[\\%_]/g, (m) => `\\${m}`)
    .replace(/[,()*:"]/g, " ")
    .trim();
  return cleaned ? `%${cleaned}%` : null;
}

export async function fetchBooksPage(opts: {
  userId: string;
  search: string;
  status: StatusFilter;
  sort: SortKey;
  from: number;
  mood?: string | null; // only books tagged with this mood (needs book-moods.sql)
}) {
  let query = supabase
    .from("books")
    .select(BOOK_COLUMNS)
    .eq("user_id", opts.userId);

  if (opts.status !== "all") query = query.eq("status", opts.status);
  if (opts.mood) query = query.contains("moods", [opts.mood]);

  const pattern = toSearchPattern(opts.search);
  if (pattern)
    query = query.or(`title.ilike.${pattern},author.ilike.${pattern}`);

  switch (opts.sort) {
    case "oldest":
      query = query.order("created_at", { ascending: true });
      break;
    case "title":
      query = query.order("title", { ascending: true });
      break;
    case "author":
      query = query
        .order("author", { ascending: true, nullsFirst: false })
        .order("title", { ascending: true });
      break;
    default:
      query = query.order("created_at", { ascending: false });
  }

  const { data, error } = await query
    .order("id")
    .range(opts.from, opts.from + PAGE_SIZE - 1);
  if (error) throw error;
  return (data ?? []) as Book[];
}

export async function fetchFacets(userId: string): Promise<Facet[]> {
  const facetQuery = (withMoods: boolean) =>
    supabase
      .from("books")
      .select(
        withMoods
          ? "id, status, author, pages, created_at, moods"
          : "id, status, author, pages, created_at",
      )
      .eq("user_id", userId);
  let [books, reviews] = await Promise.all([
    facetQuery(true),
    // Finishing dates live on reviews; they show how long you've really been reading
    supabase
      .from("book_reviews")
      .select("book_id, finished_year")
      .eq("user_id", userId),
  ]);
  // Mood tags need book-moods.sql; until it's run, load without them
  if (books.error && /moods/.test(books.error.message))
    books = await facetQuery(false);
  if (books.error) throw books.error;

  const finished = new Map<string, number | null>();
  for (const r of (reviews.data ?? []) as {
    book_id: string;
    finished_year: number | null;
  }[])
    finished.set(r.book_id, r.finished_year);

  return (
    (books.data ?? []) as unknown as (Omit<Facet, "finished_year" | "moods"> & {
      moods?: string[] | null;
    })[]
  ).map((b) => ({
    ...b,
    moods: b.moods ?? [],
    finished_year: finished.get(b.id) ?? null,
  }));
}

// ============================================================
// Covers: your own photo (private, needs a signed link) or the catalogue cover
// ============================================================

const signed = new Map<string, { url: string; expiresAt: number }>();
const SIGNED_TTL = 60 * 60; // seconds

export async function signCovers(books: Pick<Book, "custom_cover_path">[]) {
  const now = Date.now();
  const missing = [
    ...new Set(
      books.map((b) => b.custom_cover_path).filter((p): p is string => !!p),
    ),
  ].filter((p) => (signed.get(p)?.expiresAt ?? 0) - now < 5 * 60 * 1000);
  if (!missing.length) return;
  const { data, error } = await supabase.storage
    .from(COVER_BUCKET)
    .createSignedUrls(missing, SIGNED_TTL);
  if (error) {
    console.warn("Cover links failed:", error.message);
    return;
  }
  for (const row of data ?? []) {
    if (row.path && row.signedUrl)
      signed.set(row.path, {
        url: row.signedUrl,
        expiresAt: now + SIGNED_TTL * 1000,
      });
  }
}

/** Covers to try in order: your photo first, then the catalogue cover (forced to https for Android) */
export function coverSources(
  book: Pick<Book, "custom_cover_path" | "cover_url">,
) {
  const list: string[] = [];
  const own = book.custom_cover_path
    ? signed.get(book.custom_cover_path)?.url
    : null;
  if (own) list.push(own);
  if (book.cover_url)
    list.push(book.cover_url.replace(/^http:\/\//i, "https://"));
  return list;
}

// ============================================================
// Stats (from the light facet rows)
// ============================================================

export interface LibraryStats {
  total: number;
  counts: Record<BookStatus, number>;
  finishedThisYear: number;
  pages: number;
  readingSince: { year: number; basis: "finished" | "added" } | null;
  topAuthor: { name: string; count: number } | null;
  /** Books per mood tag */
  moodCounts: Record<string, number>;
}

export function computeStats(facets: Facet[]): LibraryStats {
  const counts: Record<BookStatus, number> = {
    reading: 0,
    want_to_read: 0,
    finished: 0,
    did_not_finish: 0,
  };
  const thisYear = new Date().getFullYear();
  let finishedThisYear = 0;
  let pages = 0;
  const authors = new Map<string, number>();
  const finishedYears: number[] = [];
  const moodCounts: Record<string, number> = {};

  for (const f of facets) {
    for (const m of f.moods) moodCounts[m] = (moodCounts[m] ?? 0) + 1;
    const s = normaliseStatus(f.status);
    counts[s] += 1;
    if (s === "finished") {
      pages += f.pages ?? 0;
      if (f.finished_year) finishedYears.push(f.finished_year);
      if (f.finished_year === thisYear) finishedThisYear += 1;
    }
    if (f.author?.trim())
      authors.set(f.author.trim(), (authors.get(f.author.trim()) ?? 0) + 1);
  }

  // Reading since: your oldest finished book; failing that, your first book added
  const oldestAdded = facets.length
    ? Math.min(...facets.map((f) => new Date(f.created_at).getFullYear()))
    : null;
  const readingSince = finishedYears.length
    ? { year: Math.min(...finishedYears), basis: "finished" as const }
    : oldestAdded
      ? { year: oldestAdded, basis: "added" as const }
      : null;

  const top = [...authors.entries()].sort((a, b) => b[1] - a[1])[0];

  return {
    total: facets.length,
    counts,
    finishedThisYear,
    pages,
    readingSince,
    topAuthor: top && top[1] > 1 ? { name: top[0], count: top[1] } : null,
    moodCounts,
  };
}

// ============================================================
// Book changes (the book page tells the library, so it's up to date when you go back)
// ============================================================

export type BookPatch = { id: string } & Partial<
  Pick<Book, "status" | "custom_cover_path" | "moods">
>;
const bookListeners = new Set<(patch: BookPatch) => void>();

export function onBookChange(listener: (patch: BookPatch) => void) {
  bookListeners.add(listener);
  return () => {
    bookListeners.delete(listener);
  };
}

export function emitBookChange(patch: BookPatch) {
  bookListeners.forEach((listener) => listener(patch));
}

// ============================================================
// Library changes (a book was added), so open pages can refresh
// ============================================================

const libraryListeners = new Set<() => void>();

export function onLibraryChange(listener: () => void) {
  libraryListeners.add(listener);
  return () => {
    libraryListeners.delete(listener);
  };
}

export function emitLibraryChange() {
  libraryListeners.forEach((listener) => listener());
}

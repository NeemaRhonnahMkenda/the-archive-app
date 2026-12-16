// src/lib/moods.ts
// Mood tags you add to books, genres looked up from Google Books, and
// "Similar on your shelf". Needs supabase/book-moods.sql.

import { emitBookChange, signCovers, type Book } from "@/lib/library";
import { fetchBlurb } from "@/lib/storyCardData";
import { supabase } from "@/lib/supabase";

// ============================================================
// Moods
// ============================================================

export type MoodTag =
  | "cosy"
  | "dark"
  | "funny"
  | "page-turner"
  | "romantic"
  | "thoughtful"
  | "adventurous"
  | "emotional";

export const MOODS: { value: MoodTag; label: string; emoji: string }[] = [
  { value: "cosy", label: "Cosy", emoji: "☕" },
  { value: "dark", label: "Dark", emoji: "🌙" },
  { value: "funny", label: "Funny", emoji: "😄" },
  { value: "page-turner", label: "Page-turner", emoji: "⚡" },
  { value: "romantic", label: "Romantic", emoji: "💗" },
  { value: "thoughtful", label: "Thoughtful", emoji: "💭" },
  { value: "adventurous", label: "Adventurous", emoji: "🧭" },
  { value: "emotional", label: "Emotional", emoji: "🥲" },
];

export const MAX_MOODS = 6;
export const moodMeta = (m: string) => MOODS.find((x) => x.value === m) ?? null;
export const isMood = (m: string): m is MoodTag => !!moodMeta(m);

/** True when book-moods.sql hasn't been run yet */
export const isMissingMoods = (message?: string) =>
  !!message &&
  /(moods|genres)/.test(message) &&
  /column|schema cache/i.test(message);

export async function saveMoods(
  bookId: string,
  userId: string,
  moods: MoodTag[],
) {
  const clean = [...new Set(moods.filter(isMood))].slice(0, MAX_MOODS);
  const { error } = await supabase
    .from("books")
    .update({ moods: clean })
    .eq("id", bookId)
    .eq("user_id", userId);
  if (error) {
    console.warn("Mood save failed:", error.message);
    throw new Error(
      isMissingMoods(error.message)
        ? "Mood tags need a database update. Run book-moods.sql in Supabase."
        : "That mood couldn't be saved. Try again.",
    );
  }
  emitBookChange({ id: bookId, moods: clean });
  return clean;
}

// ============================================================
// Genres (from Google Books, saved so it's only looked up once)
// ============================================================

const MAX_GENRES = 4;

function cleanGenres(list: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const g = raw.replace(/\s+/g, " ").trim().slice(0, 40);
    if (!g || /^(general|fiction|nonfiction|non-fiction)$/i.test(g)) continue;
    const key = g.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(g);
    if (out.length >= MAX_GENRES) break;
  }
  return out;
}

/** Looks the genres up and saves them (an empty list too, so it isn't asked again). Null if Google didn't answer. */
export async function lookUpGenres(
  book: { id: string; title: string; author: string | null },
  userId: string,
) {
  let genres: string[];
  try {
    const blurb = await fetchBlurb(book.title, book.author);
    genres = cleanGenres(blurb?.categories ?? []);
  } catch {
    return null; // offline or rate limited: try again another time
  }
  const { error } = await supabase
    .from("books")
    .update({ genres })
    .eq("id", book.id)
    .eq("user_id", userId);
  if (error) console.warn("Genre save failed:", error.message);
  return genres;
}

// Fill in a few books' genres in the background, at most once per app session,
// so "Similar on your shelf" gets better the more you use the app
let backfilled = false;
export async function backfillGenres(userId: string, limit = 8) {
  if (backfilled) return;
  backfilled = true;
  const { data, error } = await supabase
    .from("books")
    .select("id, title, author")
    .eq("user_id", userId)
    .is("genres", null)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error || !data) return;
  for (const b of data as {
    id: string;
    title: string;
    author: string | null;
  }[]) {
    await lookUpGenres(b, userId);
    await new Promise((r) => setTimeout(r, 400)); // go easy on Google Books
  }
}

// ============================================================
// A book's tags
// ============================================================

export interface BookTags {
  moods: MoodTag[];
  genres: string[] | null; // null = not looked up yet
}

/** null when the columns don't exist yet */
export async function loadBookTags(
  bookId: string,
  userId: string,
): Promise<BookTags | null> {
  const { data, error } = await supabase
    .from("books")
    .select("moods, genres")
    .eq("id", bookId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    if (!isMissingMoods(error.message))
      console.warn("Tags load failed:", error.message);
    return null;
  }
  const row = data as {
    moods: string[] | null;
    genres: string[] | null;
  } | null;
  return {
    moods: (row?.moods ?? []).filter(isMood),
    genres: row?.genres ?? null,
  };
}

// ============================================================
// Similar on your shelf
// ============================================================

export interface SimilarBook extends Book {
  reason: string;
  score: number;
}

const norm = (s: string | null | undefined) =>
  (s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Your other books that share the author, a genre or a mood, best matches first */
export async function findSimilar(
  book: { id: string; author: string | null },
  tags: BookTags,
  userId: string,
  limit = 10,
): Promise<SimilarBook[]> {
  const { data, error } = await supabase
    .from("books")
    .select(
      "id, title, author, cover_url, custom_cover_path, status, created_at, pages, moods, genres",
    )
    .eq("user_id", userId)
    .neq("id", book.id)
    .limit(2000);
  if (error) {
    console.warn("Similar books failed:", error.message);
    return [];
  }

  const author = norm(book.author);
  const genres = new Set((tags.genres ?? []).map((g) => g.toLowerCase()));
  const moods = new Set<string>(tags.moods);

  const scored: SimilarBook[] = [];
  for (const row of data as (Book & {
    moods: string[] | null;
    genres: string[] | null;
  })[]) {
    let score = 0;
    let reason = "";
    if (author && norm(row.author) === author) {
      score += 10;
      reason = "Same author";
    }
    const sharedGenre = (row.genres ?? []).find((g) =>
      genres.has(g.toLowerCase()),
    );
    const genreHits = (row.genres ?? []).filter((g) =>
      genres.has(g.toLowerCase()),
    ).length;
    score += genreHits * 3;
    if (!reason && sharedGenre) reason = `Also ${sharedGenre}`;

    const sharedMoods = (row.moods ?? []).filter((m) => moods.has(m));
    score += sharedMoods.length * 2;
    if (!reason && sharedMoods.length) {
      const meta = moodMeta(sharedMoods[0]);
      if (meta) reason = `Also ${meta.label.toLowerCase()} ${meta.emoji}`;
    }

    if (score > 0) {
      const { moods: _m, genres: _g, ...rest } = row;
      scored.push({ ...rest, reason, score });
    }
  }

  const top = scored
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, limit);
  await signCovers(top);
  return top;
}

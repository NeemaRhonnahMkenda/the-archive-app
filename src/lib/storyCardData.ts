// src/lib/storyCardData.ts
// What's saved for a book's story cards (book_story_cards table) and the publisher's
// blurb from Google Books. Everything runs in the app; no website needed.

import { supabase } from "@/lib/supabase";

export interface SavedCard {
  book_number: number | null;
  card_year: number | null;
  tag_left: string | null;
  tag_right: string | null;
  about_text: string | null;
  review_text: string | null;
  show_rating: boolean;
}

export interface StoryNote {
  id: string;
  content: string;
  chapter: string | null;
  page_number: number | null;
  entry_date: string;
}

export const GENRES = [
  "Romance",
  "Fantasy",
  "Romantasy",
  "Thriller",
  "Mystery",
  "Psychological Fiction",
  "Literary Fiction",
  "Historical Fiction",
  "Comedy",
  "Sci-Fi",
  "Horror",
  "Contemporary",
  "Young Adult",
  "Memoir",
  "Non-fiction",
  "Self-help",
  "Enemies-to-lovers",
  "Slow burn",
  "Found family",
  "Small town",
];

export const REVIEW_STARTERS = [
  "I have THOUGHTS about this one.",
  "What I loved most was",
  "I really enjoyed",
  "Unfortunately,",
  "The characters",
  "I'd recommend it to anyone who",
  "Overall,",
];
export const ABOUT_STARTERS = ["When", "Meet", "Set in", "But when", "Now,"];

const MISSING_TABLE =
  "Story cards need a database update. Run book-story-cards.sql in Supabase.";

// ============================================================
// Saved card
// ============================================================

/** Your saved card for this book, and a suggested "Book N" (one more than your other finished books that year) */
export async function loadStoryCard(
  userId: string,
  bookId: string,
  year: number,
) {
  const [{ data, error }, count] = await Promise.all([
    supabase
      .from("book_story_cards")
      .select(
        "book_number, card_year, tag_left, tag_right, about_text, review_text, show_rating",
      )
      .eq("user_id", userId)
      .eq("book_id", bookId)
      .maybeSingle(),
    supabase
      .from("book_reviews")
      .select("book_id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("finished_year", year)
      .neq("book_id", bookId),
  ]);
  if (error) console.warn("Story card load failed:", error.message);
  return {
    saved: (data as SavedCard | null) ?? null,
    suggestedNumber: count.count != null ? count.count + 1 : null,
    error: error
      ? error.code === "42P01"
        ? MISSING_TABLE
        : "Your saved card couldn't be loaded."
      : "",
  };
}

export async function saveStoryCard(
  userId: string,
  bookId: string,
  card: SavedCard,
) {
  const { error } = await supabase.from("book_story_cards").upsert(
    {
      user_id: userId,
      book_id: bookId,
      book_number: card.book_number,
      card_year: card.card_year,
      tag_left: card.tag_left?.trim().slice(0, 40) || null,
      tag_right: card.tag_right?.trim().slice(0, 40) || null,
      about_text: card.about_text?.trim().slice(0, 2000) || null,
      review_text: card.review_text?.trim().slice(0, 2000) || null,
      show_rating: card.show_rating,
    },
    { onConflict: "user_id,book_id" },
  );
  if (error) {
    console.warn("Story card save failed:", error.message);
    throw new Error(
      error.code === "42P01"
        ? MISSING_TABLE
        : "Your card couldn't be saved. It'll try again when you next edit.",
    );
  }
}

// ============================================================
// Publisher's blurb (Google Books)
// ============================================================

/** Strips the HTML Google sometimes puts in descriptions */
function plainText(html: string) {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export type Blurb = { text: string; categories: string[] };

/** null when Google Books has no description; throws when it didn't answer */
export async function fetchBlurb(
  title: string,
  author: string | null,
): Promise<Blurb | null> {
  const key = process.env.EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY;
  const q = [`intitle:${title}`, author ? `inauthor:${author}` : ""]
    .filter(Boolean)
    .join("+");
  const res = await fetch(
    `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=5&printType=books&langRestrict=en${key ? `&key=${key}` : ""}`,
  );
  if (!res.ok) throw new Error(String(res.status));
  const data = (await res.json()) as {
    items?: { volumeInfo?: { description?: string; categories?: string[] } }[];
  };
  const withText = (data.items ?? [])
    .map((i) => i.volumeInfo)
    .filter(
      (v): v is { description: string; categories?: string[] } =>
        !!v?.description,
    );
  // The longest description is usually the full publisher's blurb
  const best = [...withText].sort(
    (a, b) => b.description.length - a.description.length,
  )[0];
  if (!best) return null;
  const categories = [
    ...new Set(
      withText
        .flatMap((v) => v.categories ?? [])
        .flatMap((c) => c.split("/").map((s) => s.trim())),
    ),
  ]
    .filter((c) => c && !/^fiction$/i.test(c) && c.length <= 30)
    .slice(0, 6);
  return { text: plainText(best.description), categories };
}

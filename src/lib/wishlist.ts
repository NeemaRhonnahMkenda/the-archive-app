// src/lib/wishlist.ts
// The wishlist: books you're hoping to get. Same rules as the website's wishlist page:
// matching across editions ("you own another edition"), add, remove, move to your
// library (the move_wishlist_to_library function), and the share link.

import { cleanIsbn, formatPublishedDate, type BookResult } from "@/lib/addBook";
import type { BookStatus } from "@/lib/library";
import { supabase } from "@/lib/supabase";

// ============================================================
// Types
// ============================================================

export interface WishlistItem {
  id: string;
  user_id: string;
  title: string;
  author: string | null;
  isbn_10: string | null;
  isbn_13: string | null;
  publisher: string | null;
  published_date: string | null;
  pages: number | null;
  binding: string | null;
  cover_url: string | null;
  open_library_id: string | null;
  created_at: string;
}

export type BookKeys = {
  isbn13?: string | null;
  isbn10?: string | null;
  title?: string | null;
  author?: string | null;
};
export type MatchKind = "exact" | "edition" | null;
export interface BookIndex {
  isbns: Set<string>;
  titles: Map<string, Set<string>[]>; // normalised title → author word sets
}

export const MOVE_STATUS_OPTIONS: {
  value: BookStatus;
  label: string;
  hint: string;
}[] = [
  { value: "want_to_read", label: "Want to read", hint: "On the shelf" },
  { value: "reading", label: "Reading", hint: "Started it" },
  { value: "finished", label: "Finished", hint: "Already read" },
];

// ============================================================
// Results helpers
// ============================================================

export function resultKey(r: BookResult) {
  return r.isbn13 || r.isbn10 || r.openLibraryId || `${r.title}|${r.author}`;
}

export function dedupeResults(list: BookResult[]) {
  const seen = new Set<string>();
  return list.filter((r) => {
    const key = resultKey(r);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const itemAsKeys = (item: WishlistItem): BookKeys => ({
  isbn13: item.isbn_13,
  isbn10: item.isbn_10,
  title: item.title,
  author: item.author,
});
export const yearOf = (date: string | null) =>
  date ? (date.match(/\d{4}/)?.[0] ?? null) : null;

// ============================================================
// Matching across editions (same as the website)
// ============================================================

const stripAccents = (value: string) =>
  value.normalize("NFKD").replace(/[̀-ͯ]/g, "");

/** "Things We Left Behind (Knockemout, #3)" → "things we left behind" */
export function normalizeTitle(title: string) {
  const base = stripAccents(title).toLowerCase().replace(/&/g, " and ");
  const withoutExtras = base.replace(/\s*[:([].*$/, ""); // drop subtitle, (series), [edition]
  const clean = (text: string) =>
    text
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/^(the|a|an)\s+/, "")
      .replace(/\s+/g, " ")
      .trim();
  return clean(withoutExtras) || clean(base);
}

const AUTHOR_STOPWORDS = new Set([
  "and",
  "the",
  "jr",
  "sr",
  "phd",
  "dr",
  "mrs",
  "mr",
]);

/** "Score, Lucy" and "Lucy Score" both → { "lucy", "score" } */
export function authorTokens(author: string | null | undefined) {
  if (!author) return new Set<string>();
  return new Set(
    stripAccents(author)
      .toLowerCase()
      .replace(/[^a-z\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !AUTHOR_STOPWORDS.has(w)),
  );
}

/** ISBN-10 → ISBN-13, so the same edition matches in either form */
export function toIsbn13(isbn: string | null | undefined): string | null {
  if (!isbn) return null;
  const clean = cleanIsbn(isbn);
  if (/^\d{13}$/.test(clean)) return clean;
  if (!/^\d{9}[\dX]$/.test(clean)) return null;
  const core = `978${clean.slice(0, 9)}`;
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(core[i]) * (i % 2 === 0 ? 1 : 3);
  return `${core}${(10 - (sum % 10)) % 10}`;
}

const isbnKeys = (book: BookKeys) =>
  [toIsbn13(book.isbn13), toIsbn13(book.isbn10)].filter(
    (k): k is string => !!k,
  );

export function buildIndex(books: BookKeys[]): BookIndex {
  const index: BookIndex = { isbns: new Set(), titles: new Map() };
  for (const book of books) {
    isbnKeys(book).forEach((k) => index.isbns.add(k));
    if (book.title) {
      const key = normalizeTitle(book.title);
      const list = index.titles.get(key) ?? [];
      list.push(authorTokens(book.author));
      index.titles.set(key, list);
    }
  }
  return index;
}

export function matchBook(index: BookIndex, book: BookKeys): MatchKind {
  if (isbnKeys(book).some((k) => index.isbns.has(k))) return "exact";
  if (!book.title) return null;
  const candidates = index.titles.get(normalizeTitle(book.title));
  if (!candidates) return null;
  const tokens = authorTokens(book.author);
  const sameAuthor = candidates.some((candidate) => {
    // A missing author only matches when both are missing
    if (candidate.size === 0 || tokens.size === 0)
      return candidate.size === tokens.size;
    return [...tokens].some((t) => candidate.has(t));
  });
  return sameAuthor ? "edition" : null;
}

// ============================================================
// Database
// ============================================================

export async function loadWishlist(userId: string) {
  const [wishlist, library] = await Promise.all([
    supabase
      .from("wishlist")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false }),
    supabase
      .from("books")
      .select("isbn_13, isbn_10, title, author")
      .eq("user_id", userId),
  ]);
  if (library.error)
    console.warn("Library lookup failed:", library.error.message);
  return {
    items: (wishlist.data ?? []) as WishlistItem[],
    error: wishlist.error
      ? "Your wishlist couldn't be loaded. Pull down to try again."
      : "",
    libraryKeys: (
      (library.data ?? []) as {
        isbn_13: string | null;
        isbn_10: string | null;
        title: string;
        author: string | null;
      }[]
    ).map((b) => ({
      isbn13: b.isbn_13,
      isbn10: b.isbn_10,
      title: b.title,
      author: b.author,
    })),
  };
}

export async function addToWishlist(userId: string, result: BookResult) {
  const { data, error } = await supabase
    .from("wishlist")
    .insert({
      user_id: userId,
      title: result.title,
      author: result.author,
      isbn_10: result.isbn10 ? cleanIsbn(result.isbn10) : null,
      isbn_13: result.isbn13 ? cleanIsbn(result.isbn13) : null,
      publisher: result.publisher,
      published_date: formatPublishedDate(result.publishedDate),
      pages: result.pages,
      binding: result.binding,
      cover_url: result.coverUrl?.startsWith("https://")
        ? result.coverUrl
        : null,
      open_library_id: result.openLibraryId,
    })
    .select()
    .single();
  if (error) {
    console.warn("Wishlist insert failed:", error.message);
    throw new Error(
      error.code === "23505"
        ? "That edition is already on your wishlist."
        : "The book couldn't be added. Try again.",
    );
  }
  return data as WishlistItem;
}

export async function removeFromWishlist(userId: string, id: string) {
  const { error } = await supabase
    .from("wishlist")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);
  if (error) {
    console.warn("Wishlist delete failed:", error.message);
    throw new Error("The book couldn't be removed. Try again.");
  }
}

export interface MoveDetails {
  status: BookStatus;
  boughtFrom: string;
  title: string;
  author: string;
  publisher: string;
  published: string; // YYYY-MM-DD or ""
  pages: number | null;
  binding: string;
}

/** Moves a wishlist book into the library in one step (database function), returns the new book's id */
export async function moveToLibrary(itemId: string, d: MoveDetails) {
  const { data, error } = await supabase.rpc("move_wishlist_to_library", {
    p_wishlist_id: itemId,
    p_status: d.status,
    p_bought_from: d.boughtFrom.trim() || null,
    p_title: d.title.trim(),
    p_author: d.author.trim() || null,
    p_publisher: d.publisher.trim() || null,
    p_published_date: d.published || null,
    p_pages: d.pages,
    p_binding: d.binding.trim() || null,
  });
  if (error) {
    console.warn("Move to library failed:", error.message);
    throw new Error("The book couldn't be moved to your library. Try again.");
  }
  return (data as string | null) ?? null;
}

// ============================================================
// Share link (wishlist_shares + rotate_wishlist_share)
// ============================================================

export interface ShareRow {
  token: string;
  enabled: boolean;
}

/**
 * The website's address, e.g. for Family invitation emails.
 * Set EXPO_PUBLIC_SITE_URL to change it; otherwise the live site is used.
 */
const DEFAULT_SITE_URL = "https://reading-tracker-taupe.vercel.app";
export const SITE_URL = (
  process.env.EXPO_PUBLIC_SITE_URL || DEFAULT_SITE_URL
).replace(/\/+$/, "");

/**
 * Only a public https address can go in a share link: a link to localhost or your
 * home network (from a dev .env) would open nothing on a friend's phone.
 */
function isPublicSite(url: string) {
  try {
    const { protocol, hostname } = new URL(url);
    if (protocol !== "https:") return false;
    return !(
      hostname === "localhost" ||
      hostname.endsWith(".local") ||
      /^127\./.test(hostname) ||
      /^10\./.test(hostname) ||
      /^192\.168\./.test(hostname) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(hostname) ||
      hostname === "0.0.0.0" ||
      hostname === "[::1]"
    );
  } catch {
    return false;
  }
}

/** Where share links point: the live website's read-only wishlist page, even in development */
export const SHARE_BASE_URL = isPublicSite(SITE_URL)
  ? SITE_URL
  : DEFAULT_SITE_URL;

/** e.g. https://reading-tracker-taupe.vercel.app/share/wishlist/8-WrvnifTHXd87frxaRpKyopaFgX5LoR */
export const shareUrlFor = (token: string) =>
  `${SHARE_BASE_URL}/share/wishlist/${encodeURIComponent(token)}`;

/** The wishlist as a message, for sending without a link (WhatsApp, SMS, email) */
export function wishlistAsText(
  items: Pick<WishlistItem, "title" | "author">[],
) {
  const lines = items
    .slice(0, 60)
    .map((b, i) => `${i + 1}. ${b.title}${b.author ? ` by ${b.author}` : ""}`);
  const more = items.length > 60 ? `\n…and ${items.length - 60} more` : "";
  return `My book wishlist 📚\n\n${lines.join("\n")}${more}`;
}

export async function loadShare(userId: string) {
  const { data, error } = await supabase
    .from("wishlist_shares")
    .select("token, enabled")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error("Your share link couldn't be loaded.");
  return (data as ShareRow | null) ?? null;
}

export async function rotateShare() {
  const { data, error } = await supabase.rpc("rotate_wishlist_share");
  if (error || !data)
    throw new Error("The link couldn't be created. Try again.");
  return data as string;
}

export async function setShareEnabled(userId: string, enabled: boolean) {
  const { error } = await supabase
    .from("wishlist_shares")
    .update({ enabled, updated_at: new Date().toISOString() })
    .eq("user_id", userId);
  if (error)
    throw new Error(
      enabled
        ? "Sharing couldn't be turned on. Try again."
        : "Sharing couldn't be turned off. Try again.",
    );
}

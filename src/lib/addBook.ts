// src/lib/addBook.ts
// Finding a book by ISBN and adding it to your library.
// Same rules as the website: Open Library first, Google Books as the fallback,
// the same fields saved to `books`, and an optional photo of your own copy.

import type { BookFormat } from "@/lib/bookFormat";
import { COVER_BUCKET, type BookStatus } from "@/lib/library";
import { supabase } from "@/lib/supabase";

export interface BookResult {
  title: string | null;
  author: string | null;
  isbn10: string | null;
  isbn13: string | null;
  publisher: string | null;
  publishedDate: string | null;
  pages: number | null;
  binding: string | null;
  coverUrl: string | null;
  openLibraryId: string | null;
  manual?: boolean; // typed in by hand
}

export const ADD_STATUS_OPTIONS: {
  value: BookStatus;
  label: string;
  hint: string;
}[] = [
  { value: "want_to_read", label: "Want to read", hint: "In the library" },
  { value: "reading", label: "Reading", hint: "On the nightstand" },
  { value: "finished", label: "Finished", hint: "Back on the shelf" },
];

// ============================================================
// ISBN helpers
// ============================================================

export const ISBN_PATTERN = /^(?:\d{10}|\d{9}X|\d{13})$/i;

export function cleanIsbn(value: string) {
  return value.replace(/[-\s]/g, "").toUpperCase();
}

/** Checks the last digit, so a mistyped ISBN is caught before searching */
export function isbnChecksumOk(isbn: string) {
  if (isbn.length === 10) {
    const sum = isbn
      .split("")
      .reduce((n, ch, i) => n + (ch === "X" ? 10 : Number(ch)) * (10 - i), 0);
    return sum % 11 === 0;
  }
  if (isbn.length === 13) {
    const sum = isbn
      .split("")
      .reduce((n, ch, i) => n + Number(ch) * (i % 2 ? 3 : 1), 0);
    return sum % 10 === 0;
  }
  return false;
}

/** Book barcodes are EAN-13 starting 978 or 979 */
export const isBookBarcode = (code: string) => /^97[89]\d{10}$/.test(code);

/** ISBN-10 → ISBN-13, so both forms find the same book */
export function toIsbn13(isbn: string) {
  if (isbn.length === 13) return isbn;
  const base = `978${isbn.slice(0, 9)}`;
  const sum = base
    .split("")
    .reduce((n, ch, i) => n + Number(ch) * (i % 2 ? 3 : 1), 0);
  return `${base}${(10 - (sum % 10)) % 10}`;
}

export function formatPublishedDate(date: string | null): string | null {
  if (!date) return null;
  if (/^\d{4}$/.test(date)) return `${date}-01-01`;
  if (/^\d{4}-\d{2}$/.test(date)) return `${date}-01`;
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) {
    const year = date.match(/\b(1[5-9]\d{2}|20\d{2})\b/)?.[1]; // "March 2019" or "c2019"
    return year ? `${year}-01-01` : null;
  }
  return parsed.toISOString().split("T")[0];
}

export const publishedYear = (date: string | null) =>
  date?.match(/\d{4}/)?.[0] ?? null;

// ============================================================
// Lookup
// ============================================================

async function fetchJson(url: string, timeoutMs = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
    });
    if (!response.ok) {
      const noKey =
        response.status === 429 &&
        url.includes("googleapis.com") &&
        !url.includes("key=");
      throw new Error(
        `HTTP ${response.status}${noKey ? " (no Google Books key loaded: add EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY to .env and restart with npx expo start -c)" : ""}`,
      );
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

type OpenLibraryData = {
  title?: string;
  subtitle?: string;
  authors?: { name: string }[];
  publishers?: { name: string }[];
  publish_date?: string;
  number_of_pages?: number;
  cover?: { large?: string; medium?: string };
  identifiers?: {
    isbn_10?: string[];
    isbn_13?: string[];
    openlibrary?: string[];
  };
  key?: string;
};

async function fromOpenLibrary(isbn: string): Promise<BookResult | null> {
  const data = (await fetchJson(
    `https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`,
  )) as Record<string, OpenLibraryData>;
  const book = data[`ISBN:${isbn}`];
  if (!book?.title) return null;
  const ids = book.identifiers ?? {};
  return {
    title: book.subtitle ? `${book.title}: ${book.subtitle}` : book.title,
    author:
      book.authors
        ?.slice(0, 3)
        .map((a) => a.name)
        .join(", ") || null,
    isbn10:
      ids.isbn_10?.[0]?.toUpperCase() ?? (isbn.length === 10 ? isbn : null),
    isbn13: ids.isbn_13?.[0] ?? (isbn.length === 13 ? isbn : null),
    publisher: book.publishers?.[0]?.name ?? null,
    publishedDate: book.publish_date ?? null,
    pages: book.number_of_pages ?? null,
    binding: null,
    coverUrl: book.cover?.large || book.cover?.medium || null,
    openLibraryId:
      ids.openlibrary?.[0] ?? book.key?.replace(/^\/books\//, "") ?? null,
  };
}

// Open Library's "import on lookup": when it doesn't have an ISBN yet, it asks its
// partner catalogues (Amazon's book data, Better World Books, Google) and creates the
// record on the spot. Free, and catches many newer, local and small-press books.
// Only works for ISBNs that have an ISBN-10 form (978…, not 979…).

type OpenLibraryEdition = {
  title?: string;
  subtitle?: string;
  authors?: { key: string }[];
  publishers?: string[];
  publish_date?: string;
  number_of_pages?: number;
  physical_format?: string;
  covers?: number[];
  isbn_10?: string[];
  isbn_13?: string[];
  key?: string;
};

const hasIsbn10Form = (isbn: string) =>
  isbn.length === 10 || isbn.startsWith("978");

async function fromOpenLibraryImport(isbn: string): Promise<BookResult | null> {
  if (!hasIsbn10Form(isbn)) return null;
  let edition: OpenLibraryEdition;
  try {
    edition = (await fetchJson(
      `https://openlibrary.org/isbn/${isbn}.json?high_priority=true`,
      20000,
    )) as OpenLibraryEdition;
  } catch (err) {
    if ((err as Error).message === "HTTP 404") return null; // answered: nobody has it
    throw err;
  }
  if (!edition?.title) return null;

  // Authors come as links; fetch up to three names
  const names = await Promise.all(
    (edition.authors ?? []).slice(0, 3).map((a) =>
      fetchJson(`https://openlibrary.org${a.key}.json`, 8000)
        .then((x) => (x as { name?: string }).name ?? null)
        .catch(() => null),
    ),
  );
  const cover = edition.covers?.find((c) => c > 0);

  return {
    title: edition.subtitle
      ? `${edition.title}: ${edition.subtitle}`
      : edition.title,
    author: names.filter(Boolean).join(", ") || null,
    isbn10:
      edition.isbn_10?.[0]?.toUpperCase() ?? (isbn.length === 10 ? isbn : null),
    isbn13: edition.isbn_13?.[0] ?? (isbn.length === 13 ? isbn : null),
    publisher: edition.publishers?.[0] ?? null,
    publishedDate: edition.publish_date ?? null,
    pages: edition.number_of_pages ?? null,
    binding: edition.physical_format
      ? edition.physical_format.charAt(0).toUpperCase() +
        edition.physical_format.slice(1)
      : null,
    coverUrl: cover
      ? `https://covers.openlibrary.org/b/id/${cover}-L.jpg`
      : null,
    openLibraryId: edition.key?.replace(/^\/books\//, "") ?? null,
  };
}

type GoogleVolume = {
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    pageCount?: number;
    printType?: string;
    industryIdentifiers?: { type: string; identifier: string }[];
    imageLinks?: { thumbnail?: string; smallThumbnail?: string };
  };
};

async function fromGoogleBooks(isbn: string): Promise<BookResult | null> {
  const key = process.env.EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY; // optional, but without it Google often refuses (shared daily limit)
  const ask = async (q: string) =>
    (
      (await fetchJson(
        `https://www.googleapis.com/books/v1/volumes?q=${q}&maxResults=5${key ? `&key=${key}` : ""}`,
      )) as { items?: GoogleVolume[] }
    ).items ?? [];
  const matches = (v: GoogleVolume) =>
    (v.volumeInfo?.industryIdentifiers ?? []).some(
      (i) => i.identifier.replace(/-/g, "").toUpperCase() === isbn,
    );
  // "isbn:" is the precise search; some books are only found by the bare number
  let items = await ask(`isbn:${isbn}`);
  if (!items.length) items = (await ask(isbn)).filter(matches);
  const info = items[0]?.volumeInfo;
  if (!info?.title) return null;
  const ids = info.industryIdentifiers ?? [];
  const thumb =
    info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || null;
  return {
    title: info.subtitle ? `${info.title}: ${info.subtitle}` : info.title,
    author: info.authors?.slice(0, 3).join(", ") ?? null,
    isbn13:
      ids.find((i) => i.type === "ISBN_13")?.identifier ??
      (isbn.length === 13 ? isbn : null),
    isbn10:
      ids.find((i) => i.type === "ISBN_10")?.identifier?.toUpperCase() ??
      (isbn.length === 10 ? isbn : null),
    publisher: info.publisher ?? null,
    publishedDate: info.publishedDate ?? null,
    pages: info.pageCount ?? null,
    binding: null,
    // Google returns http thumbnails; Android blocks plain http images
    coverUrl: thumb
      ? thumb.replace(/^http:\/\//, "https://").replace("&edge=curl", "")
      : null,
    openLibraryId: null,
  };
}

// ============================================================
// ISBNdb (optional, paid): 100M+ titles, much better for local and
// small-press books, and the API isbnsearch.org points to. Checked FIRST when
// turned on. Called through the "book-lookup" Edge Function so the API key
// never ships inside the app. Turn on with EXPO_PUBLIC_USE_ISBNDB=true.
// ============================================================

const ISBNDB_ON = process.env.EXPO_PUBLIC_USE_ISBNDB === "true";

/** ISBNdb isn't set up (function not deployed, no key, not signed in): skip it, don't count it as "didn't answer" */
class SourceOff extends Error {}

async function callBookLookup(body: { isbn?: string; q?: string }) {
  const { data, error } = await supabase.functions.invoke("book-lookup", {
    body,
  });
  if (error) {
    // Read the real status and message from the function's reply
    const response = (error as { context?: Response }).context;
    const status = response?.status;
    let detail = "";
    try {
      detail =
        ((await response?.clone().json()) as { error?: string } | undefined)
          ?.error ?? "";
    } catch {
      // not JSON
    }
    const reason = `book-lookup ${status ?? "?"}${detail ? `: ${detail}` : ""}`;
    // 404 not deployed · 401/403 not allowed · 500 ISBNDB_API_KEY missing
    if (
      status === 404 ||
      status === 401 ||
      status === 403 ||
      (status === 500 && /ISBNDB_API_KEY/.test(detail))
    )
      throw new SourceOff(reason);
    throw new Error(reason);
  }
  return data as { book?: BookResult | null; books?: BookResult[] };
}

async function fromIsbndb(isbn: string): Promise<BookResult | null> {
  return (await callBookLookup({ isbn })).book ?? null;
}

async function searchIsbndb(q: string): Promise<BookResult[]> {
  return (await callBookLookup({ q })).books ?? [];
}

/**
 * Why a lookup failed, so the app can offer the right way forward:
 * - invalid: the ISBN itself is wrong (typo)
 * - not_found: the catalogues answered, but don't have this ISBN → search by title or add by hand
 * - unreachable: no catalogue answered (offline, slow) → try again or save for later
 */
export type LookupFailure = "invalid" | "not_found" | "unreachable";

export class LookupError extends Error {
  kind: LookupFailure;
  constructor(kind: LookupFailure, message: string) {
    super(message);
    this.kind = kind;
  }
}

/** Finds a book by ISBN. Throws LookupError with a message you can show. */
export async function lookupIsbn(raw: string): Promise<BookResult> {
  const isbn = cleanIsbn(raw);
  if (!isbn) throw new LookupError("invalid", "Enter an ISBN to search.");
  if (!ISBN_PATTERN.test(isbn))
    throw new LookupError(
      "invalid",
      "That doesn't look like an ISBN. Use 10 or 13 digits.",
    );
  if (!isbnChecksumOk(isbn))
    throw new LookupError(
      "invalid",
      "That ISBN has a typo somewhere. Check the digits and try again.",
    );

  // ISBNdb first when it's turned on (it has the most books, the same data isbnsearch.org shows),
  // then the free catalogues as backup if it doesn't answer or doesn't have the book
  type Source = [string, (isbn: string) => Promise<BookResult | null>];
  const free: Source[] = [
    ["Open Library", fromOpenLibrary],
    ["Open Library import (Amazon and partners)", fromOpenLibraryImport],
    ["Google Books", fromGoogleBooks],
  ];
  const sources: Source[] = ISBNDB_ON
    ? [["ISBNdb", fromIsbndb], ...free]
    : free;

  let answered = 0;
  let skipped = 0;
  for (const [name, source] of sources) {
    try {
      // One more try before giving up on a catalogue that's slow or busy (not for setup problems)
      const found =
        source === fromOpenLibraryImport
          ? await source(isbn)
          : await source(isbn).catch((e) =>
              e instanceof SourceOff ? Promise.reject(e) : source(isbn),
            );
      answered++;
      if (found) {
        // A thin record (no cover, pages or author): fill the gaps from Google
        if (
          source !== fromGoogleBooks &&
          (!found.coverUrl || !found.pages || !found.author)
        ) {
          const extra = await fromGoogleBooks(isbn).catch(() => null);
          if (extra) {
            found.coverUrl ??= extra.coverUrl;
            found.pages ??= extra.pages;
            found.author ??= extra.author;
            found.publisher ??= extra.publisher;
            found.publishedDate ??= extra.publishedDate;
          }
        }
        return found;
      }
    } catch (err) {
      if (err instanceof SourceOff) {
        skipped++;
        console.warn(
          `ISBN lookup: skipping ${name}, it isn't set up (${err.message}). Set EXPO_PUBLIC_USE_ISBNDB=false until it is.`,
        );
      } else
        console.warn(
          `ISBN lookup (${name}) didn't answer:`,
          (err as Error).message,
        );
    }
  }

  // "Not found" only when every catalogue actually answered. If any of them
  // didn't, it may still have the book, so this counts as "try again later".
  if (answered === sources.length - skipped)
    throw new LookupError(
      "not_found",
      "The catalogues don't have a book with that ISBN. Try searching by title instead, or add it by hand.",
    );
  if (answered > 0)
    throw new LookupError(
      "unreachable",
      "Not every book catalogue answered, so we couldn't check them all. Try again, or save it for later and we'll keep trying.",
    );
  throw new LookupError(
    "unreachable",
    "The book catalogues aren't responding right now. Try again, or save it for later and we'll keep trying.",
  );
}

// ============================================================
// Search by title or author (same shape as the ISBN lookup)
// ============================================================

type OpenLibraryDoc = {
  key?: string;
  title?: string;
  author_name?: string[];
  isbn?: string[];
  cover_i?: number;
  first_publish_year?: number;
  publisher?: string[];
  number_of_pages_median?: number;
};

const SEARCH_FIELDS =
  "key,title,author_name,isbn,cover_i,first_publish_year,publisher,number_of_pages_median";

// ============================================================
// Understanding what was typed: "The Divorce by Freida McFadden",
// "The Divorce - McFadden", "the divorce freida mcfadden"…
// ============================================================

export type ParsedQuery = {
  text: string;
  title: string | null;
  author: string | null;
};

export function parseQuery(raw: string): ParsedQuery {
  const text = raw
    .replace(/[“”"']/g, "")
    .replace(/\s+/g, " ")
    .trim();
  // "Title by Author" / "Title - Author" / "Title, Author"
  const split = text.match(/^(.+?)\s+(?:by|-|–|—|,)\s+(.+)$/i);
  if (split)
    return {
      text: `${split[1]} ${split[2]}`,
      title: split[1].trim(),
      author: split[2].trim(),
    };
  return { text, title: null, author: null };
}

/** Searches to try in turn, from most to least precise; stops at the first with results */
function openLibraryQueries(p: ParsedQuery) {
  const enc = encodeURIComponent;
  const list: string[] = [];
  if (p.title && p.author)
    list.push(`title=${enc(p.title)}&author=${enc(p.author)}`);
  list.push(`q=${enc(p.text)}`);
  if (p.title) list.push(`title=${enc(p.title)}`);
  // Last try: drop little words that confuse the search ("the", "a", "by"…)
  const core = p.text
    .replace(/\b(the|a|an|by|of|and|book|novel)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (core && core.toLowerCase() !== p.text.toLowerCase())
    list.push(`q=${enc(core)}`);
  return [...new Set(list)];
}

async function searchOpenLibrary(raw: string): Promise<BookResult[]> {
  const parsed = parseQuery(raw);
  let docs: OpenLibraryDoc[] = [];
  for (const query of openLibraryQueries(parsed)) {
    const data = (await fetchJson(
      `https://openlibrary.org/search.json?${query}&limit=30&fields=${SEARCH_FIELDS}`,
    )) as { docs?: OpenLibraryDoc[] };
    docs = data.docs ?? [];
    if (docs.length) break;
  }
  return docs
    .filter((doc) => doc.title)
    .map((doc) => {
      const isbns = doc.isbn ?? [];
      return {
        title: doc.title ?? null,
        author: doc.author_name?.slice(0, 3).join(", ") ?? null,
        isbn13: isbns.find((i) => /^97[89]\d{10}$/.test(i)) ?? null,
        isbn10:
          isbns.find((i) => /^\d{9}[\dX]$/i.test(i))?.toUpperCase() ?? null,
        publisher: doc.publisher?.[0] ?? null,
        publishedDate: doc.first_publish_year
          ? String(doc.first_publish_year)
          : null,
        pages: doc.number_of_pages_median ?? null,
        binding: null,
        coverUrl: doc.cover_i
          ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`
          : null,
        openLibraryId: doc.key?.replace(/^\/works\//, "") ?? null,
      };
    });
}

async function searchGoogleBooks(raw: string): Promise<BookResult[]> {
  const key = process.env.EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY;
  const p = parseQuery(raw);
  // Google understands intitle:/inauthor: when we know which part is which
  const queries =
    p.title && p.author
      ? [`intitle:${p.title} inauthor:${p.author}`, p.text]
      : [p.text];
  let items: GoogleVolume[] = [];
  for (const q of queries) {
    const data = (await fetchJson(
      `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=20&printType=books${key ? `&key=${key}` : ""}`,
    )) as { items?: GoogleVolume[] };
    items = data.items ?? [];
    if (items.length) break;
  }
  return items
    .map((item) => item.volumeInfo)
    .filter(
      (info): info is NonNullable<GoogleVolume["volumeInfo"]> => !!info?.title,
    )
    .map((info) => {
      const ids = info.industryIdentifiers ?? [];
      const thumb =
        info.imageLinks?.thumbnail || info.imageLinks?.smallThumbnail || null;
      return {
        title: info.subtitle
          ? `${info.title}: ${info.subtitle}`
          : (info.title ?? null),
        author: info.authors?.slice(0, 3).join(", ") ?? null,
        isbn13: ids.find((i) => i.type === "ISBN_13")?.identifier ?? null,
        isbn10:
          ids.find((i) => i.type === "ISBN_10")?.identifier?.toUpperCase() ??
          null,
        publisher: info.publisher ?? null,
        publishedDate: info.publishedDate ?? null,
        pages: info.pageCount ?? null,
        binding: null,
        coverUrl: thumb
          ? thumb.replace(/^http:\/\//, "https://").replace("&edge=curl", "")
          : null,
        openLibraryId: null,
      };
    });
}

const norm = (v: string | null | undefined) =>
  (v ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Puts the closest matches first: every typed word found in the title or author, then title matches */
function rankResults(results: BookResult[], raw: string) {
  const p = parseQuery(raw);
  const words = norm(p.text)
    .split(" ")
    .filter(
      (w) => w.length > 1 && !["the", "by", "and", "of", "a", "an"].includes(w),
    );
  const score = (b: BookResult) => {
    const title = norm(b.title);
    const author = norm(b.author);
    const all = `${title} ${author}`;
    let s = words.filter((w) => all.includes(w)).length * 2;
    const wanted = norm(p.title ?? p.text); // no "by": the whole search may be the title
    if (title === wanted) s += 6;
    else if (title.startsWith(wanted)) s += 3;
    if (p.author && author.includes(norm(p.author))) s += 4;
    if (b.coverUrl) s += 1;
    if (b.isbn13 || b.isbn10) s += 1;
    return s;
  };
  return results
    .map((b, i) => ({ b, i, s: score(b) }))
    .sort((x, y) => y.s - x.s || x.i - y.i)
    .map((x) => x.b);
}

/** Finds books by title and/or author. Throws LookupError like lookupIsbn. */
export async function searchCatalogue(raw: string): Promise<BookResult[]> {
  const q = raw.trim().replace(/\s+/g, " ");
  if (q.length < 2)
    throw new LookupError(
      "invalid",
      "Type at least 2 letters of the title or author.",
    );
  if (q.length > 120)
    throw new LookupError(
      "invalid",
      "That search is too long. Shorten it and try again.",
    );

  type Search = [string, (q: string) => Promise<BookResult[]>];
  const free: Search[] = [
    ["Open Library", searchOpenLibrary],
    ["Google Books", searchGoogleBooks],
  ];
  const sources: Search[] = ISBNDB_ON
    ? [["ISBNdb", searchIsbndb], ...free]
    : free;
  let answered = 0;
  let skipped = 0;
  for (const [name, source] of sources) {
    try {
      const results = await source(q);
      answered++;
      if (results.length) return rankResults(results, q);
    } catch (err) {
      if (err instanceof SourceOff) {
        skipped++;
        console.warn(
          `Title search: skipping ${name}, it isn't set up (${err.message}).`,
        );
      } else
        console.warn(
          `Title search (${name}) didn't answer:`,
          (err as Error).message,
        );
    }
  }
  if (answered === sources.length - skipped)
    throw new LookupError(
      "not_found",
      'Nothing matched that search. Try the title and the author\'s surname, like "The Divorce McFadden".',
    );
  if (answered > 0)
    throw new LookupError(
      "unreachable",
      "Not every book catalogue answered, so some results may be missing. Try again in a moment.",
    );
  throw new LookupError(
    "unreachable",
    "The book catalogues aren't responding right now. Check your connection and try again.",
  );
}

/** A blank result to fill in by hand when no catalogue has the book */
export function manualResult(isbn?: string): BookResult {
  const clean = isbn ? cleanIsbn(isbn) : "";
  const valid = ISBN_PATTERN.test(clean) && isbnChecksumOk(clean);
  return {
    title: "",
    author: null,
    isbn13: valid && clean.length === 13 ? clean : null,
    isbn10: valid && clean.length === 10 ? clean : null,
    publisher: null,
    publishedDate: null,
    pages: null,
    binding: null,
    coverUrl: null,
    openLibraryId: null,
    manual: true,
  };
}

// ============================================================
// Saving
// ============================================================

/** A book you already own with this ISBN, if any */
export async function findDuplicate(userId: string, result: BookResult) {
  const isbns = [result.isbn13, result.isbn10].filter((v): v is string => !!v);
  if (!isbns.length) return null;
  const filters = isbns
    .flatMap((v) => [`isbn_13.eq.${v}`, `isbn_10.eq.${v}`])
    .join(",");
  const { data, error } = await supabase
    .from("books")
    .select("id, title")
    .eq("user_id", userId)
    .or(filters)
    .limit(1);
  if (error) return null;
  return (data?.[0] as { id: string; title: string } | undefined) ?? null;
}

const COVER_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
export const MAX_COVER_BYTES = 5 * 1024 * 1024;

async function uploadCover(
  userId: string,
  photo: { uri: string; mimeType?: string | null },
) {
  const type =
    photo.mimeType && COVER_TYPES[photo.mimeType]
      ? photo.mimeType
      : "image/jpeg";
  const body = await (await fetch(photo.uri)).arrayBuffer();
  if (body.byteLength > MAX_COVER_BYTES)
    throw new Error("That image is over 5 MB. Choose a smaller one.");
  const path = `${userId}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}.${COVER_TYPES[type]}`;
  const { error } = await supabase.storage
    .from(COVER_BUCKET)
    .upload(path, body, {
      contentType: type,
      cacheControl: "31536000",
      upsert: false,
    });
  if (error)
    throw new Error(
      "The cover didn't upload. Try again or remove it to continue.",
    );
  return path;
}

/** True when a failure is about the connection rather than the data */
export function isNetworkError(err: unknown) {
  const message = err instanceof Error ? err.message : String(err ?? "");
  return /network|fetch|timed? ?out|abort|offline|connection|ECONN|ENOTFOUND|Load failed/i.test(
    message,
  );
}

export class SaveError extends Error {
  offline: boolean;
  constructor(message: string, offline: boolean) {
    super(message);
    this.offline = offline;
  }
}

export async function addBookToLibrary(opts: {
  userId: string;
  result: BookResult;
  status: BookStatus;
  boughtFrom: string;
  format?: BookFormat | null;
  photo: { uri: string; mimeType?: string | null } | null;
}) {
  const { userId, result, status, boughtFrom, format = null, photo } = opts;
  if (!result.title?.trim())
    throw new SaveError("Give the book a title before adding it.", false);

  let uploadedPath: string | null = null;
  try {
    uploadedPath = photo ? await uploadCover(userId, photo) : null;
  } catch (err) {
    throw new SaveError((err as Error).message, isNetworkError(err));
  }
  const today = new Date();
  const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  const row = {
    user_id: userId,
    title: result.title.trim(),
    author: result.author?.trim() || null,
    isbn_10: result.isbn10,
    isbn_13: result.isbn13,
    binding: result.binding,
    published_date: formatPublishedDate(result.publishedDate),
    publisher: result.publisher,
    pages: result.pages,
    cover_url: result.coverUrl,
    custom_cover_path: uploadedPath,
    open_library_id: result.openLibraryId,
    status,
    bought_from: boughtFrom.trim() || null,
    added_at: today.toISOString(),
  };

  // Starting or finishing fills in today's date, like the book page (needs reading-dates.sql)
  const dates =
    status === "reading"
      ? { started_on: day }
      : status === "finished"
        ? { finished_on: day }
        : {};
  let data: { id: string } | null = null;
  let error: { message: string } | null = null;
  try {
    // How you have it needs book-format.sql; reading dates need reading-dates.sql.
    // If either hasn't been run, save the book without those fields.
    let extra: Record<string, unknown> = {
      ...dates,
      ...(format ? { format } : {}),
    };
    ({ data, error } = await supabase
      .from("books")
      .insert([{ ...row, ...extra }])
      .select("id")
      .single());
    for (let tries = 0; error && tries < 2; tries++) {
      const message = error.message;
      const missing = Object.keys(extra).filter((k) => message.includes(k));
      if (!missing.length) break;
      extra = Object.fromEntries(
        Object.entries(extra).filter(([k]) => !missing.includes(k)),
      );
      ({ data, error } = await supabase
        .from("books")
        .insert([{ ...row, ...extra }])
        .select("id")
        .single());
    }
  } catch (err) {
    error = { message: (err as Error).message };
  }

  if (error || !data) {
    console.warn("Error adding book:", error?.message);
    if (uploadedPath)
      await supabase.storage
        .from(COVER_BUCKET)
        .remove([uploadedPath])
        .catch(() => {});
    const offline = isNetworkError(error?.message);
    throw new SaveError(
      offline
        ? "You seem to be offline, so the book couldn't be saved. Save it for later and we'll add it when you're back online."
        : "The book couldn't be saved. Try again.",
      offline,
    );
  }
  return (data as { id: string }).id;
}

// src/lib/bookFormat.ts
// How you have a book (a physical copy, read online / e-book, or listened to it)
// and where it came from. Saved on the book as `format` and `bought_from`
// (format needs book-format.sql; until it's run, only "where from" is saved).

import { supabase } from "@/lib/supabase";

export type BookFormat = "print" | "ebook" | "audiobook";

export const FORMATS: {
  value: BookFormat;
  label: string;
  short: string;
  hint: string;
  where: string; // the question for "where from"
  placeholder: string;
  suggestions: string[];
}[] = [
  {
    value: "print",
    label: "Physical copy",
    short: "Physical copy",
    hint: "Bought, gifted or borrowed",
    where: "Where did you get it?",
    placeholder: "Text Book Centre, a gift, the library…",
    suggestions: [
      "Bought it",
      "A gift",
      "Borrowed from a friend",
      "The library",
      "Second-hand",
    ],
  },
  {
    value: "ebook",
    label: "Read online",
    short: "Read online",
    hint: "E-book or a reading site",
    where: "Where did you read it?",
    placeholder: "Kindle, Wattpad, Google Play Books…",
    suggestions: [
      "Kindle",
      "Google Play Books",
      "Apple Books",
      "Wattpad",
      "A website",
      "Libby",
    ],
  },
  {
    value: "audiobook",
    label: "Listened to it",
    short: "Audiobook",
    hint: "Audiobook or podcast",
    where: "Where did you listen?",
    placeholder: "Audible, Spotify, Storytel…",
    suggestions: ["Audible", "Spotify", "Storytel", "Libby", "YouTube"],
  },
];

export const formatMeta = (f: string | null | undefined) =>
  FORMATS.find((x) => x.value === f) ?? null;

/** "Physical copy · from Text Book Centre", "Listened to it on Audible", or "" */
export function copySummary(
  format: string | null | undefined,
  from: string | null | undefined,
) {
  const where = from?.trim();
  const meta = formatMeta(format);
  if (!meta) return where ? `From ${where}` : "";
  if (!where) return meta.label;
  if (meta.value === "print")
    return `${meta.label} · ${/^(bought it|a gift|second-hand)$/i.test(where) ? where.toLowerCase() : `from ${where}`}`;
  return `${meta.label} on ${where}`;
}

export const MAX_WHERE = 80;

/** Whether the database has the format column yet (book-format.sql) */
export const isMissingFormat = (message?: string) =>
  !!message && /format/.test(message) && /column|schema cache/i.test(message);

/** Saves how you have it and where it came from. Returns false if only "where from" could be saved. */
export async function saveCopyDetails(
  bookId: string,
  userId: string,
  format: BookFormat | null,
  from: string,
) {
  const where = from.trim().slice(0, MAX_WHERE) || null;
  let { error } = await supabase
    .from("books")
    .update({ format, bought_from: where })
    .eq("id", bookId)
    .eq("user_id", userId);
  if (error && isMissingFormat(error.message)) {
    ({ error } = await supabase
      .from("books")
      .update({ bought_from: where })
      .eq("id", bookId)
      .eq("user_id", userId));
    if (error) throw new Error("That couldn't be saved. Try again.");
    return false;
  }
  if (error) {
    console.warn("Copy details save failed:", error.message);
    throw new Error(
      /format_check/.test(error.message)
        ? "Choose physical copy, read online or listened."
        : "That couldn't be saved. Try again.",
    );
  }
  return true;
}

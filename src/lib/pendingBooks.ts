// src/lib/pendingBooks.ts
// "Save for later": books that couldn't be looked up or saved (no signal, catalogue down)
// wait here, on the phone, and are retried automatically until they're in your library.
//
// - Kept in local storage per account, so they survive closing the app.
// - Retried a few minutes apart (3, 6, 12… up to 30 minutes), and straight away when
//   the app comes back to the screen. You can also retry or remove one yourself.
// - An ISBN the catalogues answer "not found" for stops retrying: it needs a title
//   search or adding by hand instead, and says so.

import {
    LookupError,
    SaveError,
    addBookToLibrary,
    cleanIsbn,
    lookupIsbn,
    type BookResult,
} from "@/lib/addBook";
import type { BookStatus } from "@/lib/library";
import { useSyncExternalStore } from "react";

export type PendingState = "waiting" | "not_found";

export interface PendingBook {
  id: string;
  isbn: string | null;
  result: BookResult | null; // already found, only saving failed
  status: BookStatus;
  boughtFrom: string;
  createdAt: string;
  attempts: number;
  lastTriedAt: string | null;
  state: PendingState;
}

export type ProcessOutcome = { added: { title: string; id: string }[] };

const MAX_DELAY_MIN = 30;
const FIRST_DELAY_MIN = 3;

// ============================================================
// Storage (expo-sqlite's localStorage on phones, window.localStorage on web)
// ============================================================

const keyFor = (userId: string) => `archive:pending-books:${userId}`;

function read(userId: string): PendingBook[] {
  try {
    const raw = globalThis.localStorage?.getItem(keyFor(userId));
    return raw ? (JSON.parse(raw) as PendingBook[]) : [];
  } catch {
    return [];
  }
}

function write(userId: string, list: PendingBook[]) {
  try {
    if (list.length)
      globalThis.localStorage?.setItem(keyFor(userId), JSON.stringify(list));
    else globalThis.localStorage?.removeItem(keyFor(userId));
  } catch {
    // storage unavailable; the list still lives in memory for this session
  }
  cache = { userId, list };
  listeners.forEach((l) => l());
}

// ============================================================
// Subscribing (so the library card and the sheet update by themselves)
// ============================================================

let cache: { userId: string | null; list: PendingBook[] } = {
  userId: null,
  list: [],
};
const EMPTY: PendingBook[] = [];
const listeners = new Set<() => void>();

export function setPendingUser(userId: string | null) {
  if (cache.userId === userId) return;
  cache = { userId, list: userId ? read(userId) : [] };
  listeners.forEach((l) => l());
}

export function usePendingBooks(): PendingBook[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    () => cache.list ?? EMPTY,
    () => EMPTY,
  );
}

// ============================================================
// Changing the list
// ============================================================

const newId = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/** Saves an ISBN (not looked up yet) or a found book (not saved yet) for later */
export function savePending(
  userId: string,
  item: {
    isbn?: string | null;
    result?: BookResult | null;
    status?: BookStatus;
    boughtFrom?: string;
  },
) {
  const list = read(userId);
  const isbn = item.isbn
    ? cleanIsbn(item.isbn)
    : (item.result?.isbn13 ?? item.result?.isbn10 ?? null);
  // Don't queue the same book twice
  const existing = list.find(
    (p) =>
      (isbn && p.isbn === isbn) ||
      (item.result &&
        p.result?.title === item.result.title &&
        p.result?.author === item.result.author),
  );
  const entry: PendingBook = {
    id: existing?.id ?? newId(),
    isbn,
    result: item.result ?? existing?.result ?? null,
    status: item.status ?? existing?.status ?? "want_to_read",
    boughtFrom: item.boughtFrom ?? existing?.boughtFrom ?? "",
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    attempts: 0,
    lastTriedAt: new Date().toISOString(), // it just failed, so wait before the first retry
    state: "waiting",
  };
  write(
    userId,
    existing
      ? list.map((p) => (p.id === existing.id ? entry : p))
      : [entry, ...list],
  );
  return entry;
}

export function removePending(userId: string, id: string) {
  write(
    userId,
    read(userId).filter((p) => p.id !== id),
  );
}

// ============================================================
// Retrying
// ============================================================

/** Minutes to wait after a given number of failed attempts: 3, 6, 12, 24, 30, 30… */
export function retryDelayMinutes(attempts: number) {
  return Math.min(MAX_DELAY_MIN, FIRST_DELAY_MIN * 2 ** attempts);
}

export function nextRetryAt(p: PendingBook) {
  if (p.state !== "waiting" || !p.lastTriedAt) return null;
  return new Date(
    new Date(p.lastTriedAt).getTime() + retryDelayMinutes(p.attempts) * 60_000,
  );
}

/** "in 4 min", "any moment now" */
export function retryLabel(p: PendingBook, now = Date.now()) {
  const at = nextRetryAt(p);
  if (!at) return "";
  const mins = Math.ceil((at.getTime() - now) / 60_000);
  return mins <= 0
    ? "Trying again any moment now"
    : `Trying again in ${mins} min`;
}

let running = false;

/**
 * Tries every waiting book that's due (or all of them with force).
 * Found and saved books leave the list; the rest wait longer next time.
 */
export async function processPending(
  userId: string,
  opts: { force?: boolean; onlyId?: string } = {},
): Promise<ProcessOutcome> {
  const outcome: ProcessOutcome = { added: [] };
  if (running) return outcome;
  running = true;
  try {
    const now = Date.now();
    const due = read(userId).filter((p) => {
      if (opts.onlyId) return p.id === opts.onlyId;
      if (p.state !== "waiting") return false;
      const at = nextRetryAt(p);
      return opts.force || !at || at.getTime() <= now;
    });

    for (const item of due) {
      const update = (patch: Partial<PendingBook>) =>
        write(
          userId,
          read(userId).map((p) => (p.id === item.id ? { ...p, ...patch } : p)),
        );
      try {
        const result =
          item.result ?? (item.isbn ? await lookupIsbn(item.isbn) : null);
        if (!result) {
          removePending(userId, item.id);
          continue;
        }
        const id = await addBookToLibrary({
          userId,
          result,
          status: item.status,
          boughtFrom: item.boughtFrom,
          photo: null,
        });
        removePending(userId, item.id);
        outcome.added.push({ title: result.title ?? "Your book", id });
      } catch (err) {
        if (err instanceof LookupError && err.kind !== "unreachable") {
          // The catalogues answered: retrying the same ISBN won't help
          update({
            state: "not_found",
            attempts: item.attempts + 1,
            lastTriedAt: new Date().toISOString(),
          });
        } else if (err instanceof SaveError && !err.offline) {
          update({
            attempts: item.attempts + 1,
            lastTriedAt: new Date().toISOString(),
          });
        } else {
          update({
            state: "waiting",
            attempts: item.attempts + 1,
            lastTriedAt: new Date().toISOString(),
          });
        }
      }
    }
  } finally {
    running = false;
  }
  return outcome;
}

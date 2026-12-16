// src/lib/celebrate.ts
// "You finished a book!" Any screen calls celebrateFinished(...);
// <CelebrationHost /> (in app/_layout.tsx) shows the confetti and the card.

import { loadGoals, loadProgress } from "@/lib/goals";
import { supabase } from "@/lib/supabase";

export interface FinishedCelebration {
  bookId: string;
  title: string;
  author: string | null;
  coverSources: string[];
  /** Shown as a "Rate it" button when given */
  onRate?: () => void;
}

type Listener = (c: FinishedCelebration) => void;
const listeners = new Set<Listener>();

export function onCelebrate(fn: Listener) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function celebrateFinished(c: FinishedCelebration) {
  listeners.forEach((fn) => fn(c));
}

/** "Book 24 of 50 this year": the same count as the Goals page, with a simpler count as a fallback */
export async function yearCount(
  userId: string,
): Promise<{ count: number | null; target: number | null }> {
  const year = new Date().getFullYear();
  const [progress, goals] = await Promise.allSettled([
    loadProgress(year),
    loadGoals(userId),
  ]);
  const target =
    goals.status === "fulfilled"
      ? (goals.value.find((g) => g.year === year)?.books_target ?? null)
      : null;

  if (progress.status === "fulfilled")
    return { count: progress.value.finished.length, target };

  // Goals SQL not run: count finished books with a finish date this year
  const { count, error } = await supabase
    .from("books")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .eq("status", "finished")
    .gte("finished_on", `${year}-01-01`)
    .lte("finished_on", `${year}-12-31`);
  return { count: error ? null : (count ?? null), target };
}

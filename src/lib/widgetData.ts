// src/lib/widgetData.ts
// What the home-screen widgets show: your streak, your goal and the books you've read.
//
// The app saves a small snapshot on the phone whenever it has fresh numbers (opening or
// leaving the app, finishing a book, changing a goal). The widgets read that snapshot,
// even when the app is closed, and adjust for the date (e.g. a streak that ends overnight).
// Nothing is sent anywhere.

import { fetchReadingStats, localDateString, type DayStat } from "@/lib/diary";
import { computeProgress, loadGoals, loadProgress } from "@/lib/goals";
import { supabase } from "@/lib/supabase";
import {
    EMPTY_SNAPSHOT,
    WIDGET_NAMES,
    widgetsAvailable,
    writeSnapshot,
    writeWidgetStatus,
} from "@/widgets/snapshot";
import { Platform } from "react-native";

// ============================================================
// Saving fresh numbers from the app
// ============================================================

/** Loads your latest numbers, saves them for the widgets and redraws any widgets on the home screen */
export async function syncWidgets(
  userId: string | null,
): Promise<{ placed: number; error: string | null }> {
  if (Platform.OS !== "android") return { placed: 0, error: null };
  if (!userId) {
    writeSnapshot(EMPTY_SNAPSHOT);
    return redrawWidgets();
  }
  try {
    const today = localDateString();
    const year = Number(today.slice(0, 4));
    const [stats, goals, progress, finished, recent] = await Promise.all([
      fetchReadingStats(today).catch(() => null),
      loadGoals(userId).catch(() => []),
      loadProgress(year).catch(() => null),
      supabase
        .from("books")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("status", "finished"),
      supabase
        .from("reading_sessions")
        .select("book_id, end_page, session_date")
        .eq("user_id", userId)
        .order("session_date", { ascending: false })
        .limit(60),
    ]);
    const goal = goals.find((g) => g.year === year) ?? null;
    const g = goal && progress ? computeProgress(goal, progress, today) : null;
    const days: DayStat[] = stats?.days ?? [];
    const last = days
      .filter(
        (d) => d.minutes > 0 || d.pages > 0 || d.sessions > 0 || d.notes > 0,
      )
      .reduce<DayStat | null>(
        (best, d) => (!best || d.date > best.date ? d : best),
        null,
      );

    // The book you're reading now: of the books on your "Reading" shelf, the one read most recently
    const sessions = (recent.data ?? []) as {
      book_id: string;
      end_page: number | null;
      session_date: string;
    }[];
    const shelf = progress?.reading_now ?? [];
    const latest = sessions.find((s) => shelf.some((b) => b.id === s.book_id));
    const current =
      (latest && shelf.find((b) => b.id === latest.book_id)) ??
      shelf[0] ??
      null;
    const page = current
      ? sessions
          .filter((s) => s.book_id === current.id && s.end_page != null)
          .reduce((m, s) => Math.max(m, s.end_page ?? 0), 0) || null
      : null;

    const twoWeeksAgo = new Date();
    twoWeeksAgo.setDate(twoWeeksAgo.getDate() - 14);
    const readDays = days
      .filter(
        (d) =>
          (d.minutes > 0 || d.pages > 0 || d.sessions > 0 || d.notes > 0) &&
          d.date >= localDateString(twoWeeksAgo),
      )
      .map((d) => d.date);

    writeSnapshot({
      signedIn: true,
      savedOn: today,
      streak: stats?.current_streak ?? 0,
      longestStreak: stats?.longest_streak ?? 0,
      lastReadDate: last?.date ?? null,
      todayMinutes: days.find((d) => d.date === today)?.minutes ?? 0,
      dailyMinutes: goal?.daily_minutes ?? stats?.goal_minutes ?? null,
      year,
      booksThisYear: progress?.finished.length ?? 0,
      booksTarget: goal?.books_target ?? null,
      goalStatus: g?.status ?? null,
      expectedByNow: g ? g.expected : null,
      finishedAllTime: finished.count ?? 0,
      readDays,
      currentBook: current
        ? {
            id: current.id,
            title: current.title,
            author: current.author,
            pages: current.pages,
            page,
          }
        : null,
    });
    writeWidgetStatus({ savedAt: new Date().toISOString() });
    return await redrawWidgets();
  } catch (e) {
    const error = (e as Error).message;
    console.warn("Widgets couldn't update:", error);
    writeWidgetStatus({ error });
    return { placed: 0, error };
  }
}

/** Redraws every Archive widget on the home screen from the saved snapshot */
export async function redrawWidgets(): Promise<{
  placed: number;
  error: string | null;
}> {
  if (!(await widgetsAvailable())) return { placed: 0, error: null };
  try {
    // Loaded only on Android, where the widget library exists
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requestWidgetUpdate } =
      require("react-native-android-widget") as typeof import("react-native-android-widget");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { renderArchiveWidget } =
      require("@/widgets/ReadingWidgets") as typeof import("@/widgets/ReadingWidgets");
    let missing = 0;
    let drawn = 0;
    await Promise.all(
      WIDGET_NAMES.map((name) =>
        requestWidgetUpdate({
          widgetName: name,
          renderWidget: (info) => {
            drawn++;
            return renderArchiveWidget(name, info);
          },
          widgetNotFound: () => {
            missing++; // not on the home screen: nothing to do
          },
        }),
      ),
    );
    writeWidgetStatus({
      placed: drawn,
      drawnAt: drawn ? new Date().toISOString() : undefined,
      error: null,
    });
    void missing;
    return { placed: drawn, error: null };
  } catch (e) {
    const error = (e as Error).message;
    writeWidgetStatus({ error });
    return { placed: 0, error };
  }
}

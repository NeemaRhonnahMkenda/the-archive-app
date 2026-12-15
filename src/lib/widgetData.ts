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
} from "@/widgets/snapshot";
import { Platform } from "react-native";

// ============================================================
// Saving fresh numbers from the app
// ============================================================

/** Loads your latest numbers, saves them for the widgets and redraws any widgets on the home screen */
export async function syncWidgets(userId: string | null) {
  if (Platform.OS !== "android") return;
  if (!userId) {
    writeSnapshot(EMPTY_SNAPSHOT);
    return redrawWidgets();
  }
  try {
    const today = localDateString();
    const year = Number(today.slice(0, 4));
    const [stats, goals, progress, finished] = await Promise.all([
      fetchReadingStats(today).catch(() => null),
      loadGoals(userId).catch(() => []),
      loadProgress(year).catch(() => null),
      supabase
        .from("books")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("status", "finished"),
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
    });
    await redrawWidgets();
  } catch (e) {
    console.warn("Widgets couldn't update:", (e as Error).message);
  }
}

/** Redraws every Archive widget on the home screen from the saved snapshot */
export async function redrawWidgets() {
  if (!widgetsAvailable()) return;
  try {
    // Loaded only on Android, where the widget library exists
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requestWidgetUpdate } =
      require("react-native-android-widget") as typeof import("react-native-android-widget");
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { renderArchiveWidget } =
      require("@/widgets/ReadingWidgets") as typeof import("@/widgets/ReadingWidgets");
    await Promise.all(
      WIDGET_NAMES.map((name) =>
        requestWidgetUpdate({
          widgetName: name,
          renderWidget: (info) => renderArchiveWidget(name, info),
          widgetNotFound: () => {}, // not on the home screen: nothing to do
        }),
      ),
    );
  } catch {
    // widget library not in this build (e.g. Expo Go)
  }
}

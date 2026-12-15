// src/widgets/snapshot.ts
// The numbers the home-screen widgets show, saved on the phone by the app
// (see lib/widgetData.ts), and how they read today. Kept free of database code
// so widgets can draw quickly even when the app is closed.

import { Platform } from "react-native";

let probe: Promise<boolean> | null = null;
/**
 * Whether this build can draw widgets: asks the widget library's native part directly.
 * True in an installed build with widgets; false on iPhone, the web and Expo Go.
 */
export function widgetsAvailable(): Promise<boolean> {
  if (Platform.OS !== "android") return Promise.resolve(false);
  if (!probe) {
    probe = (async () => {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { getWidgetInfo } =
          require("react-native-android-widget") as typeof import("react-native-android-widget");
        await getWidgetInfo("StreakWidget");
        return true;
      } catch {
        return false;
      }
    })();
  }
  return probe;
}

const localDateString = (date = new Date()) => {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
};

export const WIDGET_NAMES = [
  "StreakWidget",
  "GoalWidget",
  "ReadingWidget",
] as const;
export type WidgetName = (typeof WIDGET_NAMES)[number];

export interface WidgetSnapshot {
  signedIn: boolean;
  savedOn: string; // YYYY-MM-DD the numbers are from
  streak: number;
  longestStreak: number;
  lastReadDate: string | null;
  todayMinutes: number;
  dailyMinutes: number | null;
  year: number;
  booksThisYear: number;
  booksTarget: number | null;
  goalStatus: "ahead" | "on_track" | "behind" | "done" | "not_started" | null;
  expectedByNow: number | null;
  finishedAllTime: number;
}

export const EMPTY_SNAPSHOT: WidgetSnapshot = {
  signedIn: false,
  savedOn: "",
  streak: 0,
  longestStreak: 0,
  lastReadDate: null,
  todayMinutes: 0,
  dailyMinutes: null,
  year: new Date().getFullYear(),
  booksThisYear: 0,
  booksTarget: null,
  goalStatus: null,
  expectedByNow: null,
  finishedAllTime: 0,
};

// ============================================================
// Storage (expo-sqlite's key-value store also works when only the widget is running)
// ============================================================

const KEY = "archive.widget";

type KV = {
  getItemSync(k: string): string | null;
  setItemSync(k: string, v: string): void;
};
function kv(): KV | null {
  if (Platform.OS === "web") {
    const ls = (globalThis as { localStorage?: Storage }).localStorage;
    return ls
      ? {
          getItemSync: (k) => ls.getItem(k),
          setItemSync: (k, v) => ls.setItem(k, v),
        }
      : null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("expo-sqlite/kv-store").default as KV;
  } catch {
    return null;
  }
}

// ---------- What happened last time (shown on the Profile page) ----------

export interface WidgetStatus {
  savedAt: string | null; // when the app last saved fresh numbers
  drawnAt: string | null; // when a widget was last drawn
  placed: number; // Archive widgets on the home screen at the last redraw
  error: string | null;
}
const STATUS_KEY = "archive.widget.status";

export function readWidgetStatus(): WidgetStatus {
  try {
    const raw = kv()?.getItemSync(STATUS_KEY);
    return raw
      ? (JSON.parse(raw) as WidgetStatus)
      : { savedAt: null, drawnAt: null, placed: 0, error: null };
  } catch {
    return { savedAt: null, drawnAt: null, placed: 0, error: null };
  }
}

export function writeWidgetStatus(patch: Partial<WidgetStatus>) {
  try {
    kv()?.setItemSync(
      STATUS_KEY,
      JSON.stringify({ ...readWidgetStatus(), ...patch }),
    );
  } catch {
    // ignore
  }
}

export function readSnapshot(): WidgetSnapshot {
  try {
    const raw = kv()?.getItemSync(KEY);
    return raw
      ? { ...EMPTY_SNAPSHOT, ...(JSON.parse(raw) as Partial<WidgetSnapshot>) }
      : EMPTY_SNAPSHOT;
  } catch {
    return EMPTY_SNAPSHOT;
  }
}

export function writeSnapshot(s: WidgetSnapshot) {
  try {
    kv()?.setItemSync(KEY, JSON.stringify(s));
  } catch {
    // not saved: the widgets keep the last numbers
  }
}

// ============================================================
// What to show today (the snapshot may be from an earlier day)
// ============================================================

const dayDiff = (a: string, b: string) =>
  Math.round(
    (new Date(`${b}T00:00:00`).getTime() -
      new Date(`${a}T00:00:00`).getTime()) /
      86400000,
  );

export function widgetView(s: WidgetSnapshot, today = localDateString()) {
  const sinceRead = s.lastReadDate ? dayDiff(s.lastReadDate, today) : null;
  const readToday = sinceRead === 0;
  // A streak survives until the end of the day after your last reading day
  const streak = sinceRead !== null && sinceRead <= 1 ? s.streak : 0;
  const year = Number(today.slice(0, 4));
  const sameYear = s.year === year;
  const booksThisYear = sameYear ? s.booksThisYear : 0;
  const target = sameYear ? s.booksTarget : null;

  // Pace from the date, so it stays right while the app is closed
  let status = sameYear ? s.goalStatus : null;
  if (target && booksThisYear < target) {
    const start = new Date(year, 0, 1).getTime();
    const end = new Date(year + 1, 0, 1).getTime();
    const expected = (target * (Date.now() - start)) / (end - start);
    const diff = booksThisYear - expected;
    status = diff >= 1 ? "ahead" : diff <= -1 ? "behind" : "on_track";
  } else if (target && booksThisYear >= target) status = "done";

  return {
    signedIn: s.signedIn,
    streak,
    readToday,
    streakAtRisk: streak > 0 && !readToday,
    todayMinutes: s.savedOn === today ? s.todayMinutes : 0,
    dailyMinutes: s.dailyMinutes,
    year,
    booksThisYear,
    target,
    status,
    finishedAllTime: s.finishedAllTime,
  };
}

export type WidgetView = ReturnType<typeof widgetView>;

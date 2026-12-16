// src/lib/reminders.ts
// Phone reminders, kept few and useful: never more than one a day.
//
// What can be sent (each can be turned off):
//   - Daily reading   at your time, on your days, skipped once you've read that day
//   - Weekly check-in your day, early evening: how the week and your goal are going
//   - Slump nudge     once, when you reach your goal's slump-alert days without reading
//   - Monthly recap   the 1st of each month, morning
//   - New year        20 December "plan next year" (if you haven't), 1 January "your goal starts"
//
// How it works: reminders are worked out on the phone for the next 14 days and booked
// as one-off notifications. They're worked out again whenever the app opens or closes,
// so they always use your latest reading (e.g. no "time to read" after you've read).
// No server, no push tokens: nothing leaves the phone.

import {
  fetchReadingStats,
  localDateString,
  type DayStat,
  type ReadingStats,
} from "@/lib/diary";
import {
  computeProgress,
  loadGoals,
  loadProgress,
  type GoalProgress,
  type YearGoal,
} from "@/lib/goals";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

// ============================================================
// Settings (saved on this phone)
// ============================================================

export interface ReminderSettings {
  enabled: boolean;
  daily: { on: boolean; hour: number; minute: number; days: number[] }; // days: 0 = Sunday … 6 = Saturday
  weekly: { on: boolean; weekday: number; hour: number };
  slump: { on: boolean };
  monthly: { on: boolean };
  newYear: { on: boolean };
  /** Shown once on the Goals page; remembered when dismissed */
  promptDismissed: boolean;
}

export const DEFAULT_SETTINGS: ReminderSettings = {
  enabled: false,
  daily: { on: true, hour: 20, minute: 30, days: [0, 1, 2, 3, 4, 5, 6] },
  weekly: { on: true, weekday: 0, hour: 18 },
  slump: { on: true },
  monthly: { on: true },
  newYear: { on: true },
  promptDismissed: false,
};

const KEY = "archive.reminders";
const store = () => (globalThis as { localStorage?: Storage }).localStorage;

export function loadReminderSettings(): ReminderSettings {
  try {
    const raw = store()?.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const s = JSON.parse(raw) as Partial<ReminderSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...s,
      daily: { ...DEFAULT_SETTINGS.daily, ...s.daily },
      weekly: { ...DEFAULT_SETTINGS.weekly, ...s.weekly },
      slump: { ...DEFAULT_SETTINGS.slump, ...s.slump },
      monthly: { ...DEFAULT_SETTINGS.monthly, ...s.monthly },
      newYear: { ...DEFAULT_SETTINGS.newYear, ...s.newYear },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

const listeners = new Set<(s: ReminderSettings) => void>();
export function onReminderSettings(listener: (s: ReminderSettings) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function saveReminderSettings(next: ReminderSettings) {
  try {
    store()?.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage blocked: settings last until the app closes
  }
  listeners.forEach((l) => l(next));
  requestReminderRefresh();
}

// ============================================================
// Permission and the Android channel
// ============================================================

export const supported = Platform.OS === "android" || Platform.OS === "ios";
const CHANNEL = "reminders";

let channelReady = false;
let channelFailed = false; // tried and refused (e.g. in Expo Go): don't try again this session

/**
 * Creates the "Reading reminders" channel on Android (the switch people see in the
 * phone's notification settings). Never throws: if the phone or Expo Go refuses it,
 * reminders use Android's default channel instead.
 */
let channelSetup: Promise<boolean> | null = null;

export function setUpChannel(): Promise<boolean> {
  // Callers at the same moment share one attempt
  if (!channelSetup) channelSetup = createChannel();
  return channelSetup;
}

async function createChannel() {
  if (Platform.OS !== "android") return true;
  if (channelReady) return true;
  if (channelFailed) return false;
  // Android's "default" importance is 3; the constant can be missing in Expo Go
  const importance = Notifications.AndroidImportance?.DEFAULT ?? 3;
  const attempts: Notifications.NotificationChannelInput[] = [
    {
      name: "Reading reminders",
      description: "A daily nudge to read, weekly check-ins and goal updates",
      importance,
    },
    { name: "Reading reminders", importance },
  ];
  let lastError = "";
  for (const config of attempts) {
    try {
      await Notifications.setNotificationChannelAsync(CHANNEL, config);
      channelReady = true;
      return true;
    } catch (e) {
      lastError = (e as Error).message;
    }
  }
  // Expected in Expo Go, which owns the channels; the installed app creates it normally.
  // Reminders still arrive through Android's default channel.
  channelFailed = true;
  if (__DEV__)
    console.log(
      "Reminders are using Android's default channel:",
      lastError.split("\n")[0],
    );
  return false;
}

/** Our channel on Android when it exists, otherwise the phone's default */
const channel = () =>
  Platform.OS === "android" && channelReady ? { channelId: CHANNEL } : {};

export type PermissionState =
  | "granted"
  | "denied"
  | "undetermined"
  | "unsupported";

export async function permissionState(): Promise<PermissionState> {
  if (!supported) return "unsupported";
  const p = await Notifications.getPermissionsAsync();
  if (
    p.granted ||
    p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
  )
    return "granted";
  return p.canAskAgain ? "undetermined" : "denied";
}

/** Asks the phone for permission. Returns true when reminders can be shown. */
export async function askPermission() {
  if (!supported) return false;
  await setUpChannel(); // safe: never throws
  const current = await permissionState();
  if (current === "granted") return true;
  if (current === "denied") return false;
  const res = await Notifications.requestPermissionsAsync({
    ios: { allowAlert: true, allowBadge: false, allowSound: true },
  });
  return res.granted;
}

// ============================================================
// Working out what to send
// ============================================================

export type ReminderKind = "daily" | "weekly" | "slump" | "monthly" | "newYear";

export interface PlannedReminder {
  id: string;
  kind: ReminderKind;
  at: Date;
  title: string;
  body: string;
  url: string; // page to open when tapped
}

export interface ReminderContext {
  today: string; // YYYY-MM-DD
  readToday: boolean;
  streak: number;
  lastReadDate: string | null;
  goal: YearGoal | null;
  progress: GoalProgress | null;
  hasNextYearGoal: boolean;
}

const PRIORITY: Record<ReminderKind, number> = {
  newYear: 5,
  slump: 4,
  monthly: 3,
  weekly: 2,
  daily: 1,
};
const DAYS_AHEAD = 14;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

const at = (date: Date, hour: number, minute = 0) => {
  const d = new Date(date);
  d.setHours(hour, minute, 0, 0);
  return d;
};
const dayKey = (d: Date) => localDateString(d);
const pick = <T>(list: T[], seed: string) =>
  list[[...seed].reduce((n, c) => n + c.charCodeAt(0), 0) % list.length];
const plural = (n: number, one: string, many = `${one}s`) =>
  `${n} ${n === 1 ? one : many}`;

/** The reminders for the next two weeks: at most one a day, the most useful one wins */
export function planReminders(
  s: ReminderSettings,
  ctx: ReminderContext,
  now = new Date(),
): PlannedReminder[] {
  if (!s.enabled) return [];
  const candidates: PlannedReminder[] = [];
  const g = ctx.progress;
  const goal = ctx.goal;
  const start = new Date(`${ctx.today}T00:00:00`);

  for (let i = 0; i < DAYS_AHEAD; i++) {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    const key = dayKey(day);
    const isToday = i === 0;

    // ---------- Daily reading ----------
    // Backs off when reminders aren't working: after 3 days without reading, only every
    // third day (the slump nudge covers the rest). Reading again resets it.
    const sinceRead = ctx.lastReadDate
      ? Math.round(
          (day.getTime() - new Date(`${ctx.lastReadDate}T00:00:00`).getTime()) /
            86400000,
        )
      : 0;
    const backingOff = sinceRead > 3 && sinceRead % 3 !== 0;
    if (
      s.daily.on &&
      s.daily.days.includes(day.getDay()) &&
      !(isToday && ctx.readToday) &&
      !backingOff
    ) {
      const streakLine =
        isToday && ctx.streak >= 2
          ? `Keep your ${ctx.streak}-day streak going.`
          : pick(
              [
                "A few pages before bed? Your book is waiting.",
                "Ten quiet minutes with a book. You've earned it.",
                "Pick up where you left off.",
                "A chapter a day adds up to a lot of books.",
              ],
              key,
            );
      const minutes = goal?.daily_minutes;
      candidates.push({
        id: `daily-${key}`,
        kind: "daily",
        at: at(day, s.daily.hour, s.daily.minute),
        title: minutes ? `Time for your ${minutes} minutes` : "Time to read",
        body: streakLine,
        url: "/diary",
      });
    }

    // ---------- Weekly check-in ----------
    if (s.weekly.on && day.getDay() === s.weekly.weekday && g && goal) {
      const status =
        g.status === "done"
          ? "You've already reached your goal. Anything more is a bonus."
          : g.status === "behind" && goal.books_target
            ? `You're ${plural(Math.ceil(-g.diff), "book")} behind. Your catch-up plan is ready.`
            : g.status === "ahead"
              ? "You're ahead of pace. Lovely work."
              : goal.books_target
                ? `On track: ${g.booksDone} of ${goal.books_target} books.`
                : "See how your week went.";
      candidates.push({
        id: `weekly-${key}`,
        kind: "weekly",
        at: at(day, s.weekly.hour),
        title: "Your reading week",
        body: status,
        url: "/goals",
      });
    } else if (s.weekly.on && day.getDay() === s.weekly.weekday && !goal) {
      candidates.push({
        id: `weekly-${key}`,
        kind: "weekly",
        at: at(day, s.weekly.hour),
        title: "Your reading week",
        body: "See what you read this week, and set a goal for the year.",
        url: "/goals",
      });
    }

    // ---------- Monthly recap ----------
    if (
      s.monthly.on &&
      day.getDate() === 1 &&
      !(day.getMonth() === 0 && s.newYear.on)
    ) {
      const last = MONTHS[(day.getMonth() + 11) % 12];
      candidates.push({
        id: `monthly-${key}`,
        kind: "monthly",
        at: at(day, 10),
        title: `How ${last} went`,
        body: "Your month in books is ready, plus a fresh start for the new one.",
        url: "/goals",
      });
    }

    // ---------- New year ----------
    if (s.newYear.on) {
      if (
        day.getMonth() === 11 &&
        day.getDate() === 20 &&
        !ctx.hasNextYearGoal
      ) {
        candidates.push({
          id: `plan-${key}`,
          kind: "newYear",
          at: at(day, 11),
          title: `Plan your ${day.getFullYear() + 1} reading`,
          body: "Pick a goal and get a plan that fits how fast you read.",
          url: "/goals",
        });
      }
      if (day.getMonth() === 0 && day.getDate() === 1) {
        candidates.push({
          id: `newyear-${key}`,
          kind: "newYear",
          at: at(day, 10),
          title: `Happy ${day.getFullYear()}!`,
          body: ctx.hasNextYearGoal
            ? "Your reading goal starts today. Here's your plan."
            : "A new year of books. Set a goal for it?",
          url: "/goals",
        });
      }
    }
  }

  // ---------- Slump nudge (once) ----------
  if (s.slump.on && goal && ctx.lastReadDate) {
    const due = new Date(`${ctx.lastReadDate}T00:00:00`);
    due.setDate(due.getDate() + goal.slump_days + 1); // the day after the last full day missed
    const diffDays = Math.round((due.getTime() - start.getTime()) / 86400000);
    if (diffDays >= 0 && diffDays < DAYS_AHEAD) {
      candidates.push({
        id: `slump-${dayKey(due)}`,
        kind: "slump",
        at: at(due, s.daily.hour, s.daily.minute),
        title: `It's been ${goal.slump_days} days`,
        body: "Every reader has slumps. A short book or 10 minutes tonight gets you going again.",
        url: "/goals",
      });
    }
  }

  // At most one a day, only in the future
  const byDay = new Map<string, PlannedReminder>();
  for (const c of candidates) {
    if (c.at.getTime() <= now.getTime() + 60_000) continue;
    const k = dayKey(c.at);
    const cur = byDay.get(k);
    if (!cur || PRIORITY[c.kind] > PRIORITY[cur.kind]) byDay.set(k, c);
  }
  return [...byDay.values()].sort((a, b) => a.at.getTime() - b.at.getTime());
}

// ============================================================
// Booking them on the phone
// ============================================================

export async function loadReminderContext(
  userId: string,
): Promise<ReminderContext> {
  const today = localDateString();
  const year = Number(today.slice(0, 4));
  const [stats, goals] = await Promise.all([
    fetchReadingStats(today).catch(() => null as ReadingStats | null),
    loadGoals(userId).catch(() => [] as YearGoal[]),
  ]);
  const goal = goals.find((x) => x.year === year) ?? null;
  const progress = goal
    ? await loadProgress(year)
        .then((p) => computeProgress(goal, p, today))
        .catch(() => null)
    : null;

  const days = stats?.days ?? [];
  const last = days
    .filter(
      (d) => d.minutes > 0 || d.pages > 0 || d.sessions > 0 || d.notes > 0,
    )
    .reduce<DayStat | null>(
      (best, d) => (!best || d.date > best.date ? d : best),
      null,
    );
  return {
    today,
    readToday: !!stats?.read_today,
    streak: stats?.current_streak ?? 0,
    lastReadDate: last?.date ?? null,
    goal,
    progress,
    hasNextYearGoal: goals.some((x) => x.year === year + 1),
  };
}

/** Cancels the reading reminders booked here, but not family ones (read-alongs, loans: ids start with "family-") */
async function cancelReadingReminders() {
  const booked = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    booked
      .filter((n) => !n.identifier.startsWith("family-"))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

let running: Promise<void> | null = null;
let currentUser: string | null = null;

/** Cancels what's booked and books the next two weeks again */
export async function rescheduleReminders(userId: string | null = currentUser) {
  if (!supported) return;
  currentUser = userId;
  if (running) return running;
  running = (async () => {
    try {
      const settings = loadReminderSettings();
      if (
        !userId ||
        !settings.enabled ||
        (await permissionState()) !== "granted"
      ) {
        await cancelReadingReminders();
        return;
      }
      await setUpChannel();
      const plan = planReminders(settings, await loadReminderContext(userId));
      await cancelReadingReminders();
      for (const r of plan) {
        await Notifications.scheduleNotificationAsync({
          identifier: r.id,
          content: {
            title: r.title,
            body: r.body,
            data: { url: r.url, kind: r.kind },
            sound: true,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: r.at,
            ...channel(),
          },
        });
      }
    } catch (e) {
      console.warn("Reminders couldn't be booked:", (e as Error).message);
    } finally {
      running = null;
    }
  })();
  return running;
}

let refreshTimer: ReturnType<typeof setTimeout> | null = null;
/** Ask for a fresh booking soon (several changes in a row become one) */
export function requestReminderRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    rescheduleReminders();
  }, 1500);
}

/** What's booked, for the "Coming up" list */
export async function upcomingReminders() {
  if (!supported) return [];
  const list = await Notifications.getAllScheduledNotificationsAsync();
  return list
    .map((n) => {
      const t = n.trigger as { value?: number; date?: number | string } | null;
      const when = t?.value ?? (t?.date ? new Date(t.date).getTime() : null);
      return {
        id: n.identifier,
        title: n.content.title ?? "",
        body: n.content.body ?? "",
        at: when ? new Date(when) : null,
      };
    })
    .filter((n) => n.at)
    .sort((a, b) => a.at!.getTime() - b.at!.getTime());
}

export async function sendTestReminder() {
  await setUpChannel();
  return Notifications.scheduleNotificationAsync({
    content: {
      title: "Reminders are on",
      body: "This is how your reading reminders will look. Happy reading!",
      data: { url: "/profile" },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds: 3,
      ...channel(),
    },
  });
}

// ============================================================
// Labels
// ============================================================

export const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];
export const WEEKDAY_SHORT = ["S", "M", "T", "W", "T", "F", "S"];

export function formatTime(hour: number, minute: number) {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function describeDays(days: number[]) {
  const s = [...days].sort();
  if (s.length === 7) return "Every day";
  if (s.join() === "1,2,3,4,5") return "Weekdays";
  if (s.join() === "0,6") return "Weekends";
  if (!s.length) return "No days";
  return s.map((d) => WEEKDAYS[d].slice(0, 3)).join(", ");
}

export function formatWhen(d: Date, now = new Date()) {
  const days = Math.round(
    (at(d, 0).getTime() - at(now, 0).getTime()) / 86400000,
  );
  const time = d.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Tomorrow, ${time}`;
  if (days < 7) return `${WEEKDAYS[d.getDay()]}, ${time}`;
  return `${d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" })}, ${time}`;
}

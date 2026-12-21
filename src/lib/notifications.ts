// src/lib/notifications.ts
// Your notifications inbox (supabase/notifications.sql): loading, the unread count for the bell,
// marking as read and deleting. One shared store, so the bell and the Notifications page agree.
// Updates live through Supabase Realtime, and also refreshes when the app comes back to the front.

import { AppState } from "react-native";

import type { FamIconName } from "@/components/family/fun/icons";
import { supabase } from "@/lib/supabase";

export type NotificationKind =
  | "cheer"
  | "recommendation"
  | "loan_request"
  | "loan_update"
  | "lent"
  | "club"
  | "readalong"
  | "badge"
  | "system";

export interface AppNotification {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  url: string | null;
  actor_id: string | null;
  created_at: string;
  read_at: string | null;
}

/** How each kind looks in the list */
export const KIND_STYLE: Record<
  NotificationKind,
  { icon: FamIconName; color: string; tint: string; label: string }
> = {
  cheer: { icon: "star", color: "#b0852f", tint: "#fbf3df", label: "Cheer" },
  recommendation: {
    icon: "envelope",
    color: "#6c5c85",
    tint: "#f1edf6",
    label: "Recommendation",
  },
  loan_request: {
    icon: "swap",
    color: "#5f7a62",
    tint: "#eef3ee",
    label: "Borrow request",
  },
  loan_update: {
    icon: "swap",
    color: "#5f7a62",
    tint: "#eef3ee",
    label: "Lending",
  },
  lent: { icon: "book", color: "#5f7a62", tint: "#eef3ee", label: "Lending" },
  club: {
    icon: "books",
    color: "#6c5c85",
    tint: "#f1edf6",
    label: "Book club",
  },
  readalong: {
    icon: "moon",
    color: "#334155",
    tint: "#e9edf3",
    label: "Read-along",
  },
  badge: { icon: "trophy", color: "#b0852f", tint: "#fbf3df", label: "Badge" },
  system: {
    icon: "bell",
    color: "#334155",
    tint: "#e9edf3",
    label: "The Archive",
  },
};

// Pages a notification may open (anything else just marks it read)
const ALLOWED = new Set([
  "/family",
  "/library",
  "/diary",
  "/goals",
  "/reading",
  "/wishlist",
  "/profile",
]);
export const safeUrl = (url: string | null) =>
  url && ALLOWED.has(url) ? url : null;

// ============================================================
// Where on the Family page a notification is about
// ============================================================

/** Sections of the Family page a notification can jump to */
export type FamilyFocus =
  | "recs"
  | "lending"
  | "cheers"
  | "club"
  | "readalong"
  | "badges";

/** Which tab each section is on */
export const FOCUS_TAB: Record<FamilyFocus, "share" | "together"> = {
  recs: "share",
  lending: "share",
  cheers: "together",
  club: "together",
  readalong: "together",
  badges: "together",
};

const KIND_FOCUS: Partial<Record<string, FamilyFocus>> = {
  recommendation: "recs",
  loan_request: "lending",
  loan_update: "lending",
  lent: "lending",
  cheer: "cheers",
  club: "club",
  readalong: "readalong",
  badge: "badges",
};

export const isFamilyFocus = (v: unknown): v is FamilyFocus =>
  typeof v === "string" && v in FOCUS_TAB;

/**
 * Where tapping a notification goes: the page, plus (for Family) which section to scroll to.
 * Works from the notification's kind, so older notifications that only say "/family" go to the
 * right place too. `n` makes tapping the same one twice jump again.
 */
export function notificationTarget(
  kind: string | null | undefined,
  url: string | null | undefined,
): { path: string; params?: { focus: FamilyFocus; n: string } } | null {
  const path = safeUrl(url ?? null);
  if (!path) return null;
  const focus = path === "/family" && kind ? KIND_FOCUS[kind] : undefined;
  return focus ? { path, params: { focus, n: String(Date.now()) } } : { path };
}

const isMissing = (message?: string) =>
  !!message &&
  /notifications/.test(message) &&
  /does not exist|schema cache/i.test(message);

// ============================================================
// Shared store
// ============================================================

interface State {
  items: AppNotification[] | null; // null until first load
  unread: number;
  error: string;
  available: boolean; // false until notifications.sql is run
}

let state: State = { items: null, unread: 0, error: "", available: true };
const listeners = new Set<(s: State) => void>();
const emit = () => listeners.forEach((fn) => fn(state));
const set = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  emit();
};

export const getNotificationState = () => state;

export function onNotifications(fn: (s: State) => void) {
  listeners.add(fn);
  fn(state);
  startWatching();
  return () => {
    listeners.delete(fn);
    if (!listeners.size) stopWatching();
  };
}

const LIMIT = 100;

export async function refreshNotifications() {
  const { data, error } = await supabase
    .from("notifications")
    .select("id, kind, title, body, url, actor_id, created_at, read_at")
    .order("created_at", { ascending: false })
    .limit(LIMIT);
  if (error) {
    if (isMissing(error.message))
      return set({ items: [], unread: 0, available: false });
    console.warn("Notifications failed:", error.message);
    return set({
      error: "Notifications couldn't load. Pull down to try again.",
      items: state.items ?? [],
    });
  }
  const items = (data ?? []) as AppNotification[];
  set({
    items,
    unread: items.filter((n) => !n.read_at).length,
    error: "",
    available: true,
  });
}

// ============================================================
// Actions (optimistic: the screen updates first, then the database)
// ============================================================

export async function markRead(ids: string[]) {
  if (!ids.length || !state.items) return;
  const now = new Date().toISOString();
  const previous = state.items;
  const items = previous.map((n) =>
    ids.includes(n.id) && !n.read_at ? { ...n, read_at: now } : n,
  );
  set({ items, unread: items.filter((n) => !n.read_at).length });
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: now })
    .in("id", ids);
  if (error) {
    console.warn("Mark read failed:", error.message);
    set({ items: previous, unread: previous.filter((n) => !n.read_at).length });
  }
}

export async function markAllRead() {
  const ids = (state.items ?? []).filter((n) => !n.read_at).map((n) => n.id);
  if (!ids.length) return;
  const now = new Date().toISOString();
  const previous = state.items ?? [];
  set({
    items: previous.map((n) => (n.read_at ? n : { ...n, read_at: now })),
    unread: 0,
  });
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: now })
    .is("read_at", null);
  if (error) {
    console.warn("Mark all read failed:", error.message);
    set({ items: previous, unread: ids.length });
  }
}

export async function deleteNotification(id: string) {
  const previous = state.items ?? [];
  const items = previous.filter((n) => n.id !== id);
  set({ items, unread: items.filter((n) => !n.read_at).length });
  const { error } = await supabase.from("notifications").delete().eq("id", id);
  if (error) {
    console.warn("Delete failed:", error.message);
    set({ items: previous, unread: previous.filter((n) => !n.read_at).length });
    throw new Error("That notification couldn't be removed.");
  }
}

export async function clearRead() {
  const previous = state.items ?? [];
  const items = previous.filter((n) => !n.read_at);
  if (items.length === previous.length) return;
  set({ items });
  const { error } = await supabase
    .from("notifications")
    .delete()
    .not("read_at", "is", null);
  if (error) {
    console.warn("Clear failed:", error.message);
    set({ items: previous });
    throw new Error("Read notifications couldn't be cleared.");
  }
}

// ============================================================
// Watching for new ones: Realtime, app coming to the front, and every 2 minutes
// ============================================================

let channel: ReturnType<typeof supabase.channel> | null = null;
let appSub: { remove: () => void } | null = null;
let timer: ReturnType<typeof setInterval> | null = null;

async function startWatching() {
  if (timer) return;
  refreshNotifications();
  timer = setInterval(() => {
    if (AppState.currentState === "active") refreshNotifications();
  }, 120_000);
  appSub = AppState.addEventListener("change", (s) => {
    if (s === "active") refreshNotifications();
  });
  const { data } = await supabase.auth.getSession();
  const uid = data.session?.user.id;
  if (!uid || channel || !timer) return;
  channel = supabase
    .channel(`notifications:${uid}`)
    .on(
      "postgres_changes",
      {
        event: "INSERT",
        schema: "public",
        table: "notifications",
        filter: `user_id=eq.${uid}`,
      },
      () => refreshNotifications(),
    )
    .subscribe();
}

function stopWatching() {
  if (timer) clearInterval(timer);
  timer = null;
  appSub?.remove();
  appSub = null;
  if (channel) supabase.removeChannel(channel);
  channel = null;
}

/** Signing out: forget everything */
export function resetNotifications() {
  stopWatching();
  state = { items: null, unread: 0, error: "", available: true };
  emit();
}

// ============================================================

export function timeAgo(iso: string, now = Date.now()) {
  const mins = Math.round((now - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return days === 1 ? "Yesterday" : `${days} days ago`;
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
  });
}

export function dayGroup(iso: string, now = new Date()) {
  const d = new Date(iso);
  const start = (x: Date) =>
    new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((start(now) - start(d)) / 86_400_000);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff < 7) return "This week";
  return "Earlier";
}

// src/components/family/FamilyHost.tsx
// Runs quietly in the background (mounted once in app/_layout.tsx) for family features:
//   - registers this phone for family push notifications (cheers, recommendations,
//     borrow requests, new book clubs and read-alongs), when push is set up
//   - books local reminders on this phone: 15 minutes before a read-along night,
//     and when a borrowed book is due back (or, for the owner, a day after)
//   - shows a notification for a cheer if one arrived while push wasn't available
// Draws nothing.

import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";

import { loadOverview, onFamilyChange, registerPushToken, type Overview } from "@/lib/familyFun";
import { permissionState, supported } from "@/lib/reminders";
import { supabase } from "@/lib/supabase";

const PREFIX = "family-";
const CHANNEL = "family";
const SHOWN_KEY = "archive.family.cheersShown";

const store = () => (globalThis as { localStorage?: Storage }).localStorage;

let channelReady: Promise<boolean> | null = null;
function setUpChannel() {
  if (Platform.OS !== "android") return Promise.resolve(true);
  channelReady ??= Notifications.setNotificationChannelAsync(CHANNEL, {
    name: "Family",
    description: "Cheers, recommendations, book club and read-along nights",
    importance: Notifications.AndroidImportance?.DEFAULT ?? 3,
  })
    .then(() => true)
    .catch(() => false); // Expo Go: falls back to the default channel
  return channelReady;
}

async function trigger(date: Date) {
  const ok = await setUpChannel();
  return {
    type: Notifications.SchedulableTriggerInputTypes.DATE,
    date,
    ...(Platform.OS === "android" && ok ? { channelId: CHANNEL } : {}),
  } as const;
}

// ------------------------------------------------------------
// Push token (needs Firebase set up for Android builds; quietly skipped otherwise)
// ------------------------------------------------------------

let registered = false;
async function registerPush() {
  if (registered || Platform.OS === "web") return;
  try {
    if ((await permissionState()) !== "granted") return;
    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) return;
    await setUpChannel();
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await registerPushToken(data, Platform.OS === "ios" ? "ios" : "android");
    registered = true;
  } catch (e) {
    // Usually "Firebase isn't set up" on Android or Expo Go: in-app and local reminders still work
    if (__DEV__) console.log("Family push not available:", (e as Error).message.split("\n")[0]);
    registered = true; // don't retry every time the app opens
  }
}

// ------------------------------------------------------------
// Local reminders
// ------------------------------------------------------------

/** 9am on a date, or a few days either side of it */
function at(date: string, hour: number, dayOffset = 0) {
  const d = new Date(`${date}T00:00:00`);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return d;
}

async function reschedule(ov: Overview, userId: string, names: Map<string, string>) {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.identifier.startsWith(PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
  const now = Date.now();
  // kind says where tapping it goes on the Family page (read-along section, lending section)
  const plan: { id: string; when: Date; title: string; body: string; kind: string }[] = [];

  // Read-along nights you haven't said no to
  for (const r of ov.readalongs) {
    if (r.rsvps[userId] === false) continue;
    const start = new Date(r.starts_at);
    plan.push({
      id: `${PREFIX}ra-${r.id}`,
      when: new Date(start.getTime() - 15 * 60_000),
      kind: "readalong",
      title: "Read-along in 15 minutes",
      body: `"${r.title}" starts soon. Grab your book!`,
    });
  }

  // Borrowed books coming due (you), or not back yet (the owner)
  for (const l of ov.loans) {
    if (l.status !== "lent" || !l.due_on) continue;
    if (l.borrower_id === userId) {
      const owner = names.get(l.owner_id) ?? "your family";
      plan.push({
        id: `${PREFIX}due2-${l.id}`,
        when: at(l.due_on, 9, -2),
        kind: "loan_update",
        title: "Book due back soon",
        body: `"${l.book.title}" is due back to ${owner} in 2 days.`,
      });
      plan.push({
        id: `${PREFIX}due-${l.id}`,
        when: at(l.due_on, 9),
        kind: "loan_update",
        title: "Book due back today",
        body: `Time to return "${l.book.title}" to ${owner}, or ask for more time.`,
      });
    } else if (l.owner_id === userId) {
      plan.push({
        id: `${PREFIX}back-${l.id}`,
        when: at(l.due_on, 9, 1),
        kind: "loan_update",
        title: "Is your book back?",
        body: `"${l.book.title}" was due back yesterday. Mark it returned on the Family page.`,
      });
    }
  }

  for (const p of plan) {
    if (p.when.getTime() <= now) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: p.id,
      content: { title: p.title, body: p.body, data: { url: "/family", kind: p.kind }, sound: true },
      trigger: await trigger(p.when),
    });
  }

  // Cheers that arrived without a push: show each one once
  let shown: string[] = [];
  try {
    shown = JSON.parse(store()?.getItem(SHOWN_KEY) ?? "[]");
  } catch {
    shown = [];
  }
  const fresh = ov.cheers_in.filter((c) => !c.seen && !shown.includes(c.id));
  for (const c of fresh.slice(0, 3)) {
    const who = names.get(c.from_user) ?? "Someone in your family";
    await Notifications.scheduleNotificationAsync({
      identifier: `${PREFIX}cheer-${c.id}`,
      content: {
        title: c.kind === "clap" ? `${who} cheered you on` : `${who} says keep going!`,
        body: "Open the Family page to cheer them back.",
        data: { url: "/family", kind: "cheer" },
      },
      trigger: null,
    });
  }
  if (fresh.length) {
    try {
      store()?.setItem(SHOWN_KEY, JSON.stringify([...shown, ...fresh.map((c) => c.id)].slice(-100)));
    } catch {
      // fine: worst case a cheer shows twice
    }
  }
}

// ------------------------------------------------------------

export default function FamilyHost({ userId }: { userId: string | null }) {
  const busy = useRef(false);

  useEffect(() => {
    if (!supported || !userId) return;
    let alive = true;

    const run = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        registerPush();
        if ((await permissionState()) !== "granted") return;
        const ov = await loadOverview();
        if (!alive || !ov) return;
        // Names for the reminder text come from the profiles the page already loaded
        const names = new Map<string, string>();
        const { data } = await supabase.rpc("family_member_profiles", { fid: ov.family_id });
        for (const m of (data ?? []) as { user_id: string; username: string | null; display_name: string }[])
          names.set(m.user_id, m.username ? `@${m.username}` : m.display_name);
        await reschedule(ov, userId, names);
      } catch (e) {
        if (__DEV__) console.log("Family reminders skipped:", (e as Error).message);
      } finally {
        busy.current = false;
      }
    };

    run();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") run();
    });
    const off = onFamilyChange(run);
    return () => {
      alive = false;
      sub.remove();
      off();
    };
  }, [userId]);

  return null;
}
// src/components/notifications/ReminderHost.tsx
// Runs quietly in the background of the app (mounted once in app/_layout.tsx):
//   - books the next two weeks of reminders when you sign in, open or leave the app,
//     finish a book or change a goal, so they always fit what you've just done
//   - tapping a reminder opens the right page (Diary or Goals)
//   - shows reminders as a banner if one arrives while the app is open
// Draws nothing.

import { onGoalChange } from "@/lib/goals";
import { onLibraryChange } from "@/lib/library";
import { requestReminderRefresh, rescheduleReminders, setUpChannel, supported } from "@/lib/reminders";
import * as Notifications from "expo-notifications";
import { router, type Href } from "expo-router";
import { useEffect } from "react";
import { AppState, Platform } from "react-native";

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
}

const ALLOWED = new Set(["/diary", "/goals", "/reading", "/library", "/profile", "/family"]);

function openFrom(response: Notifications.NotificationResponse | null) {
  const url = response?.notification.request.content.data?.url;
  if (typeof url === "string" && ALLOWED.has(url)) {
    // Let the app finish starting before moving
    setTimeout(() => router.push(url as Href), 300);
  }
}

export default function ReminderHost({ userId }: { userId: string | null }) {
  // Book reminders for whoever is signed in (or clear them after signing out)
  useEffect(() => {
    if (!supported) return;
    setUpChannel().catch(() => {});
    rescheduleReminders(userId);
  }, [userId]);

  // Opening the app, and leaving it (so a session you just logged cancels tonight's nudge)
  useEffect(() => {
    if (!supported || !userId) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active" || state === "background") rescheduleReminders(userId);
    });
    return () => sub.remove();
  }, [userId]);

  // Finishing a book or changing a goal changes what's worth saying
  useEffect(() => onGoalChange(requestReminderRefresh), []);
  useEffect(() => onLibraryChange(requestReminderRefresh), []);

  // Tapping a reminder
  useEffect(() => {
    if (!supported || Platform.OS === "web") return;
    // The app was closed and a reminder opened it
    openFrom(Notifications.getLastNotificationResponse());
    Notifications.clearLastNotificationResponse();
    // The app was already running
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      openFrom(r);
      Notifications.clearLastNotificationResponse();
    });
    return () => sub.remove();
  }, []);

  return null;
}
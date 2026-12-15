// src/components/widgets/WidgetHost.tsx
// Keeps the home-screen widgets current (Android). Mounted once in app/_layout.tsx.
// Saves fresh numbers for the widgets when you sign in or out, open or leave the app,
// finish a book or change a goal. Draws nothing.

import { onGoalChange } from "@/lib/goals";
import { onLibraryChange } from "@/lib/library";
import { syncWidgets } from "@/lib/widgetData";
import { useEffect, useRef } from "react";
import { AppState, Platform } from "react-native";

export default function WidgetHost({ userId }: { userId: string | null }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const soon = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => syncWidgets(userId), 1200);
    };

    syncWidgets(userId);
    const appState = AppState.addEventListener("change", (s) => {
      if (s === "active" || s === "background") syncWidgets(userId);
    });
    const offGoal = onGoalChange(soon);
    const offLibrary = onLibraryChange(soon);
    return () => {
      appState.remove();
      offGoal();
      offLibrary();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [userId]);

  return null;
}
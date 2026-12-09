// src/components/add/PendingBooksRunner.tsx
// Works in the background while the app is open: retries books saved for later
// when they're due (every minute it checks), and straight away when you come back
// to the app. Shows a short message when one makes it into your library.

import Toast, { type ToastState } from "@/components/book/Toast";
import { emitLibraryChange } from "@/lib/library";
import { processPending, setPendingUser } from "@/lib/pendingBooks";
import { supabase } from "@/lib/supabase";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";

const CHECK_EVERY_MS = 60_000;
const FOREGROUND_GAP_MS = 60_000; // coming back to the app retries everything, at most once a minute

export default function PendingBooksRunner() {
  const [userId, setUserId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState>(null);
  const lastForce = useRef(0);

  // Follow who's signed in
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setUserId(data.session?.user.id ?? null));
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => setPendingUser(userId), [userId]);

  const run = useCallback(
    async (force = false) => {
      if (!userId) return;
      const { added } = await processPending(userId, { force });
      if (!added.length) return;
      emitLibraryChange();
      setToast({
        type: "success",
        message: added.length === 1 ? `“${added[0].title}” is in your library now.` : `${added.length} saved books are in your library now.`,
        key: Date.now(),
      });
    },
    [userId]
  );

  // On sign-in, every minute, and whenever the app comes back to the screen
  useEffect(() => {
    if (!userId) return;
    run();
    const timer = setInterval(() => run(), CHECK_EVERY_MS);
    const sub = AppState.addEventListener("change", (state) => {
      if (state !== "active") return;
      const now = Date.now();
      const force = now - lastForce.current > FOREGROUND_GAP_MS;
      if (force) lastForce.current = now;
      run(force);
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [userId, run]);

  return <Toast toast={toast} onClose={() => setToast(null)} />;
}
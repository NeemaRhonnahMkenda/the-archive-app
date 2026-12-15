// src/components/goals/ReminderPrompt.tsx
// A one-time invitation on the Goals page: "Want a nudge to stay on track?"
// Hidden once reminders are on, or after "Not now". Settings live on the Profile page.

import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
    askPermission,
    loadReminderSettings,
    onReminderSettings,
    permissionState,
    saveReminderSettings,
    supported,
} from "@/lib/reminders";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

export default function ReminderPrompt({ dailyMinutes }: { dailyMinutes: number | null }) {
  const [s, setS] = useState(loadReminderSettings);
  const [granted, setGranted] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => onReminderSettings(setS), []);
  useEffect(() => {
    if (supported) permissionState().then((p) => setGranted(p === "granted"));
  }, []);

  if (!supported || granted === null) return null;
  if (done) {
    return (
      <View style={[styles.card, styles.ok]}>
        <Text style={styles.okText}>✓ Reminders are on. Change them any time on your Profile page.</Text>
      </View>
    );
  }
  if ((s.enabled && granted) || s.promptDismissed) return null;

  async function turnOn() {
    setBusy(true);
    const ok = await askPermission();
    setBusy(false);
    if (ok) {
      saveReminderSettings({ ...loadReminderSettings(), enabled: true });
      setDone(true);
    } else {
      saveReminderSettings({ ...loadReminderSettings(), promptDismissed: true });
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Want a nudge to stay on track?</Text>
      <Text style={styles.body}>
        {dailyMinutes ? `A reminder for your ${dailyMinutes} minutes, ` : "A reminder to read, "}a weekly check-in on this goal, and a heads-up if you hit a
        slump. Never more than one a day.
      </Text>
      <View style={styles.row}>
        <Pressable onPress={turnOn} disabled={busy} style={({ pressed }) => [styles.btnDark, (pressed || busy) && { opacity: 0.85 }]} accessibilityRole="button">
          {busy && <ActivityIndicator size="small" color={tc(colors.cream)} />}
          <Text style={styles.btnDarkText}>Turn on reminders</Text>
        </Pressable>
        <Pressable
          onPress={() => saveReminderSettings({ ...loadReminderSettings(), promptDismissed: true })}
          style={({ pressed }) => [styles.btnGhost, pressed && { opacity: 0.7 }]}
          accessibilityRole="button"
        >
          <Text style={styles.btnGhostText}>Not now</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: { borderRadius: 24, padding: 18, backgroundColor: colors.lilacSoft, borderWidth: 1, borderColor: "rgba(154,134,185,0.3)" },
  ok: { backgroundColor: colors.sageSoft, borderColor: "rgba(122,148,124,0.3)" },
  okText: { fontSize: 14, lineHeight: 20, color: colors.sageDark, fontWeight: "600" },
  title: { fontFamily: fonts.serif, fontSize: 19, lineHeight: 25, color: colors.navy },
  body: { marginTop: 4, fontSize: 13.5, lineHeight: 19.5, color: colors.slate600 },
  row: { marginTop: 14, flexDirection: "row", gap: 10 },
  btnDark: { flex: 1, minHeight: 46, borderRadius: 23, backgroundColor: colors.navy, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  btnDarkText: { color: colors.cream, fontSize: 14.5, fontWeight: "600" },
  btnGhost: { minHeight: 46, paddingHorizontal: 18, borderRadius: 23, borderWidth: 1, borderColor: "rgba(15,23,42,0.12)", justifyContent: "center" },
  btnGhostText: { fontSize: 14.5, color: colors.slate600, fontWeight: "600" },
}));
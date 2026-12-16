// src/components/profile/WidgetsCard.tsx
// "Home screen widgets" on the Profile page (Android):
//   - what the widgets are showing right now (your real numbers) and when they last updated
//   - "Refresh widgets now", and any problem in plain words
//   - a live preview of each widget and "Add to home screen"
// In Expo Go widgets can't run, so the card explains that instead.

import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import { showAlert } from "@/lib/dialog";
import { syncWidgets } from "@/lib/widgetData";
import { readSnapshot, readWidgetStatus, widgetsAvailable, widgetView, type WidgetName } from "@/widgets/snapshot";
import { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, View } from "react-native";

const WIDGETS: { name: WidgetName; title: string; hint: string; w: number; h: number }[] = [
  { name: "ReadingWidget", title: "Reading", hint: "Switch between Streak and Goal on the widget, tap Archie for tips, and log or continue your book", w: 320, h: 170 },
  { name: "StreakWidget", title: "Streak", hint: "Archie, your streak, a live message and this week's flames", w: 170, h: 170 },
  { name: "GoalWidget", title: "Goal", hint: "Your goal ring, your pace and a Log reading button", w: 170, h: 170 },
];

const when = (iso: string | null) => {
  if (!iso) return "not yet";
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return `${today ? "today" : d.toLocaleDateString(undefined, { day: "numeric", month: "short" })} at ${d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}`;
};

export default function WidgetsCard({ userId }: { userId: string | null }) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(readWidgetStatus);
  const [view, setView] = useState(() => widgetView(readSnapshot()));

  const refresh = useCallback(async () => {
    setBusy(true);
    const result = await syncWidgets(userId);
    setStatus(readWidgetStatus());
    setView(widgetView(readSnapshot()));
    setBusy(false);
    return result;
  }, [userId]);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    widgetsAvailable().then((ok) => {
      setAvailable(ok);
      if (ok) refresh();
    });
  }, [refresh]);

  if (Platform.OS !== "android" || available === null) return null;

  if (!available) {
    return (
      <View style={styles.card}>
        <Text style={styles.h2}>Home screen widgets</Text>
        <Text style={styles.sub}>
          Your streak, your goal and the books you&apos;ve read, right on your home screen. Widgets work in the installed app (the latest build), not in
          Expo Go.
        </Text>
      </View>
    );
  }

  // Loaded only in a real build, where the widget library is available
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { WidgetPreview, requestPinWidget } = require("react-native-android-widget") as typeof import("react-native-android-widget");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { renderArchiveWidgetLight } = require("@/widgets/ReadingWidgets") as typeof import("@/widgets/ReadingWidgets");

  async function add(name: WidgetName, title: string) {
    const ok = await requestPinWidget({ widgetName: name }).catch(() => false);
    if (!ok) {
      showAlert(
        "Add it from your home screen",
        `Press and hold an empty space on your home screen, tap Widgets, find The Archive and drag the “${title}” widget into place.`,
        [{ text: "Got it" }],
        { icon: "info" }
      );
    } else {
      setTimeout(refresh, 1500); // draw it with your numbers straight away
    }
  }

  async function refreshNow() {
    const r = await refresh();
    if (r.error) showAlert("Widgets couldn't update", r.error, [{ text: "OK" }], { icon: "warning" });
    else if (r.placed === 0)
      showAlert("No widgets on your home screen yet", "Add one below, then it shows your numbers straight away.", [{ text: "OK" }], { icon: "info" });
    else showAlert("Widgets updated", `${r.placed} ${r.placed === 1 ? "widget is" : "widgets are"} showing your latest numbers.`, [{ text: "OK" }], { icon: "success" });
  }

  const summary = view.signedIn
    ? [
        `${view.streak}-day streak${view.readToday ? " (read today)" : ""}`,
        view.target ? `${view.booksThisYear} of ${view.target} books` : `${view.booksThisYear} books this year`,
        `${view.todayMinutes} min today`,
      ].join(" · ")
    : "Not saved yet";

  return (
    <View style={styles.card}>
      <Text style={styles.h2}>Home screen widgets</Text>
      <Text style={styles.sub}>Your real streak, goal and books, kept up to date when you read and every half hour.</Text>

      {/* What the widgets know */}
      <View style={styles.status}>
        <Text style={styles.statusLabel}>Widgets are showing</Text>
        <Text style={styles.statusValue}>{summary}</Text>
        <Text style={styles.statusMeta}>
          Numbers saved {when(status.savedAt)} · last drawn {when(status.drawnAt)}
          {status.placed ? ` · ${status.placed} on your home screen` : ""}
        </Text>
        {!!status.error && <Text style={styles.error}>Last problem: {status.error}</Text>}
        <Pressable onPress={refreshNow} disabled={busy} style={({ pressed }) => [styles.btnOutline, (pressed || busy) && { opacity: 0.7 }]} accessibilityRole="button">
          {busy && <ActivityIndicator size="small" color={tc(colors.sageDark)} />}
          <Text style={styles.btnOutlineText}>{busy ? "Updating…" : "Refresh widgets now"}</Text>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row} style={{ marginHorizontal: -20 }}>
        {WIDGETS.map((w) => (
          <View key={w.name} style={styles.item}>
            <View style={styles.preview}>
              <WidgetPreview renderWidget={() => renderArchiveWidgetLight(w.name, { width: w.w, height: w.h }, view)} width={w.w} height={w.h} />
            </View>
            <Text style={styles.title}>{w.title}</Text>
            <Text style={styles.hint} numberOfLines={2}>
              {w.hint}
            </Text>
            <Pressable
              onPress={() => add(w.name, w.title)}
              style={({ pressed }) => [styles.btn, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
              accessibilityLabel={`Add the ${w.title} widget to your home screen`}
            >
              <Text style={styles.btnText}>Add to home screen</Text>
            </Pressable>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: { borderRadius: 26, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(15,23,42,0.06)", padding: 20 },
  h2: { fontFamily: fonts.serif, fontSize: 24, lineHeight: 30, color: colors.navy },
  sub: { marginTop: 4, fontSize: 14, lineHeight: 20, color: colors.slate500 },
  status: { marginTop: 16, padding: 14, borderRadius: 16, backgroundColor: colors.sageSoft, gap: 4 },
  statusLabel: { fontSize: 11.5, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase", color: colors.sageDark },
  statusValue: { fontSize: 15, fontWeight: "600", lineHeight: 21, color: colors.navy },
  statusMeta: { fontSize: 12.5, lineHeight: 17, color: colors.slate500 },
  error: { marginTop: 4, fontSize: 12.5, lineHeight: 17, color: "#a14e43" },
  row: { gap: 14, paddingHorizontal: 20, paddingTop: 16 },
  item: { width: 320, maxWidth: 320 },
  preview: { alignItems: "flex-start", minHeight: 170, justifyContent: "center" },
  title: { marginTop: 10, fontSize: 15, fontWeight: "700", color: colors.navy },
  hint: { marginTop: 2, fontSize: 12.5, lineHeight: 17, color: colors.slate500 },
  btn: { marginTop: 10, alignSelf: "flex-start", minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors.navy, justifyContent: "center" },
  btnText: { color: colors.cream, fontSize: 13.5, fontWeight: "600" },
  btnOutline: {
    marginTop: 10,
    alignSelf: "flex-start",
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.sage,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  btnOutlineText: { fontSize: 13.5, fontWeight: "600", color: colors.sageDark },
}));
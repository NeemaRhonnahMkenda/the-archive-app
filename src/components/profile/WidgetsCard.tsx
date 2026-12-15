// src/components/profile/WidgetsCard.tsx
// "Home screen widgets" on the Profile page (Android): a live preview of each widget
// with your own numbers, and "Add to home screen" (on launchers that allow it).
// In Expo Go widgets can't run, so the card explains that instead.

import { colors, fonts, themedStyles } from "@/constants/archive";
import { showAlert } from "@/lib/dialog";
import { syncWidgets } from "@/lib/widgetData";
import { readSnapshot, widgetsAvailable, widgetView, type WidgetName } from "@/widgets/snapshot";
import { useEffect, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";

const WIDGETS: { name: WidgetName; title: string; hint: string; w: number; h: number }[] = [
  { name: "ReadingWidget", title: "Reading", hint: "Goal ring, streak, books and today's minutes", w: 300, h: 140 },
  { name: "GoalWidget", title: "Goal", hint: "This year's goal and your pace", w: 150, h: 150 },
  { name: "StreakWidget", title: "Streak", hint: "Your streak and whether you've read today", w: 150, h: 150 },
];

// Checked once: is the widget library's native code in this build?
const available = widgetsAvailable();

export default function WidgetsCard({ userId }: { userId: string | null }) {
  const [, setTick] = useState(0);

  // Fresh numbers for the previews
  useEffect(() => {
    if (!available) return;
    syncWidgets(userId).then(() => setTick((t) => t + 1));
  }, [userId]);

  if (Platform.OS !== "android") return null;

  if (!available) {
    return (
      <View style={styles.card}>
        <Text style={styles.h2}>Home screen widgets</Text>
        <Text style={styles.sub}>
          Your streak, your goal and the books you&apos;ve read, right on your home screen. Widgets work in the installed app (the latest
          build), not in Expo Go.
        </Text>
      </View>
    );
  }

  // Loaded only in a real build, where the widget library is available
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { WidgetPreview, requestPinWidget } = require("react-native-android-widget") as typeof import("react-native-android-widget");
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { renderArchiveWidgetLight } = require("@/widgets/ReadingWidgets") as typeof import("@/widgets/ReadingWidgets");
  const view = widgetView(readSnapshot());

  async function add(name: WidgetName, title: string) {
    const ok = await requestPinWidget({ widgetName: name }).catch(() => false);
    if (!ok) {
      showAlert(
        "Add it from your home screen",
        `Press and hold an empty space on your home screen, tap Widgets, find The Archive and drag the “${title}” widget into place.`,
        [{ text: "Got it" }],
        { icon: "info" }
      );
    }
  }

  return (
    <View style={styles.card}>
      <Text style={styles.h2}>Home screen widgets</Text>
      <Text style={styles.sub}>Keep your streak and goal in sight. They update when you read, and every half hour.</Text>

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
            <Pressable onPress={() => add(w.name, w.title)} style={({ pressed }) => [styles.btn, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel={`Add the ${w.title} widget to your home screen`}>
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
  row: { gap: 14, paddingHorizontal: 20, paddingTop: 16 },
  item: { width: 300, maxWidth: 300 },
  preview: { alignItems: "flex-start", minHeight: 150, justifyContent: "center" },
  title: { marginTop: 10, fontSize: 15, fontWeight: "700", color: colors.navy },
  hint: { marginTop: 2, fontSize: 12.5, lineHeight: 17, color: colors.slate500 },
  btn: { marginTop: 10, alignSelf: "flex-start", minHeight: 40, paddingHorizontal: 16, borderRadius: 20, backgroundColor: colors.navy, justifyContent: "center" },
  btnText: { color: colors.cream, fontSize: 13.5, fontWeight: "600" },
}));
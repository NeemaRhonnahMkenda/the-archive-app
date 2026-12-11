// src/components/book/JourneyStepper.tsx
// Want to read → Reading → Finished, with the track filled up to where you are.
// "Did not finish" lives with the buttons below; while it's on, the journey stops at Reading in a clay colour.

import { bd, bg, colors, tc, themedStyles } from "@/constants/archive";
import { STATUS_OPTIONS, type BookStatus } from "@/lib/book";
import { useEffect } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

const ICONS: Record<BookStatus, string> = {
  want_to_read: "♡",
  reading: "✎",
  finished: "★",
  did_not_finish: "×",
};
const ACTIVE: Record<string, { bg: string; ink: string }> = {
  want_to_read: { bg: colors.lilacMist, ink: colors.navy },
  reading: { bg: colors.sage, ink: "#fff" },
  finished: { bg: colors.navy, ink: colors.cream },
};
export const CLAY = "#b07a6a";

export default function JourneyStepper({
  status,
  saving,
  onChange,
}: {
  status: BookStatus;
  saving: BookStatus | null;
  onChange: (s: BookStatus) => void;
}) {
  const isDnf = status === "did_not_finish";
  const step = isDnf
    ? 1
    : Math.max(
        0,
        STATUS_OPTIONS.findIndex((o) => o.value === status),
      );
  const fill = isDnf ? CLAY : colors.sage;

  // The fill slides to the current step (no dependency list: Reanimated tracks the shared value itself)
  const progress = useSharedValue(step / 2);
  useEffect(() => {
    progress.value = withTiming(step / 2, { duration: 450 });
  }, [step, progress]);
  const trackFill = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  return (
    <View
      style={styles.box}
      accessibilityRole="radiogroup"
      accessibilityLabel="Reading status"
    >
      <View style={styles.row}>
        {/* Track runs between the first and last dot */}
        <View style={styles.trackWrap} pointerEvents="none">
          <View style={styles.track} />
          <Animated.View
            style={[
              styles.track,
              styles.trackFill,
              { backgroundColor: bg(fill) },
              trackFill,
            ]}
          />
        </View>

        {STATUS_OPTIONS.slice(0, 3).map((o, i) => {
          const checked = status === o.value;
          const passed = i < step || (isDnf && i <= 1);
          const pending = saving === o.value;
          const tone = ACTIVE[o.value];
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              disabled={!!saving && !pending}
              style={({ pressed }) => [
                styles.item,
                pressed && { opacity: 0.7 },
                !!saving && !pending && { opacity: 0.6 },
              ]}
              accessibilityRole="radio"
              accessibilityState={{ checked }}
              accessibilityLabel={o.label}
            >
              <View
                style={[
                  styles.dot,
                  checked
                    ? [{ backgroundColor: bg(tone.bg) }, styles.dotActive]
                    : passed
                      ? {
                          backgroundColor: bg(fill),
                          borderColor: bd("#fff"),
                          borderWidth: 3,
                        }
                      : styles.dotIdle,
                ]}
              >
                {pending ? (
                  <ActivityIndicator
                    size="small"
                    color={tc(
                      o.value === "want_to_read" ? colors.navy : "#fff",
                    )}
                  />
                ) : (
                  <Text
                    maxFontSizeMultiplier={1}
                    style={[
                      styles.icon,
                      {
                        color: tc(
                          checked
                            ? tone.ink
                            : passed
                              ? "#fff"
                              : colors.slate400,
                        ),
                      },
                    ]}
                  >
                    {passed && !checked ? "✓" : ICONS[o.value]}
                  </Text>
                )}
              </View>
              <Text
                style={[styles.label, checked && styles.labelActive]}
                numberOfLines={2}
                maxFontSizeMultiplier={1.25}
              >
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const DOT = 38;

const styles = themedStyles(() => ({
  box: {
    borderRadius: 18,
    backgroundColor: colors.cardSoft,
    paddingHorizontal: 8,
    paddingTop: 14,
    paddingBottom: 12,
  },
  row: { flexDirection: "row" },
  trackWrap: {
    position: "absolute",
    left: "16.67%",
    right: "16.67%",
    top: DOT / 2 - 1.5,
    height: 3,
  },
  track: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 3,
    borderRadius: 2,
    backgroundColor: "rgba(15,23,42,0.08)",
  },
  trackFill: { right: undefined },
  item: { flex: 1, alignItems: "center", gap: 8, paddingHorizontal: 2 },
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: DOT / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  dotActive: {
    transform: [{ scale: 1.1 }],
    borderWidth: 3,
    borderColor: "#fff",
    shadowColor: colors.navy,
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  dotIdle: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
  },
  icon: { fontSize: 14, fontWeight: "600" },
  label: {
    fontSize: 12.5,
    lineHeight: 16,
    color: colors.slate500,
    textAlign: "center",
  },
  labelActive: { fontWeight: "700", color: colors.navy },
}));
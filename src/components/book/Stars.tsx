// src/components/book/Stars.tsx
// Quarter-star display, plus the rating strip you tap or drag along (same feel as the website).

import { colors, tc, themedStyles } from "@/constants/archive";
import { RATING_MAX, RATING_STEP, clampRating } from "@/lib/book";
import { useRef, useState } from "react";
import {
  PanResponder,
  Pressable,
  Text,
  View,
  type LayoutChangeEvent,
} from "react-native";
import Svg, { Path } from "react-native-svg";

const STAR =
  "M12 1.6l3.1 6.6 7.2.9-5.3 5 1.4 7.2L12 17.8l-6.4 3.5 1.4-7.2-5.3-5 7.2-.9z";
const GOLD = "#c5a24a";
const EMPTY = "#e2e8f0";

/** One star filled from 0 to 1, left to right */
export function StarIcon({ fill, size = 16 }: { fill: number; size?: number }) {
  const f = Math.max(0, Math.min(1, fill));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} viewBox="0 0 24 24">
        <Path d={STAR} fill={tc(EMPTY)} />
      </Svg>
      {f > 0 && (
        <View
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            bottom: 0,
            width: size * f,
            overflow: "hidden",
          }}
        >
          <Svg width={size} height={size} viewBox="0 0 24 24">
            <Path d={STAR} fill={tc(GOLD)} />
          </Svg>
        </View>
      )}
    </View>
  );
}

export function Stars({
  value,
  size = 16,
  gap = 2,
}: {
  value: number;
  size?: number;
  gap?: number;
}) {
  return (
    <View style={{ flexDirection: "row", gap }} accessible={false}>
      {[1, 2, 3, 4, 5].map((s) => (
        <StarIcon key={s} fill={tc(value - (s - 1))} size={size} />
      ))}
    </View>
  );
}

/**
 * Tap a star, or drag along the strip for quarter and half stars.
 * Tapping the same spot again clears the rating.
 */
export function RatingInput({
  value,
  onChange,
}: {
  value: number;
  onChange: (v: number) => void;
}) {
  const width = useRef(0);
  const start = useRef(0);
  const moved = useRef(false);
  const [preview, setPreview] = useState<number | null>(null);

  // Keep the latest props for the responder (it's created once)
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };

  const fromX = (x: number) => {
    if (!width.current) return 0;
    const raw =
      (Math.max(0, Math.min(width.current, x)) / width.current) * RATING_MAX;
    // Round up, so touching the left edge of a star still gives a quarter
    return Math.max(
      RATING_STEP,
      Math.min(RATING_MAX, Math.ceil(raw / RATING_STEP) * RATING_STEP),
    );
  };

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false, // don't let the page scroll steal the drag
      onPanResponderGrant: (e) => {
        moved.current = false;
        start.current = e.nativeEvent.locationX;
        setPreview(fromX(e.nativeEvent.locationX));
      },
      onPanResponderMove: (e, g) => {
        if (Math.abs(g.dx) > 4) moved.current = true;
        setPreview(fromX(start.current + g.dx));
      },
      onPanResponderRelease: (_e, g) => {
        const next = fromX(start.current + g.dx);
        const { value: current, onChange: change } = latest.current;
        change(!moved.current && next === current ? 0 : next);
        setPreview(null);
      },
      onPanResponderTerminate: () => setPreview(null),
    }),
  ).current;

  const shown = preview ?? value;
  const nudge = (d: number) => onChange(clampRating(value + d));

  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => nudge(-RATING_STEP)}
        disabled={value <= 0}
        style={({ pressed }) => [
          styles.nudge,
          value <= 0 && { opacity: 0.35 },
          pressed && styles.pressed,
        ]}
        accessibilityLabel="Remove a quarter star"
      >
        <Text style={styles.nudgeText} maxFontSizeMultiplier={1}>
          −
        </Text>
      </Pressable>

      <View
        {...responder.panHandlers}
        onLayout={(e: LayoutChangeEvent) =>
          (width.current = e.nativeEvent.layout.width)
        }
        style={styles.strip}
        accessibilityRole="adjustable"
        accessibilityLabel="Your rating"
        accessibilityValue={{
          min: 0,
          max: 5,
          now: value,
          text: value ? `${value} out of 5` : "Not rated",
        }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={(e) =>
          nudge(
            e.nativeEvent.actionName === "increment"
              ? RATING_STEP
              : -RATING_STEP,
          )
        }
      >
        {/* Children ignore touches so locationX is always measured from the strip */}
        <View pointerEvents="none" style={styles.stars}>
          {[1, 2, 3, 4, 5].map((s) => (
            <StarIcon key={s} fill={tc(shown - (s - 1))} size={38} />
          ))}
        </View>
      </View>

      <Pressable
        onPress={() => nudge(RATING_STEP)}
        disabled={value >= RATING_MAX}
        style={({ pressed }) => [
          styles.nudge,
          value >= RATING_MAX && { opacity: 0.35 },
          pressed && styles.pressed,
        ]}
        accessibilityLabel="Add a quarter star"
      >
        <Text style={styles.nudgeText} maxFontSizeMultiplier={1}>
          +
        </Text>
      </Pressable>
    </View>
  );
}

const styles = themedStyles(() => ({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  strip: { flex: 1, height: 52, justifyContent: "center" },
  stars: { flexDirection: "row", justifyContent: "space-between" },
  nudge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  nudgeText: { fontSize: 18, color: colors.slate600, marginTop: -2 },
  pressed: { opacity: 0.6 },
}));
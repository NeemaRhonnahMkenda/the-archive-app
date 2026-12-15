// src/components/goals/ProgressRing.tsx
// A ring that fills as you get closer to a goal. Sage on the way, gold when it's done.

import { tc } from "@/constants/archive";
import { useEffect, type ReactNode } from "react";
import { View } from "react-native";
import Animated, { useAnimatedProps, useSharedValue, withTiming } from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export default function ProgressRing({
  value,
  goal,
  size = 120,
  stroke = 9,
  label,
  marker,
  children,
}: {
  value: number;
  goal: number;
  size?: number;
  stroke?: number;
  /** Read out by screen readers, e.g. "9 of 24 books" */
  label: string;
  /** Where you "should" be by now (0–1), shown as a small tick */
  marker?: number | null;
  children?: ReactNode;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const progress = goal > 0 ? Math.min(value / goal, 1) : 0;
  const done = goal > 0 && value >= goal;
  const p = useSharedValue(0);

  useEffect(() => {
    p.value = withTiming(progress, { duration: 800 });
  }, [progress, p]);

  const props = useAnimatedProps(() => ({ strokeDashoffset: c * (1 - p.value) }));

  // The "where you should be" tick, as a short arc
  const m = marker != null ? Math.min(Math.max(marker, 0), 1) : null;
  const tick = 0.012;

  return (
    <View style={{ width: size, height: size }} accessible accessibilityRole="progressbar" accessibilityLabel={label}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tc("#0f172a")} strokeOpacity={0.07} strokeWidth={stroke} />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={tc(done ? "#c69a3d" : "#7a947c")}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c} ${c}`}
          animatedProps={props}
        />
        {m != null && m > 0 && m < 1 && !done && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={tc("#0f172a")}
            strokeOpacity={0.55}
            strokeWidth={stroke + 4}
            strokeDasharray={`${c * tick} ${c}`}
            strokeDashoffset={-c * (m - tick / 2)}
          />
        )}
      </Svg>
      <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
        {children}
      </View>
    </View>
  );
}
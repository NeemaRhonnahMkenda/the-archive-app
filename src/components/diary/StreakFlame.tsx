// src/components/diary/StreakFlame.tsx
// Gold flame when you've read today, soft grey when not. Breathes gently when lit,
// flickers when your streak is at risk (same as the website).

import { tc } from "@/constants/archive";
import { useEffect, useId } from "react";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";

export default function StreakFlame({
  lit,
  size = 48,
  motion = "none",
}: {
  lit: boolean;
  size?: number;
  motion?: "none" | "breathe" | "flicker";
}) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const reduce = useReducedMotion();
  const t = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(t);
    t.value = 0;
    if (motion !== "none" && !reduce)
      t.value = withRepeat(
        withTiming(1, {
          duration: motion === "breathe" ? 1750 : 1200,
          easing: Easing.inOut(Easing.quad),
        }),
        -1,
        true,
      );
  }, [motion, reduce, t]);

  const style = useAnimatedStyle(() =>
    motion === "breathe"
      ? { transform: [{ scale: 1 + t.value * 0.04 }] }
      : motion === "flicker"
        ? { opacity: 1 - t.value * 0.45 }
        : {},
  );

  return (
    <Animated.View
      style={[{ width: size, height: Math.round(size * 1.15) }, style]}
      accessible={false}
    >
      <Svg width={size} height={Math.round(size * 1.15)} viewBox="0 0 40 46">
        <Defs>
          <LinearGradient id={`${id}o`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={lit ? "#e9cf7f" : "#e2e0da"} />
            <Stop offset="1" stopColor={lit ? "#c69a3d" : "#c9c5bb"} />
          </LinearGradient>
          <LinearGradient id={`${id}i`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={lit ? "#fdf6dd" : "#f4f2ed"} />
            <Stop offset="1" stopColor={lit ? "#e3c060" : "#dcd8cf"} />
          </LinearGradient>
        </Defs>
        <Path
          d="M20 2c2 6-3 9-3 14 0 2.8 1.8 4.6 4 4.6 3.2 0 4.8-2.7 4.4-6.4C30.8 18 34 23.2 34 28.5 34 37 27.7 44 20 44S6 37 6 28.5c0-9 7.2-14.4 10.4-20.2C17.6 6.2 19 4.4 20 2z"
          fill={tc(`url(#${id}o)`)}
        />
        <Path
          d="M20.5 24c1 3-1.6 4.6-1.6 7.2 0 1.6 1 2.6 2.3 2.6 1.8 0 2.7-1.4 2.5-3.5 2.2 1.9 3.3 4 3.3 6.2 0 4.3-3 7.5-6.9 7.5S13 40.8 13 36.5c0-4.6 3.6-7.5 5.4-10.4.6-.9 1.4-1.4 2.1-2.1z"
          fill={tc(`url(#${id}i)`)}
        />
      </Svg>
    </Animated.View>
  );
}
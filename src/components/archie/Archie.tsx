// src/components/archie/Archie.tsx
// Archie the mascot, alive: a gentle bob, a hop when he's celebrating, and a wiggle when tapped.

import * as Haptics from "expo-haptics";
import { useEffect } from "react";
import { Platform, Pressable } from "react-native";
import Animated, {
    cancelAnimation,
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withSequence,
    withSpring,
    withTiming,
} from "react-native-reanimated";
import { SvgXml } from "react-native-svg";

import { archieSvg, type ArchieMood } from "@/lib/archie";

export default function Archie({
  mood,
  size = 64,
  onPress,
  still = false,
  accessibilityLabel = "Archie, The Archive's mascot",
}: {
  mood: ArchieMood;
  size?: number;
  onPress?: () => void;
  /** No idle movement (e.g. inside lists) */
  still?: boolean;
  accessibilityLabel?: string;
}) {
  const bob = useSharedValue(0);
  const tilt = useSharedValue(0);
  const pop = useSharedValue(1);

  // Idle movement depends on mood: hop when celebrating, slow sway when sleepy, bob otherwise
  useEffect(() => {
    cancelAnimation(bob);
    bob.value = 0;
    if (still) return;
    if (mood === "celebrate") {
      bob.value = withRepeat(
        withSequence(
          withTiming(-size * 0.12, {
            duration: 260,
            easing: Easing.out(Easing.quad),
          }),
          withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }),
          withTiming(0, { duration: 700 }),
        ),
        -1,
      );
    } else {
      bob.value = withRepeat(
        withTiming(-size * (mood === "sleepy" ? 0.03 : 0.05), {
          duration: mood === "sleepy" ? 2200 : 1400,
          easing: Easing.inOut(Easing.sin),
        }),
        -1,
        true,
      );
    }
    return () => cancelAnimation(bob);
  }, [mood, size, still, bob]);

  // A little pop when his mood changes
  useEffect(() => {
    pop.value = withSequence(
      withTiming(0.88, { duration: 90 }),
      withSpring(1, { damping: 7, stiffness: 220 }),
    );
  }, [mood, pop]);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateY: bob.value },
      { rotate: `${tilt.value}deg` },
      { scale: pop.value },
    ],
  }));

  function tap() {
    tilt.value = withSequence(
      withTiming(-10, { duration: 70 }),
      withTiming(9, { duration: 110 }),
      withTiming(-5, { duration: 90 }),
      withSpring(0, { damping: 8 }),
    );
    if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
    onPress?.();
  }

  const art = (
    <Animated.View style={[{ width: size, height: size }, style]}>
      <SvgXml xml={archieSvg(mood)} width={size} height={size} />
    </Animated.View>
  );

  if (!onPress) {
    return (
      <Animated.View
        accessible
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}
      >
        {art}
      </Animated.View>
    );
  }
  return (
    <Pressable
      onPress={tap}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint="Says something else"
    >
      {art}
    </Pressable>
  );
}
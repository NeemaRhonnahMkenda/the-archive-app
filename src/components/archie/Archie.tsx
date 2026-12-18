// src/components/archie/Archie.tsx
// Archie the mascot, alive. Every mood has its own face (lib/archie.ts) and its own way of moving:
//   fired     : flame eyes that flicker and an energetic bounce
//   ecstatic  : big squash-and-stretch jumps with a wiggle
//   celebrate : happy hops
//   happy     : a bouncy sway
//   sleepy    : a slow, heavy sway
//   worried   : a nervous fidget
//   sad       : a slow droop
//   dire      : constant trembling with a panicky jolt
//   angry     : puffs up, then shakes with rage
// dance: he dances to a beat (side steps, hops on each beat, arms swapping up and down),
//        for celebrations like a streak going up.
// He blinks now and then, reacts when his mood changes, and wiggles when tapped.
// With "Reduce motion" on, he only changes his face.

import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Platform, Pressable } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { SvgXml } from "react-native-svg";

import { archieSvg, type ArchieMood, type ArchiePose } from "@/lib/archie";

const BLINKS: ArchieMood[] = ["happy", "worried", "sad", "dire"];
const BEAT = 340; // ms per dance step

const ease = Easing.inOut(Easing.sin);
const t = (to: number, duration: number, easing = ease) => withTiming(to, { duration, easing });

function stopAll(values: SharedValue<number>[]) {
  for (const v of values) cancelAnimation(v);
}

export default function Archie({
  mood,
  size = 64,
  onPress,
  still = false,
  dance = false,
  accessibilityLabel,
}: {
  mood: ArchieMood;
  size?: number;
  onPress?: () => void;
  /** Dance to a beat (celebrations) */
  dance?: boolean;
  /** No idle movement (e.g. small Archies inside lists) */
  still?: boolean;
  accessibilityLabel?: string;
}) {
  const reduce = useReducedMotion();
  const y = useSharedValue(0); // up/down
  const x = useSharedValue(0); // side to side
  const rot = useSharedValue(0); // tilt in degrees
  const sx = useSharedValue(1); // squash and stretch
  const sy = useSharedValue(1);
  const pop = useSharedValue(1); // reaction when the mood changes
  const tap = useSharedValue(0); // wiggle when tapped
  const [blink, setBlink] = useState(false);
  const [frame, setFrame] = useState<0 | 1>(0); // flickers flames, swaps dance arms
  const dancing = dance && !still && !reduce;

  // ---------------- Idle movement for each mood ----------------
  useEffect(() => {
    const all = [y, x, rot, sx, sy];
    stopAll(all);
    y.value = 0;
    x.value = 0;
    rot.value = 0;
    sx.value = 1;
    sy.value = 1;
    if (still || reduce) return;
    const h = size; // movements scale with his size

    if (dancing) {
      // Step side to side, leaning into each step, hopping on every beat
      x.value = withRepeat(withSequence(t(-h * 0.08, BEAT), t(h * 0.08, BEAT)), -1);
      rot.value = withRepeat(withSequence(t(-10, BEAT), t(10, BEAT)), -1);
      y.value = withRepeat(
        withSequence(t(-h * 0.1, BEAT * 0.42, Easing.out(Easing.quad)), t(0, BEAT * 0.58, Easing.in(Easing.quad))),
        -1,
      );
      sy.value = withRepeat(withSequence(t(1.07, BEAT * 0.42), t(0.9, BEAT * 0.38), t(1, BEAT * 0.2)), -1);
      sx.value = withRepeat(withSequence(t(0.95, BEAT * 0.42), t(1.08, BEAT * 0.38), t(1, BEAT * 0.2)), -1);
      return () => stopAll(all);
    }

    switch (mood) {
      case "fired":
        y.value = withRepeat(t(-h * 0.07, 360, Easing.out(Easing.quad)), -1, true);
        rot.value = withRepeat(withSequence(t(-5, 720), t(5, 720)), -1, true);
        sy.value = withRepeat(t(1.04, 360), -1, true);
        break;
      case "ecstatic":
        // Crouch, leap with a stretch, land with a squash, repeat
        sy.value = withRepeat(
          withSequence(t(0.86, 110), t(1.12, 160), t(1, 200), t(0.88, 90), t(1, 140), t(1, 120)),
          -1,
        );
        sx.value = withRepeat(
          withSequence(t(1.1, 110), t(0.92, 160), t(1, 200), t(1.08, 90), t(1, 140), t(1, 120)),
          -1,
        );
        y.value = withRepeat(
          withSequence(t(0, 110), t(-h * 0.24, 280, Easing.out(Easing.quad)), t(0, 280, Easing.in(Easing.quad)), t(0, 150)),
          -1,
        );
        rot.value = withRepeat(withSequence(t(-9, 205), t(9, 410), t(0, 205)), -1);
        break;
      case "celebrate":
        y.value = withRepeat(
          withSequence(t(-h * 0.13, 240, Easing.out(Easing.quad)), t(0, 240, Easing.in(Easing.quad)), t(0, 520)),
          -1,
        );
        sy.value = withRepeat(withSequence(t(1.05, 240), t(0.93, 240), t(1, 160), t(1, 360)), -1);
        rot.value = withRepeat(withSequence(t(-5, 500), t(5, 500)), -1, true);
        break;
      case "happy":
        y.value = withRepeat(t(-h * 0.06, 520), -1, true);
        rot.value = withRepeat(withSequence(t(-4, 900), t(4, 900)), -1, true);
        break;
      case "sleepy":
        y.value = withRepeat(t(h * 0.02, 2400), -1, true);
        rot.value = withRepeat(withSequence(t(-3, 2600), t(3, 2600)), -1, true);
        break;
      case "worried":
        // Fidget: a quick nervous shuffle, then a pause
        x.value = withRepeat(
          withSequence(t(-h * 0.025, 70), t(h * 0.025, 70), t(-h * 0.02, 70), t(0, 70), t(0, 900)),
          -1,
        );
        y.value = withRepeat(t(-h * 0.02, 800), -1, true);
        break;
      case "sad":
        // Slumped and slowly sinking
        rot.value = withTiming(-5, { duration: 600 });
        y.value = withRepeat(withSequence(t(h * 0.05, 1800), t(h * 0.015, 1800)), -1);
        sy.value = withRepeat(withSequence(t(0.96, 1800), t(1, 1800)), -1);
        break;
      case "dire":
        // Constant trembling, plus a panicky jolt every couple of seconds
        x.value = withRepeat(withSequence(t(-h * 0.018, 45, Easing.linear), t(h * 0.018, 45, Easing.linear)), -1, true);
        y.value = withRepeat(
          withSequence(t(0, 1500), t(-h * 0.1, 110, Easing.out(Easing.quad)), t(0, 180, Easing.in(Easing.quad))),
          -1,
        );
        sx.value = withRepeat(withSequence(t(1, 1500), t(1.06, 110), t(1, 180)), -1);
        sy.value = withRepeat(withSequence(t(1, 1500), t(1.06, 110), t(1, 180)), -1);
        break;
      case "angry":
        // Puff up, then a furious shake, then simmer
        sx.value = withRepeat(withSequence(t(1.08, 260), t(1.08, 380), t(1, 220), t(1, 900)), -1);
        sy.value = withRepeat(withSequence(t(0.95, 260), t(0.95, 380), t(1, 220), t(1, 900)), -1);
        x.value = withRepeat(
          withSequence(
            t(0, 260),
            t(-h * 0.05, 55, Easing.linear),
            t(h * 0.05, 55, Easing.linear),
            t(-h * 0.05, 55, Easing.linear),
            t(h * 0.05, 55, Easing.linear),
            t(-h * 0.03, 55, Easing.linear),
            t(h * 0.03, 55, Easing.linear),
            t(0, 50),
            t(0, 1120),
          ),
          -1,
        );
        rot.value = withRepeat(withSequence(t(0, 260), t(-3, 190), t(3, 190), t(0, 220), t(0, 900)), -1);
        break;
    }
    return () => stopAll(all);
  }, [mood, size, still, reduce, dancing, y, x, rot, sx, sy]);

  // ---------------- Flickering flames / dance arms, on the beat ----------------
  useEffect(() => {
    if (reduce || (mood !== "fired" && !dancing)) {
      setFrame(0);
      return;
    }
    const timer = setInterval(() => setFrame((f) => (f ? 0 : 1)), dancing ? BEAT : 260);
    return () => clearInterval(timer);
  }, [mood, dancing, reduce]);
  // Lean left = left arm up (matches the side step)
  const pose: ArchiePose = dancing ? (frame ? "right" : "left") : "both";

  // ---------------- A reaction when his mood changes ----------------
  useEffect(() => {
    if (reduce) return;
    const good = mood === "fired" || mood === "ecstatic" || mood === "celebrate" || mood === "happy";
    pop.value = good
      ? withSequence(t(0.8, 90), withSpring(1, { damping: 5, stiffness: 260 })) // springy bounce
      : mood === "angry" || mood === "dire"
        ? withSequence(t(1.15, 80), withSpring(1, { damping: 9, stiffness: 300 })) // startled jump
        : withSequence(t(0.92, 140), withSpring(1, { damping: 12 })); // soft dip
  }, [mood, pop, reduce]);

  // ---------------- Blinking ----------------
  useEffect(() => {
    if (!BLINKS.includes(mood) || reduce) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      const wait = mood === "dire" ? 900 + Math.random() * 1200 : 2400 + Math.random() * 2600;
      timer = setTimeout(() => {
        setBlink(true);
        timer = setTimeout(() => {
          setBlink(false);
          schedule();
        }, 130);
      }, wait);
    };
    schedule();
    return () => {
      clearTimeout(timer);
      setBlink(false);
    };
  }, [mood, reduce]);

  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { rotate: `${rot.value + tap.value}deg` },
      { scaleX: sx.value * pop.value },
      { scaleY: sy.value * pop.value },
    ],
  }));

  function onTap() {
    tap.value = withSequence(t(-12, 70), t(10, 110), t(-6, 90), withSpring(0, { damping: 8 }));
    if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
    onPress?.();
  }

  const label = accessibilityLabel ?? `Archie looks ${MOOD_WORDS[mood]}`;
  const art = (
    <Animated.View style={[{ width: size, height: size }, style]}>
      <SvgXml xml={archieSvg(mood, blink, pose, frame)} width={size} height={size} />
    </Animated.View>
  );

  if (!onPress) {
    return (
      <Animated.View accessible accessibilityRole="image" accessibilityLabel={label}>
        {art}
      </Animated.View>
    );
  }
  return (
    <Pressable
      onPress={onTap}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint="Says something else"
    >
      {art}
    </Pressable>
  );
}

const MOOD_WORDS: Record<ArchieMood, string> = {
  fired: "fired up",
  ecstatic: "overjoyed",
  celebrate: "delighted",
  happy: "happy",
  sleepy: "sleepy",
  worried: "worried",
  sad: "sad",
  dire: "alarmed",
  angry: "cross",
};
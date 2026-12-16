// src/components/celebrate/CelebrationHost.tsx
// Confetti in gold and sage, Archie cheering, and "Book 24 of 50 this year"
// whenever you mark a book as finished. Lives once in app/_layout.tsx.

import * as Haptics from "expo-haptics";
import { router, type Href } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import {
    Modal,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
} from "react-native";
import Animated, {
    Easing,
    FadeIn,
    FadeOut,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withDelay,
    withSpring,
    withTiming,
    ZoomIn,
} from "react-native-reanimated";

import Archie from "@/components/archie/Archie";
import BookCover from "@/components/library/BookCover";
import { colors, fonts, themedStyles } from "@/constants/archive";
import {
    onCelebrate,
    yearCount,
    type FinishedCelebration,
} from "@/lib/celebrate";
import { supabase } from "@/lib/supabase";

const CONFETTI = ["#c69a3d", "#e8c873", "#7a947c", "#93ad95", "#9a86b9", "#fdfaf3"];
const PIECES = 46;

// ============================================================
// Confetti
// ============================================================

function Piece({
  index,
  width,
  height,
}: {
  index: number;
  width: number;
  height: number;
}) {
  // Random but fixed for this piece
  const seed = useMemo(() => {
    const r = (n: number) => {
      const x = Math.sin((index + 1) * 9301 + n * 49297) * 233280;
      return x - Math.floor(x);
    };
    return {
      x: r(1) * width,
      drift: (r(2) - 0.5) * 140,
      delay: r(3) * 450,
      duration: 2200 + r(4) * 1400,
      spin: (r(5) > 0.5 ? 1 : -1) * (360 + r(6) * 540),
      w: 6 + r(7) * 6,
      h: 9 + r(8) * 8,
      round: r(9) > 0.7,
      color: CONFETTI[Math.floor(r(10) * CONFETTI.length)],
    };
  }, [index, width]);

  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(
      seed.delay,
      withTiming(1, { duration: seed.duration, easing: Easing.out(Easing.quad) }),
    );
  }, [t, seed]);

  const style = useAnimatedStyle(() => ({
    opacity: t.value > 0.85 ? (1 - t.value) / 0.15 : 1,
    transform: [
      { translateX: seed.x + seed.drift * t.value },
      { translateY: -30 + (height + 60) * t.value },
      { rotate: `${seed.spin * t.value}deg` },
      { rotateX: `${seed.spin * 0.6 * t.value}deg` },
    ],
  }));

  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          left: 0,
          top: 0,
          width: seed.w,
          height: seed.round ? seed.w : seed.h,
          borderRadius: seed.round ? seed.w / 2 : 2,
          backgroundColor: seed.color,
        },
        style,
      ]}
    />
  );
}

function Confetti() {
  const { width, height } = useWindowDimensions();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {Array.from({ length: PIECES }, (_, i) => (
        <Piece key={i} index={i} width={width} height={height} />
      ))}
    </View>
  );
}

// ============================================================
// Progress bar
// ============================================================

function YearBar({ count, target }: { count: number; target: number }) {
  const p = useSharedValue(Math.max(0, (count - 1) / target));
  useEffect(() => {
    p.value = withDelay(
      450,
      withSpring(Math.min(1, count / target), { damping: 14, stiffness: 90 }),
    );
  }, [p, count, target]);
  const fill = useAnimatedStyle(() => ({ width: `${p.value * 100}%` }));
  return (
    <View style={styles.bar}>
      <Animated.View style={[styles.barFill, fill]} />
    </View>
  );
}

// ============================================================
// Host
// ============================================================

export default function CelebrationHost() {
  const reduceMotion = useReducedMotion();
  const [current, setCurrent] = useState<FinishedCelebration | null>(null);
  const [numbers, setNumbers] = useState<{
    count: number | null;
    target: number | null;
  } | null>(null);
  const [burst, setBurst] = useState(0); // restarts the confetti

  useEffect(
    () =>
      onCelebrate(async (c) => {
        setNumbers(null);
        setCurrent(c);
        setBurst((n) => n + 1);
        if (Platform.OS !== "web")
          Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success,
          ).catch(() => {});
        const { data } = await supabase.auth.getSession();
        const uid = data.session?.user.id;
        if (!uid) return;
        try {
          setNumbers(await yearCount(uid));
        } catch {
          setNumbers({ count: null, target: null });
        }
      }),
    [],
  );

  const close = () => setCurrent(null);
  if (!current) return null;

  const count = numbers?.count ?? null;
  const target = numbers?.target ?? null;
  const goalHit = count != null && target != null && count >= target;
  const justHit = count != null && target != null && count === target;
  const year = new Date().getFullYear();

  const headline =
    count == null
      ? numbers
        ? "Another one for the shelf!"
        : " "
      : target
        ? `Book ${count} of ${target} this year`
        : `Book ${count} of ${year}`;
  const sub =
    count == null || !numbers
      ? ""
      : justHit
        ? "You've hit your reading goal! 🎉"
        : goalHit
          ? `${count - target!} past your goal. Everything now is a bonus!`
          : target
            ? `${target - count} to go. You're on a roll!`
            : "Set a yearly goal and I'll help you keep pace.";

  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={close}
      statusBarTranslucent
    >
      <Animated.View
        entering={FadeIn.duration(200)}
        exiting={FadeOut.duration(160)}
        style={styles.backdrop}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessibilityLabel="Close"
        />
        <Animated.View
          entering={ZoomIn.springify().damping(14)}
          style={styles.card}
          accessibilityViewIsModal
          accessibilityLiveRegion="polite"
        >
          <View style={styles.archie}>
            <Archie mood="celebrate" size={84} />
          </View>
          <Text style={styles.eyebrow}>YOU FINISHED IT</Text>

          <View style={styles.bookRow}>
            <View style={styles.cover}>
              <BookCover
                sources={current.coverSources}
                title={current.title}
                author={current.author}
                tiny
              />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title} numberOfLines={3}>
                {current.title}
              </Text>
              {!!current.author && (
                <Text style={styles.author} numberOfLines={1}>
                  {current.author}
                </Text>
              )}
            </View>
          </View>

          <View style={styles.countBox}>
            <Text style={styles.count} maxFontSizeMultiplier={1.25}>
              {headline}
            </Text>
            {count != null && target ? (
              <YearBar count={count} target={target} />
            ) : null}
            {!!sub && <Text style={styles.sub}>{sub}</Text>}
          </View>

          <View style={styles.buttons}>
            {current.onRate ? (
              <Pressable
                onPress={() => {
                  const rate = current.onRate;
                  close();
                  rate?.();
                }}
                style={({ pressed }) => [
                  styles.btn,
                  styles.btnGold,
                  pressed && { opacity: 0.85 },
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.btnGoldText}>★ Rate it</Text>
              </Pressable>
            ) : null}
            {numbers && !target ? (
              <Pressable
                onPress={() => {
                  close();
                  router.push("/goals" as Href);
                }}
                style={({ pressed }) => [
                  styles.btn,
                  styles.btnOutline,
                  pressed && { opacity: 0.8 },
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.btnOutlineText}>Set a goal</Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={close}
              style={({ pressed }) => [
                styles.btn,
                current.onRate ? styles.btnOutline : styles.btnDark,
                pressed && { opacity: 0.8 },
              ]}
              accessibilityRole="button"
            >
              <Text
                style={
                  current.onRate ? styles.btnOutlineText : styles.btnDarkText
                }
              >
                Done
              </Text>
            </Pressable>
          </View>
        </Animated.View>

        {!reduceMotion && <Confetti key={burst} />}
      </Animated.View>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  backdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    backgroundColor: "rgba(15,23,42,0.55)",
  },
  card: {
    width: "100%",
    maxWidth: 380,
    backgroundColor: colors.cream,
    borderRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 54,
    paddingBottom: 20,
    borderWidth: 1,
    borderColor: "rgba(198,154,61,0.35)",
    shadowColor: colors.navy,
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 12,
  },
  archie: { position: "absolute", top: -46, alignSelf: "center" },
  eyebrow: {
    textAlign: "center",
    fontSize: 12,
    letterSpacing: 3,
    fontWeight: "700",
    color: colors.gold,
  },
  bookRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    marginTop: 14,
  },
  cover: {
    width: 62,
    aspectRatio: 2 / 3,
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#e9e4d9",
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 20,
    lineHeight: 25,
    color: colors.navy,
  },
  author: { marginTop: 3, fontSize: 13.5, color: colors.slate500 },
  countBox: {
    marginTop: 18,
    padding: 14,
    borderRadius: 18,
    backgroundColor: "#fbf3df",
    borderWidth: 1,
    borderColor: "rgba(198,154,61,0.3)",
  },
  count: {
    fontFamily: fonts.serif,
    fontSize: 22,
    lineHeight: 28,
    color: colors.navy,
    textAlign: "center",
  },
  bar: {
    height: 10,
    borderRadius: 5,
    marginTop: 10,
    overflow: "hidden",
    backgroundColor: "rgba(15,23,42,0.08)",
  },
  barFill: { height: "100%", borderRadius: 5, backgroundColor: colors.gold },
  sub: {
    marginTop: 8,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.slate600,
    textAlign: "center",
  },
  buttons: { flexDirection: "row", gap: 10, marginTop: 18 },
  btn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  btnGold: { backgroundColor: colors.gold },
  btnGoldText: { color: "#fff", fontWeight: "700", fontSize: 14.5 },
  btnDark: { backgroundColor: colors.navy },
  btnDarkText: { color: colors.cream, fontWeight: "600", fontSize: 14.5 },
  btnOutline: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
  },
  btnOutlineText: { color: colors.navy, fontWeight: "600", fontSize: 14.5 },
}));
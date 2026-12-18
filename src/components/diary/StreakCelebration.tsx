// src/components/diary/StreakCelebration.tsx
// Shown after your first session of the day: flame-eyed Archie dances in a warm glow,
// the count ticks up beside the flame, and milestones get extra flair.

import Archie from "@/components/archie/Archie";
import { colors, fonts, themedStyles } from "@/constants/archive";
import type { DayStat } from "@/lib/diary";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Modal, Pressable, Text, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  ZoomIn,
} from "react-native-reanimated";
import StreakFlame from "./StreakFlame";
import WeekStrip from "./WeekStrip";

const MILESTONES = [7, 14, 21, 30, 50, 100, 365];

// A soft gold glow behind Archie that pulses to his dance
function Glow({ reduce, size }: { reduce: boolean; size: number }) {
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    p.value = withRepeat(withTiming(1, { duration: 680, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [p, reduce]);
  const style = useAnimatedStyle(() => ({
    opacity: 0.45 + p.value * 0.35,
    transform: [{ scale: 0.92 + p.value * 0.12 }],
  }));
  return (
    <Animated.View
      style={[styles.glow, { width: size, height: size, borderRadius: size / 2 }, style]}
      pointerEvents="none"
    />
  );
}

export default function StreakCelebration({
  open,
  streak,
  goalMet,
  days,
  today,
  onClose,
}: {
  open: boolean;
  streak: number;
  goalMet: boolean;
  days: DayStat[];
  today: string;
  onClose: () => void;
}) {
  const reduce = useReducedMotion();
  const { height } = useWindowDimensions();
  const archieSize = height < 700 ? 100 : 132; // smaller on short phones so the card fits
  const [shown, setShown] = useState(Math.max(streak - 1, 0));

  useEffect(() => {
    if (!open) return;
    setShown(Math.max(streak - 1, 0));
    const t = setTimeout(
      () => {
        setShown(streak);
        Haptics.notificationAsync(
          Haptics.NotificationFeedbackType.Success,
        ).catch(() => {});
      },
      reduce ? 0 : 600,
    );
    return () => clearTimeout(t);
  }, [open, streak, reduce]);

  const milestone = MILESTONES.includes(streak) || (streak > 0 && streak % 7 === 0);
  const headline =
    streak === 1
      ? "Your streak has begun"
      : streak % 7 === 0
        ? `${streak / 7} ${streak === 7 ? "week" : "weeks"} of reading`
        : milestone
          ? `${streak} days. Unstoppable!`
          : "Another day on the shelf";

  const archieLine =
    streak === 1
      ? "Day one! Let's keep this fire burning."
      : milestone
        ? `${streak} days! I'm doing my happy dance!`
        : goalMet
          ? "Goal smashed and streak safe. Look at us go!"
          : `${streak} days in a row. I can't stop dancing!`;

  return (
    <Modal
      visible={open}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Animated.View entering={FadeIn.duration(200)} style={styles.backdrop}>
        <Animated.View
          entering={FadeInDown.duration(320)}
          style={styles.card}
          accessibilityViewIsModal
        >
          {/* Archie, dancing */}
          <Animated.View
            entering={reduce ? undefined : ZoomIn.springify().damping(12)}
            style={[styles.stage, { width: archieSize + 38, height: archieSize + 28 }]}
          >
            <Glow reduce={!!reduce} size={archieSize + 18} />
            <Archie
              mood="fired"
              size={archieSize}
              dance
              accessibilityLabel="Archie, with flames in his eyes, dancing for your streak"
            />
          </Animated.View>
          <Animated.View
            entering={reduce ? undefined : FadeIn.delay(250).duration(300)}
            style={styles.bubble}
          >
            <Text style={styles.bubbleText}>{archieLine}</Text>
          </Animated.View>

          {/* The count, ticking up beside the flame */}
          <View
            style={styles.countRow}
            accessible
            accessibilityLabel={`${streak} day streak`}
          >
            <StreakFlame lit size={44} motion="breathe" />
            <Animated.Text
              key={shown}
              entering={reduce ? undefined : FadeInDown.duration(380)}
              style={styles.count}
              maxFontSizeMultiplier={1.1}
            >
              {shown}
            </Animated.Text>
          </View>
          <Text style={styles.countLabel}>day streak</Text>
          <Text style={styles.headline} accessibilityRole="header">
            {headline}
          </Text>
          <Text style={styles.sub}>
            {goalMet
              ? "You've met today's goal too. See you tomorrow."
              : "Read again tomorrow to keep it going."}
          </Text>
          <View
            style={{
              marginTop: 22,
              width: "100%",
              maxWidth: 300,
              alignSelf: "center",
            }}
          >
            <WeekStrip days={days} today={today} dot={32} />
          </View>
          <Pressable
            onPress={onClose}
            style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
          >
            <Text style={styles.btnText}>Keep reading</Text>
          </Pressable>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(15,23,42,0.5)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  card: {
    width: "100%",
    maxWidth: 400,
    borderRadius: 28,
    backgroundColor: colors.cream,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 24,
    alignItems: "stretch",
  },
  stage: {
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
  },
  glow: {
    position: "absolute",
    backgroundColor: "rgba(232,200,115,0.45)",
  },
  bubble: {
    alignSelf: "center",
    marginTop: 4,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(198,154,61,0.3)",
    maxWidth: 300,
  },
  bubbleText: {
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.navy,
    textAlign: "center",
    fontWeight: "600",
  },
  countRow: {
    marginTop: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  count: {
    textAlign: "center",
    fontFamily: fonts.serif,
    fontSize: 64,
    lineHeight: 72,
    color: colors.navy,
  },
  countLabel: { textAlign: "center", fontSize: 15, color: colors.slate500 },
  headline: {
    marginTop: 14,
    textAlign: "center",
    fontFamily: fonts.serif,
    fontSize: 26,
    lineHeight: 32,
    color: colors.navy,
  },
  sub: {
    marginTop: 8,
    textAlign: "center",
    fontSize: 14,
    lineHeight: 21,
    color: colors.slate500,
  },
  btn: {
    marginTop: 26,
    minHeight: 54,
    borderRadius: 27,
    backgroundColor: colors.sage,
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { color: "#fff", fontSize: 16, fontWeight: "700" },
}));
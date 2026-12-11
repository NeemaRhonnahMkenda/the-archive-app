// src/components/diary/StreakCelebration.tsx
// Shown after your first session of the day: the flame rises and the count ticks up.

import { colors, fonts, themedStyles } from "@/constants/archive";
import type { DayStat } from "@/lib/diary";
import * as Haptics from "expo-haptics";
import { useEffect, useState } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  ZoomIn,
  useReducedMotion,
} from "react-native-reanimated";
import StreakFlame from "./StreakFlame";
import WeekStrip from "./WeekStrip";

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

  const headline =
    streak === 1
      ? "Your streak has begun"
      : streak % 7 === 0
        ? `${streak / 7} ${streak === 7 ? "week" : "weeks"} of reading`
        : "Another day on the shelf";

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
          <Animated.View
            entering={reduce ? undefined : ZoomIn.duration(600)}
            style={{ alignSelf: "center" }}
          >
            <StreakFlame lit size={84} motion="breathe" />
          </Animated.View>
          <Animated.Text
            key={shown}
            entering={reduce ? undefined : FadeInDown.duration(380)}
            style={styles.count}
            maxFontSizeMultiplier={1.1}
            accessibilityLabel={`${streak} day streak`}
          >
            {shown}
          </Animated.Text>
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
    paddingTop: 32,
    paddingBottom: 24,
    alignItems: "stretch",
  },
  count: {
    marginTop: 10,
    textAlign: "center",
    fontFamily: fonts.serif,
    fontSize: 64,
    lineHeight: 72,
    color: colors.navy,
  },
  countLabel: { textAlign: "center", fontSize: 15, color: colors.slate500 },
  headline: {
    marginTop: 18,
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
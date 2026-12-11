// src/components/reading/GrowBar.tsx
// A horizontal bar that grows to its width when it first appears.

import { bg } from "@/constants/archive";
import { useEffect } from "react";
import { View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

export default function GrowBar({
  percent,
  color,
  height = 8,
  track = "rgba(15,23,42,0.06)",
}: {
  percent: number;
  color: string;
  height?: number;
  track?: string;
}) {
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(Math.max(0, Math.min(100, percent)), {
      duration: 700,
    });
  }, [percent, p]);
  const style = useAnimatedStyle(() => ({ width: `${p.value}%` }));

  return (
    <View
      style={{
        height,
        borderRadius: height / 2,
        backgroundColor: bg(track),
        overflow: "hidden",
      }}
    >
      <Animated.View
        style={[
          {
            height: "100%",
            borderRadius: height / 2,
            backgroundColor: bg(color),
          },
          style,
        ]}
      />
    </View>
  );
}
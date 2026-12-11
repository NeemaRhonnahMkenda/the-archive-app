// src/components/Glow.tsx
// Soft coloured glows behind a screen (the web version's blurred circles).
// React Native has no CSS blur, so these are radial gradients that fade to clear.

import { getScheme } from "@/constants/archive";
import { StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";

type Blob = {
  color: string;
  opacity: number;
  cx: string;
  cy: string;
  r: string;
};

const LIGHT: Blob[] = [
  { color: "#d8d0e3", opacity: 0.55, cx: "50%", cy: "8%", r: "60%" }, // lilac, top centre
  { color: "#89a08a", opacity: 0.28, cx: "100%", cy: "30%", r: "55%" }, // sage, right
];
// In dark mode the glows are deeper and fainter, like lamplight on a dark page
const DARK: Blob[] = [
  { color: "#6f5f8f", opacity: 0.22, cx: "50%", cy: "8%", r: "60%" },
  { color: "#4f6651", opacity: 0.2, cx: "100%", cy: "30%", r: "55%" },
];

export default function Glow() {
  const BLOBS = getScheme() === "dark" ? DARK : LIGHT;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          {BLOBS.map((b, i) => (
            <RadialGradient
              key={i}
              id={`glow-${i}`}
              cx={b.cx}
              cy={b.cy}
              r={b.r}
              gradientUnits="userSpaceOnUse"
            >
              <Stop offset="0" stopColor={b.color} stopOpacity={b.opacity} />
              <Stop offset="1" stopColor={b.color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {BLOBS.map((b, i) => (
          <Circle
            key={i}
            cx={b.cx}
            cy={b.cy}
            r={b.r}
            fill={`url(#glow-${i})`}
          />
        ))}
      </Svg>
    </View>
  );
}
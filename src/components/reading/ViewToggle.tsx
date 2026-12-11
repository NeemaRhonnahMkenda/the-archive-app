// src/components/reading/ViewToggle.tsx
// Grid or list, as a small two-button switch.

import { colors, tc, themedStyles } from "@/constants/archive";
import { Pressable, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

export type ShelfView = "grid" | "list";

export default function ViewToggle({
  view,
  onChange,
}: {
  view: ShelfView;
  onChange: (v: ShelfView) => void;
}) {
  return (
    <View
      style={styles.wrap}
      accessibilityRole="radiogroup"
      accessibilityLabel="Layout"
    >
      {(["grid", "list"] as const).map((v) => {
        const on = view === v;
        const c = on ? colors.navy : colors.slate400;
        return (
          <Pressable
            key={v}
            onPress={() => onChange(v)}
            style={[styles.btn, on && styles.on]}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={v === "grid" ? "Grid" : "List"}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
              {v === "grid" ? (
                <>
                  <Rect
                    x={4}
                    y={4}
                    width={6.5}
                    height={6.5}
                    rx={1.5}
                    stroke={tc(c)}
                    strokeWidth={1.7}
                  />
                  <Rect
                    x={13.5}
                    y={4}
                    width={6.5}
                    height={6.5}
                    rx={1.5}
                    stroke={tc(c)}
                    strokeWidth={1.7}
                  />
                  <Rect
                    x={4}
                    y={13.5}
                    width={6.5}
                    height={6.5}
                    rx={1.5}
                    stroke={tc(c)}
                    strokeWidth={1.7}
                  />
                  <Rect
                    x={13.5}
                    y={13.5}
                    width={6.5}
                    height={6.5}
                    rx={1.5}
                    stroke={tc(c)}
                    strokeWidth={1.7}
                  />
                </>
              ) : (
                <Path
                  d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"
                  stroke={tc(c)}
                  strokeWidth={2}
                  strokeLinecap="round"
                />
              )}
            </Svg>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themedStyles(() => ({
  wrap: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 22,
    backgroundColor: "rgba(15,23,42,0.06)",
  },
  btn: {
    width: 40,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  on: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
}));
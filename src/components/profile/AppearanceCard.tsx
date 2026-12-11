// src/components/profile/AppearanceCard.tsx
// Light, dark, or match the phone. Changes straight away, everywhere in the app.

import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import { THEME_OPTIONS, useThemePref, type ThemePref } from "@/lib/theme";
import { Pressable, Text, View } from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";

function ModeIcon({ mode, color }: { mode: ThemePref; color: string }) {
  const s = { stroke: color, strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, fill: "none" };
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      {mode === "light" && (
        <>
          <Circle cx={12} cy={12} r={4} {...s} />
          <Path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" {...s} />
        </>
      )}
      {mode === "dark" && <Path d="M19.5 14.5A7.5 7.5 0 019.5 4.5a7.5 7.5 0 1010 10z" {...s} />}
      {mode === "system" && (
        <>
          <Rect x={6.5} y={2.5} width={11} height={19} rx={2.5} {...s} />
          <Path d="M12 7.5a4.5 4.5 0 010 9z" fill={color} />
          <Path d="M12 7.5a4.5 4.5 0 000 9" {...s} />
        </>
      )}
    </Svg>
  );
}

export default function AppearanceCard() {
  const [pref, setPref] = useThemePref();
  return (
    <View style={styles.card}>
      <Text style={styles.h2} accessibilityRole="header">
        Appearance
      </Text>
      <Text style={styles.sub}>Choose light or dark, or follow your phone&apos;s setting.</Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {THEME_OPTIONS.map((o) => {
          const on = pref === o.value;
          return (
            <Pressable
              key={o.value}
              onPress={() => !on && setPref(o.value)}
              style={({ pressed }) => [styles.option, on && styles.optionOn, pressed && { opacity: 0.8 }]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              accessibilityLabel={`${o.label}. ${o.hint}`}
            >
              <ModeIcon mode={o.value} color={on ? "#ffffff" : tc(colors.sageDark)} />
              <Text style={[styles.label, on && styles.labelOn]} maxFontSizeMultiplier={1.2}>
                {o.label}
              </Text>
              <Text style={[styles.hint, on && styles.hintOn]} numberOfLines={2} maxFontSizeMultiplier={1.2}>
                {o.hint}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: { borderRadius: 26, backgroundColor: colors.card, borderWidth: 1, borderColor: "rgba(15,23,42,0.06)", padding: 20 },
  h2: { fontFamily: fonts.serif, fontSize: 24, lineHeight: 30, color: colors.navy },
  sub: { marginTop: 4, fontSize: 14, lineHeight: 20, color: colors.slate500 },
  row: { marginTop: 16, flexDirection: "row", gap: 8 },
  option: { flex: 1, minHeight: 104, borderRadius: 18, borderWidth: 1, borderColor: "rgba(15,23,42,0.1)", backgroundColor: colors.field, padding: 12, gap: 4 },
  optionOn: { backgroundColor: colors.sage, borderColor: colors.sage },
  label: { marginTop: 4, fontSize: 14.5, fontWeight: "700", color: colors.navy },
  labelOn: { color: "#ffffff" },
  hint: { fontSize: 11.5, lineHeight: 15, color: colors.slate400 },
  hintOn: { color: "rgba(255,255,255,0.85)" },
}));
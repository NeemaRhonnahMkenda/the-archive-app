// src/components/book/FormatPicker.tsx
// "How do you have it?" (physical copy, read online, listened) and "where from",
// with quick suggestions that change with the format. Used when adding a book
// and when editing it on the book page.

import { colors, tc, themedStyles } from "@/constants/archive";
import { FORMATS, MAX_WHERE, type BookFormat } from "@/lib/bookFormat";
import { Pressable, Text, TextInput, View } from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

export function FormatIcon({
  format,
  color = colors.navy,
  size = 20,
}: {
  format: BookFormat;
  color?: string;
  size?: number;
}) {
  const s = {
    stroke: color,
    strokeWidth: 1.7,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {format === "print" && (
        <>
          <Path
            d="M4 5.5C4 4.7 4.7 4 5.5 4H11v16H5.5C4.7 20 4 19.3 4 18.5z"
            {...s}
          />
          <Path
            d="M20 5.5c0-.8-.7-1.5-1.5-1.5H13v16h5.5c.8 0 1.5-.7 1.5-1.5z"
            {...s}
          />
        </>
      )}
      {format === "ebook" && (
        <>
          <Rect x={5} y={2.5} width={14} height={19} rx={2.5} {...s} />
          <Path d="M8.5 7.5h7M8.5 11h7M8.5 14.5h4.5" {...s} />
        </>
      )}
      {format === "audiobook" && (
        <>
          <Path d="M4 15v-3a8 8 0 0116 0v3" {...s} />
          <Rect x={3.5} y={14} width={4.5} height={6.5} rx={1.5} {...s} />
          <Rect x={16} y={14} width={4.5} height={6.5} rx={1.5} {...s} />
        </>
      )}
    </Svg>
  );
}

type Props = {
  format: BookFormat | null;
  onFormat: (f: BookFormat | null) => void;
  from: string;
  onFrom: (v: string) => void;
};

export default function FormatPicker({
  format,
  onFormat,
  from,
  onFrom,
}: Props) {
  const meta = FORMATS.find((f) => f.value === format) ?? null;

  return (
    <View style={{ gap: 14 }}>
      <View>
        <Text style={styles.label}>How do you have it?</Text>
        <View style={styles.options} accessibilityRole="radiogroup">
          {FORMATS.map((f) => {
            const on = format === f.value;
            return (
              <Pressable
                key={f.value}
                // Tap again to clear. A quick pick from the old format ("Audible") doesn't fit the new one, so it's cleared.
                onPress={() => {
                  const next = on ? null : f.value;
                  if (
                    meta?.suggestions.some(
                      (x) => x.toLowerCase() === from.trim().toLowerCase(),
                    )
                  )
                    onFrom("");
                  onFormat(next);
                }}
                style={({ pressed }) => [
                  styles.option,
                  on && styles.optionOn,
                  pressed && { opacity: 0.8 },
                ]}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${f.label}. ${f.hint}`}
              >
                <FormatIcon
                  format={f.value}
                  color={tc(on ? colors.cream : colors.sageDark)}
                />
                <Text
                  style={[
                    styles.optionLabel,
                    on && { color: tc(colors.cream) },
                  ]}
                  numberOfLines={2}
                  maxFontSizeMultiplier={1.2}
                >
                  {f.label}
                </Text>
                <Text
                  style={[
                    styles.optionHint,
                    on && { color: tc("rgba(253,250,243,0.7)") },
                  ]}
                  numberOfLines={2}
                  maxFontSizeMultiplier={1.2}
                >
                  {f.hint}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View>
        <View style={styles.labelRow}>
          <Text style={styles.label}>
            {meta?.where ?? "Where did you get it?"}
          </Text>
          <Text style={styles.optional}>Optional</Text>
        </View>
        <TextInput
          value={from}
          onChangeText={(v) => onFrom(v.slice(0, MAX_WHERE))}
          placeholder={
            meta?.placeholder ?? "Text Book Centre, Kindle, Audible…"
          }
          placeholderTextColor={tc(colors.slate400)}
          maxLength={MAX_WHERE}
          returnKeyType="done"
          style={styles.input}
          accessibilityLabel={meta?.where ?? "Where did you get it?"}
          maxFontSizeMultiplier={1.3}
        />
        {!!meta && (
          <View style={styles.chips}>
            {meta.suggestions.map((s) => {
              const on = from.trim().toLowerCase() === s.toLowerCase();
              return (
                <Pressable
                  key={s}
                  onPress={() => onFrom(on ? "" : s)}
                  style={[styles.chip, on && styles.chipOn]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                >
                  <Text
                    style={[styles.chipText, on && { color: tc("#fff") }]}
                    maxFontSizeMultiplier={1.2}
                  >
                    {s}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.slate600,
    marginBottom: 8,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
  },
  optional: { fontSize: 12, color: colors.slate400 },
  options: { flexDirection: "row", gap: 8 },
  option: {
    flex: 1,
    minHeight: 96,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: colors.field,
    padding: 10,
    gap: 4,
  },
  optionOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  optionLabel: {
    marginTop: 2,
    fontSize: 13.5,
    fontWeight: "700",
    color: colors.navy,
  },
  optionHint: { fontSize: 11.5, lineHeight: 15, color: colors.slate400 },
  input: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: colors.field,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.navy,
    includeFontPadding: false,
  },
  chips: { marginTop: 10, flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: "#fff",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.sage, borderColor: colors.sage },
  chipText: { fontSize: 13, color: colors.slate600 },
}));
// src/components/book/PaperInput.tsx
// A multi-line text box drawn like lined journal paper (same look as the website).
// The box grows with the text instead of scrolling, so the lines always sit under the words.

import { colors, tc, themedStyles } from "@/constants/archive";
import { forwardRef, useState } from "react";
import {
  PixelRatio,
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";

const MAX_SCALE = 1.3;
const PAD = 14;
// Android and iPhone scale text with the system text size, so the ruled lines scale with it
const LINE = Math.round(
  28 * Math.min(MAX_SCALE, Math.max(1, PixelRatio.getFontScale())),
);

type Props = Omit<TextInputProps, "multiline" | "style"> & {
  minLines?: number;
};

const PaperInput = forwardRef<React.ComponentRef<typeof TextInput>, Props>(
  function PaperInput({ minLines = 6, onFocus, onBlur, ...props }, ref) {
    const [height, setHeight] = useState(minLines * LINE + PAD * 2);
    const [focused, setFocused] = useState(false);
    const lines = Math.max(minLines, Math.ceil((height - PAD * 2) / LINE));

    return (
      <View
        style={[styles.box, focused && styles.focused]}
        onLayout={(e) => setHeight(e.nativeEvent.layout.height)}
      >
        {/* Ruled lines */}
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          {Array.from({ length: lines }, (_, i) => (
            <View
              key={i}
              style={[
                styles.rule,
                { top: PAD + i * LINE + Math.round(LINE * 0.82) },
              ]}
            />
          ))}
        </View>
        <TextInput
          ref={ref}
          {...props}
          multiline
          maxFontSizeMultiplier={MAX_SCALE}
          scrollEnabled={false}
          textAlignVertical="top"
          placeholderTextColor={tc(colors.slate400)}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[
            styles.input,
            { lineHeight: LINE, minHeight: minLines * LINE + PAD * 2 },
          ]}
        />
      </View>
    );
  },
);

export default PaperInput;

const styles = themedStyles(() => ({
  box: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: "#fefcf6",
    overflow: "hidden",
  },
  focused: { borderColor: colors.sage },
  rule: {
    position: "absolute",
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(15,23,42,0.1)",
  },
  input: {
    paddingHorizontal: 16,
    paddingTop: PAD,
    paddingBottom: PAD,
    fontSize: 16,
    color: "#334155",
    includeFontPadding: false,
  },
}));
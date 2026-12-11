// src/components/book/DateField.tsx
// Shows a date; tapping it opens the phone's own date picker.
// Android uses the system dialog, iPhone shows a calendar in a sheet.
// (Web previews fall back to typing YYYY-MM-DD.)

import { colors, tc, themedStyles } from "@/constants/archive";
import { formatDay, fromISODate, toISODate } from "@/lib/book";
import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { useState } from "react";
import {
  Platform,
  Pressable,
  Text,
  TextInput,
  View,
  type StyleProp,
  type TextStyle,
} from "react-native";
import Sheet from "./Sheet";

type Props = {
  value: string | null; // YYYY-MM-DD
  onChange: (value: string) => void;
  min?: string | null;
  max?: string | null;
  label: string; // for screen readers and the sheet title
  placeholder?: string;
  disabled?: boolean;
  textStyle?: StyleProp<TextStyle>;
  clearable?: boolean;
  boxed?: boolean; // looks like a text box (used in forms)
};

export default function DateField({
  value,
  onChange,
  min,
  max,
  label,
  placeholder = "Add date",
  disabled,
  textStyle,
  clearable,
  boxed,
}: Props) {
  const [iosOpen, setIosOpen] = useState(false);
  const [draft, setDraft] = useState<Date>(
    value ? fromISODate(value) : new Date(),
  );

  const minimumDate = min ? fromISODate(min) : undefined;
  const maximumDate = max ? fromISODate(max) : undefined;

  if (Platform.OS === "web") {
    return (
      <TextInput
        defaultValue={value ?? ""}
        placeholder="YYYY-MM-DD"
        placeholderTextColor={tc(colors.slate400)}
        editable={!disabled}
        onEndEditing={(e) => {
          const v = e.nativeEvent.text.trim();
          if (v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v)) onChange(v);
        }}
        accessibilityLabel={label}
        style={[styles.text, boxed ? styles.box : styles.webInput, textStyle]}
      />
    );
  }

  function open() {
    if (disabled) return;
    const current = value
      ? fromISODate(value)
      : maximumDate && maximumDate < new Date()
        ? maximumDate
        : new Date();
    if (Platform.OS === "android") {
      DateTimePickerAndroid.open({
        value: current,
        mode: "date",
        minimumDate,
        maximumDate,
        onChange: (event, date) => {
          if (event.type === "set" && date) onChange(toISODate(date));
        },
      });
    } else {
      setDraft(current);
      setIosOpen(true);
    }
  }

  return (
    <View style={[styles.row, boxed && styles.box]}>
      <Pressable
        onPress={open}
        disabled={disabled}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${value ? formatDay(value, "long") : "not set"}`}
        style={({ pressed }) => [
          { flexShrink: 1 },
          boxed && { flex: 1, minHeight: 46, justifyContent: "center" },
          pressed && { opacity: 0.6 },
        ]}
      >
        <Text
          style={[styles.text, !value && styles.placeholder, textStyle]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.8}
          maxFontSizeMultiplier={1.3}
        >
          {value ? formatDay(value) : placeholder}
        </Text>
      </Pressable>

      {clearable && !!value && !disabled && (
        <Pressable
          onPress={() => onChange("")}
          hitSlop={10}
          accessibilityLabel={`Clear ${label.toLowerCase()}`}
          style={styles.clear}
        >
          <Text style={styles.clearText}>×</Text>
        </Pressable>
      )}

      {Platform.OS === "ios" && (
        <Sheet open={iosOpen} title={label} onClose={() => setIosOpen(false)}>
          <DateTimePicker
            value={draft}
            mode="date"
            display="inline"
            minimumDate={minimumDate}
            maximumDate={maximumDate}
            onChange={(_e, d) => d && setDraft(d)}
            accentColor={colors.sage}
            themeVariant="light"
          />
          <View style={styles.sheetRow}>
            <Pressable
              onPress={() => {
                setIosOpen(false);
                onChange(toISODate(draft));
              }}
              style={[styles.sheetBtn, styles.sheetDark]}
            >
              <Text style={styles.sheetDarkText}>Done</Text>
            </Pressable>
          </View>
        </Sheet>
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  box: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: colors.field,
    paddingHorizontal: 14,
  },
  clear: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "rgba(15,23,42,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  clearText: { fontSize: 14, lineHeight: 16, color: colors.slate500 },
  text: { fontSize: 15, fontWeight: "500", color: colors.navy },
  placeholder: {
    color: colors.sageDark,
    fontWeight: "500",
    textDecorationLine: "underline",
  },
  webInput: { padding: 0, minHeight: 24 },
  sheetRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  sheetBtn: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  sheetDark: { backgroundColor: colors.navy },
  sheetDarkText: { fontSize: 15, fontWeight: "600", color: colors.cream },
}));
// src/components/diary/GoalPicker.tsx
// Choose how long you'd like to read each day.

import Sheet from "@/components/book/Sheet";
import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import { saveGoal } from "@/lib/diary";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

const OPTIONS = [
  { minutes: 5, label: "A few pages" },
  { minutes: 10, label: "A short chapter" },
  { minutes: 15, label: "A steady habit" },
  { minutes: 30, label: "A proper sit-down" },
  { minutes: 60, label: "An evening with a book" },
];

export default function GoalPicker({
  open,
  onClose,
  userId,
  current,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  userId: string;
  current: number;
  onSaved: (m: number) => void;
}) {
  const [selected, setSelected] = useState(current);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (open) {
      setSelected(current);
      setError("");
    }
  }, [open, current]);

  async function save() {
    setSaving(true);
    setError("");
    try {
      await saveGoal(userId, selected);
      onSaved(selected);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Sheet
      open={open}
      title="Daily reading goal"
      subtitle="How long would you like to read each day?"
      onClose={saving ? () => {} : onClose}
    >
      <View style={{ gap: 8 }} accessibilityRole="radiogroup">
        {OPTIONS.map((o) => {
          const on = selected === o.minutes;
          return (
            <Pressable
              key={o.minutes}
              onPress={() => setSelected(o.minutes)}
              style={[styles.option, on && styles.optionOn]}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
            >
              <Text style={styles.minutes}>{o.minutes} minutes</Text>
              <Text
                style={[styles.label, on && { color: tc(colors.sageDark) }]}
                numberOfLines={1}
              >
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {!!error && <Text style={styles.error}>{error}</Text>}
      <View style={styles.footer}>
        <Pressable
          onPress={onClose}
          disabled={saving}
          style={({ pressed }) => [
            styles.btnOutline,
            pressed && { opacity: 0.7 },
          ]}
        >
          <Text style={styles.btnOutlineText}>Cancel</Text>
        </Pressable>
        <Pressable
          onPress={save}
          disabled={saving || selected === current}
          style={({ pressed }) => [
            styles.btnSage,
            (saving || selected === current) && { opacity: 0.45 },
            pressed && { opacity: 0.85 },
          ]}
        >
          {saving && <ActivityIndicator size="small" color={tc("#fff")} />}
          <Text style={styles.btnSageText}>
            {saving ? "Saving…" : "Save goal"}
          </Text>
        </Pressable>
      </View>
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  option: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: colors.field,
  },
  optionOn: { borderColor: colors.sage, backgroundColor: colors.sageSoft },
  minutes: { fontFamily: fonts.serif, fontSize: 18, color: colors.navy },
  label: { flexShrink: 1, fontSize: 13.5, color: colors.slate400 },
  error: { marginTop: 12, fontSize: 13.5, color: "#a14e43" },
  footer: { flexDirection: "row", gap: 10, marginTop: 18 },
  btnOutline: {
    flex: 1,
    minHeight: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.field,
    alignItems: "center",
    justifyContent: "center",
  },
  btnOutlineText: { fontSize: 15, fontWeight: "600", color: colors.navy },
  btnSage: {
    flex: 1.3,
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: colors.sage,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnSageText: { fontSize: 15, fontWeight: "700", color: "#fff" },
}));
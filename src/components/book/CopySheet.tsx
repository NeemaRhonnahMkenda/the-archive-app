// src/components/book/CopySheet.tsx
// Edit how you have a book (physical copy, read online, listened) and where it came from.

import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import { saveCopyDetails, type BookFormat } from "@/lib/bookFormat";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import FormatPicker from "./FormatPicker";

type Props = {
  open: boolean;
  onClose: () => void;
  bookId: string;
  userId: string;
  format: BookFormat | null;
  from: string | null;
  onSaved: (
    format: BookFormat | null,
    from: string | null,
    formatSaved: boolean,
  ) => void;
};

export default function CopySheet({
  open,
  onClose,
  bookId,
  userId,
  format,
  from,
  onSaved,
}: Props) {
  const insets = useSafeAreaInsets();
  const [f, setF] = useState<BookFormat | null>(format);
  const [where, setWhere] = useState(from ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setF(format);
    setWhere(from ?? "");
    setError("");
  }, [open, format, from]);

  const changed = f !== format || where.trim() !== (from ?? "").trim();

  async function save() {
    if (saving || !changed) return;
    setSaving(true);
    setError("");
    try {
      const formatSaved = await saveCopyDetails(bookId, userId, f, where);
      onSaved(formatSaved ? f : format, where.trim() || null, formatSaved);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const close = () => {
    if (!saving) onClose();
  };

  return (
    <Modal
      visible={open}
      transparent
      animationType="slide"
      onRequestClose={close}
      statusBarTranslucent
    >
      {/* No layout animation around the text box: it can drop the keyboard on Android */}
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessibilityLabel="Close"
        />
        <KeyboardAvoidingView behavior="padding" style={{ width: "100%" }}>
          <View style={[styles.sheet, { paddingBottom: 16 + insets.bottom }]}>
            <View style={styles.handle} />
            <Text style={styles.title}>Your copy</Text>
            <Text style={styles.subtitle}>
              How you read it, and where it came from. Only you see this.
            </Text>
            <ScrollView
              style={{ marginTop: 16 }}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 4 }}
            >
              <FormatPicker
                format={f}
                onFormat={setF}
                from={where}
                onFrom={setWhere}
              />
            </ScrollView>
            {!!error && <Text style={styles.error}>{error}</Text>}
            <View style={styles.footer}>
              <Pressable
                onPress={close}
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
                disabled={saving || !changed}
                style={({ pressed }) => [
                  styles.btnSage,
                  (saving || !changed) && { opacity: 0.45 },
                  pressed && { opacity: 0.85 },
                ]}
                accessibilityRole="button"
              >
                {saving && (
                  <ActivityIndicator size="small" color={tc("#fff")} />
                )}
                <Text style={styles.btnSageText}>
                  {saving ? "Saving…" : "Save"}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15,23,42,0.35)",
  },
  sheet: {
    backgroundColor: colors.cream,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
    maxHeight: Platform.OS === "web" ? 640 : undefined,
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(15,23,42,0.15)",
    marginBottom: 12,
  },
  title: { fontFamily: fonts.serif, fontSize: 24, color: colors.navy },
  subtitle: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 20,
    color: colors.slate500,
  },
  error: { marginTop: 10, fontSize: 13.5, color: "#a14e43" },
  footer: { flexDirection: "row", gap: 10, marginTop: 16 },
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
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  btnSageText: { fontSize: 15, fontWeight: "700", color: "#fff" },
}));
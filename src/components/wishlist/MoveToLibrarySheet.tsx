// src/components/wishlist/MoveToLibrarySheet.tsx
// "I got it": check the details, choose a status, and move the book from your
// wishlist into your library in one step (same as the website).

import DateField from "@/components/book/DateField";
import BookCover from "@/components/library/BookCover";
import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import { todayLocal } from "@/lib/book";
import type { BookStatus } from "@/lib/library";
import {
  MOVE_STATUS_OPTIONS,
  moveToLibrary,
  type WishlistItem,
} from "@/lib/wishlist";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";

type Props = {
  item: WishlistItem | null;
  onClose: () => void;
  onMoved: (
    item: WishlistItem,
    newBookId: string | null,
    title: string,
    author: string | null,
  ) => void;
};

export default function MoveToLibrarySheet({ item, onClose, onMoved }: Props) {
  const [status, setStatus] = useState<BookStatus>("want_to_read");
  const [boughtFrom, setBoughtFrom] = useState("");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [publisher, setPublisher] = useState("");
  const [published, setPublished] = useState("");
  const [pages, setPages] = useState("");
  const [binding, setBinding] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Fresh form each time a book is chosen
  useEffect(() => {
    if (!item) return;
    setStatus("want_to_read");
    setBoughtFrom("");
    setTitle(item.title);
    setAuthor(item.author ?? "");
    setPublisher(item.publisher ?? "");
    setPublished(item.published_date ?? "");
    setPages(item.pages ? String(item.pages) : "");
    setBinding(item.binding ?? "");
    setError("");
  }, [item]);

  async function confirm() {
    if (!item || saving) return;
    setError("");
    if (!title.trim()) return setError("The book needs a title.");
    const pageCount = pages.trim() ? Number(pages) : null;
    if (
      pageCount !== null &&
      (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > 100000)
    )
      return setError("Pages must be a whole number, like 320.");

    setSaving(true);
    try {
      const id = await moveToLibrary(item.id, {
        status,
        boughtFrom,
        title,
        author,
        publisher,
        published,
        pages: pageCount,
        binding,
      });
      onMoved(item, id, title.trim(), author.trim() || null);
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
      visible={!!item}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={close}
      statusBarTranslucent={Platform.OS === "android"}
    >
      <SafeAreaView
        style={styles.screen}
        edges={Platform.OS === "ios" ? ["bottom"] : ["top", "bottom"]}
      >
        {item && (
          <>
            {/* Header */}
            <View style={styles.header}>
              {Platform.OS === "ios" && <View style={styles.grabber} />}
              <View style={styles.headRow}>
                <View style={styles.cover}>
                  <BookCover
                    sources={item.cover_url ? [item.cover_url] : []}
                    title={item.title}
                    author={item.author}
                    tiny
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.title}>Move to your library</Text>
                  <Text style={styles.subtitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                </View>
                <Pressable
                  onPress={close}
                  disabled={saving}
                  hitSlop={10}
                  style={styles.close}
                  accessibilityLabel="Close"
                >
                  <Text style={styles.closeText}>×</Text>
                </Pressable>
              </View>
            </View>

            <KeyboardAvoidingView
              style={{ flex: 1 }}
              behavior="padding"
              keyboardVerticalOffset={Platform.OS === "ios" ? 60 : 0}
            >
              <ScrollView
                contentContainerStyle={styles.body}
                keyboardShouldPersistTaps="handled"
                keyboardDismissMode="on-drag"
              >
                {/* Status */}
                <View>
                  <Text style={styles.label}>Reading status</Text>
                  <View style={styles.statusRow} accessibilityRole="radiogroup">
                    {MOVE_STATUS_OPTIONS.map((o) => {
                      const on = status === o.value;
                      return (
                        <Pressable
                          key={o.value}
                          onPress={() => setStatus(o.value)}
                          style={[styles.status, on && styles.statusOn]}
                          accessibilityRole="radio"
                          accessibilityState={{ checked: on }}
                        >
                          <Text
                            style={[
                              styles.statusLabel,
                              on && { color: tc(colors.cream) },
                            ]}
                            numberOfLines={1}
                            adjustsFontSizeToFit
                            maxFontSizeMultiplier={1.2}
                          >
                            {o.label}
                          </Text>
                          <Text
                            style={[
                              styles.statusHint,
                              on && { color: tc("rgba(253,250,243,0.65)") },
                            ]}
                            numberOfLines={1}
                            maxFontSizeMultiplier={1.2}
                          >
                            {o.hint}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>

                {/* Where from */}
                <Field label="Where did you get it?" optional>
                  <TextInput
                    value={boughtFrom}
                    onChangeText={setBoughtFrom}
                    placeholder="Text Book Centre, a gift, a friend…"
                    placeholderTextColor={tc(colors.slate400)}
                    maxLength={120}
                    style={styles.input}
                    maxFontSizeMultiplier={1.3}
                  />
                </Field>

                {/* Details */}
                <View style={{ gap: 12 }}>
                  <View>
                    <Text style={styles.label}>Book details</Text>
                    <Text style={styles.hint}>
                      Check these and fill in anything missing.
                    </Text>
                  </View>
                  <Field label="Title">
                    <TextInput
                      value={title}
                      onChangeText={setTitle}
                      maxLength={500}
                      style={styles.input}
                      maxFontSizeMultiplier={1.3}
                    />
                  </Field>
                  <View style={styles.pair}>
                    <Field label="Author" flex>
                      <TextInput
                        value={author}
                        onChangeText={setAuthor}
                        placeholder="Missing"
                        placeholderTextColor={tc(colors.slate400)}
                        maxLength={300}
                        style={styles.input}
                        maxFontSizeMultiplier={1.3}
                      />
                    </Field>
                    <Field label="Publisher" flex>
                      <TextInput
                        value={publisher}
                        onChangeText={setPublisher}
                        placeholder="Missing"
                        placeholderTextColor={tc(colors.slate400)}
                        maxLength={300}
                        style={styles.input}
                        maxFontSizeMultiplier={1.3}
                      />
                    </Field>
                  </View>
                  <View style={styles.pair}>
                    <Field label="Published" flex>
                      <DateField
                        boxed
                        value={published || null}
                        max={todayLocal()}
                        onChange={setPublished}
                        label="Published"
                        placeholder="Add date"
                      />
                    </Field>
                    <Field label="Pages" small>
                      <TextInput
                        value={pages}
                        onChangeText={(v) => setPages(v.replace(/\D/g, ""))}
                        placeholder="—"
                        placeholderTextColor={tc(colors.slate400)}
                        keyboardType="number-pad"
                        maxLength={6}
                        style={styles.input}
                        maxFontSizeMultiplier={1.3}
                      />
                    </Field>
                  </View>
                  <Field label="Binding">
                    <TextInput
                      value={binding}
                      onChangeText={setBinding}
                      placeholder="Paperback"
                      placeholderTextColor={tc(colors.slate400)}
                      maxLength={100}
                      style={styles.input}
                      maxFontSizeMultiplier={1.3}
                    />
                  </Field>
                  {!!(item.isbn_13 || item.isbn_10) && (
                    <Text style={styles.hint}>
                      ISBN {item.isbn_13 || item.isbn_10}
                    </Text>
                  )}
                </View>

                {!!error && (
                  <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{error}</Text>
                  </View>
                )}
              </ScrollView>

              <View style={styles.footer}>
                <Pressable
                  onPress={close}
                  disabled={saving}
                  style={({ pressed }) => [
                    styles.btnGhost,
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Text style={styles.btnGhostText}>Cancel</Text>
                </Pressable>
                <Pressable
                  onPress={confirm}
                  disabled={saving}
                  style={({ pressed }) => [
                    styles.btnSage,
                    (pressed || saving) && { opacity: 0.85 },
                  ]}
                  accessibilityRole="button"
                >
                  {saving && (
                    <ActivityIndicator size="small" color={tc("#fff")} />
                  )}
                  <Text style={styles.btnSageText}>
                    {saving ? "Moving…" : "Move to library"}
                  </Text>
                </Pressable>
              </View>
            </KeyboardAvoidingView>
          </>
        )}
      </SafeAreaView>
    </Modal>
  );
}

function Field({
  label,
  optional,
  flex,
  small,
  children,
}: {
  label: string;
  optional?: boolean;
  flex?: boolean;
  small?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View style={[flex && { flex: 1, minWidth: 0 }, small && { width: 96 }]}>
      <View style={styles.labelRow}>
        <Text style={styles.fieldLabel}>{label}</Text>
        {optional && <Text style={styles.optional}>Optional</Text>}
      </View>
      {children}
    </View>
  );
}

const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: colors.cream },
  header: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(15,23,42,0.06)",
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(15,23,42,0.15)",
    marginBottom: 12,
  },
  headRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  cover: {
    width: 48,
    aspectRatio: 2 / 3,
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 24,
    lineHeight: 30,
    color: colors.navy,
  },
  subtitle: { marginTop: 2, fontSize: 14, color: colors.slate500 },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(15,23,42,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { fontSize: 22, lineHeight: 24, color: colors.slate500 },
  body: { padding: 20, gap: 22, paddingBottom: 30 },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.slate600,
    marginBottom: 8,
  },
  hint: {
    marginTop: -4,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors.slate400,
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 6,
  },
  fieldLabel: { fontSize: 12.5, color: colors.slate500 },
  optional: { fontSize: 12, color: colors.slate400 },
  statusRow: { flexDirection: "row", gap: 8 },
  status: {
    flex: 1,
    minWidth: 0,
    minHeight: 60,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    justifyContent: "center",
    alignItems: "center",
  },
  statusOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  statusLabel: { fontSize: 14, fontWeight: "600", color: colors.navy },
  statusHint: { marginTop: 2, fontSize: 11.5, color: colors.slate400 },
  input: {
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: colors.field,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    color: colors.navy,
    includeFontPadding: false,
  },
  pair: { flexDirection: "row", gap: 10 },
  errorBox: {
    borderRadius: 14,
    backgroundColor: "#fbefed",
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.2)",
    padding: 12,
  },
  errorText: { fontSize: 14, color: "#a14e43" },
  footer: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.06)",
    backgroundColor: colors.cream,
  },
  btnGhost: {
    minHeight: 50,
    paddingHorizontal: 20,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
  },
  btnGhostText: { fontSize: 15, color: colors.slate600 },
  btnSage: {
    flex: 1,
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: colors.sage,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnSageText: { color: "#fff", fontSize: 15.5, fontWeight: "600" },
}));
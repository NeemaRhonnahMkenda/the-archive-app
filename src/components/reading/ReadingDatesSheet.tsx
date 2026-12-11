// src/components/reading/ReadingDatesSheet.tsx
// Add or fix the day you started and finished your books, a few at a time.
// Diary-based guesses are pre-filled so you can just confirm them.

import DateField from "@/components/book/DateField";
import BookCover from "@/components/library/BookCover";
import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  daysBetween,
  saveReadingDates,
  todayISO,
  type ShelfBook,
} from "@/lib/shelf";
import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, SlideInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type Saved = (
  bookId: string,
  startedOn: string | null,
  finishedOn: string | null,
) => void;

function Row({
  book,
  userId,
  onSaved,
}: {
  book: ShelfBook;
  userId: string;
  onSaved: Saved;
}) {
  const [start, setStart] = useState(
    book.savedStartedOn ?? book.startedOn ?? "",
  );
  const [finish, setFinish] = useState(
    book.savedFinishedOn ?? book.finishedOn ?? "",
  );
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const [error, setError] = useState("");

  const changed =
    start !== (book.savedStartedOn ?? "") ||
    finish !== (book.savedFinishedOn ?? "");
  const invalid = !!start && !!finish && finish < start;
  const guessed =
    (!book.savedStartedOn && !!book.startedOn) ||
    (!book.savedFinishedOn && !!book.finishedOn);
  const disabled =
    invalid ||
    state === "saving" ||
    (!changed && !guessed) ||
    (!start && !finish);
  const savedState = state === "saved" && !changed;

  async function save() {
    setState("saving");
    setError("");
    try {
      await saveReadingDates(userId, book.id, start || null, finish || null);
      onSaved(book.id, start || null, finish || null);
      setState("saved");
    } catch (e) {
      setError((e as Error).message);
      setState("error");
    }
  }

  const days = start && finish && !invalid ? daysBetween(start, finish) : null;

  return (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <View style={styles.cover}>
          <BookCover
            sources={book.covers}
            title={book.title}
            author={null}
            tiny
          />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.title} numberOfLines={1}>
            {book.title}
          </Text>
          <Text style={styles.meta} numberOfLines={1}>
            {book.author ?? "Unknown author"}
            {book.pages ? ` · ${book.pages} pages` : ""}
          </Text>
        </View>
        {days != null && (
          <View style={styles.daysPill}>
            <Text style={styles.daysText}>
              {days} {days === 1 ? "day" : "days"}
            </Text>
          </View>
        )}
      </View>

      <View style={styles.fields}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.label}>Started</Text>
          <DateField
            boxed
            value={start || null}
            max={finish || todayISO()}
            onChange={(v) => {
              setStart(v);
              setState("idle");
            }}
            label={`Started ${book.title}`}
            placeholder="Add date"
          />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.label}>Finished</Text>
          <DateField
            boxed
            value={finish || null}
            min={start || null}
            max={todayISO()}
            onChange={(v) => {
              setFinish(v);
              setState("idle");
            }}
            label={`Finished ${book.title}`}
            placeholder="Add date"
          />
        </View>
      </View>

      <Pressable
        onPress={save}
        disabled={disabled}
        style={({ pressed }) => [
          styles.btn,
          savedState ? styles.btnSaved : styles.btnDark,
          disabled && !savedState && { opacity: 0.4 },
          pressed && { opacity: 0.8 },
        ]}
        accessibilityRole="button"
      >
        {state === "saving" && (
          <ActivityIndicator size="small" color={tc(colors.cream)} />
        )}
        <Text style={savedState ? styles.btnSavedText : styles.btnDarkText}>
          {savedState ? "Saved ✓" : guessed && !changed ? "Confirm" : "Save"}
        </Text>
      </Pressable>

      {guessed && state !== "saved" && (
        <Text style={styles.hint}>
          We filled this in from your diary. If it looks right, tap Confirm.
        </Text>
      )}
      {invalid && (
        <Text style={styles.error}>
          The finish date can&apos;t be before the start.
        </Text>
      )}
      {!!error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

export default function ReadingDatesSheet({
  open,
  onClose,
  userId,
  books,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  userId: string;
  books: ShelfBook[];
  onSaved: Saved;
}) {
  const insets = useSafeAreaInsets();
  const [showAll, setShowAll] = useState(false);
  // Decided when the sheet opens, so a row you've just saved stays in place
  const [missingIds, setMissingIds] = useState<string[]>([]);
  useEffect(() => {
    if (!open) return;
    setShowAll(false);
    setMissingIds(
      books
        .filter((b) => !b.savedStartedOn || !b.savedFinishedOn)
        .map((b) => b.id),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const byId = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const missing = missingIds
    .map((id) => byId.get(id))
    .filter((b): b is ShelfBook => !!b);
  const list = showAll ? books : missing;

  return (
    <Modal
      visible={open}
      transparent
      animationType="none"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <Animated.View entering={FadeIn.duration(180)} style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Close"
        />
        <Animated.View
          entering={SlideInDown.duration(280)}
          style={[
            styles.sheet,
            { paddingBottom: insets.bottom + 12, maxHeight: "92%" },
          ]}
        >
          <View style={styles.handle} />
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.sheetTitle}>Reading dates</Text>
              <Text style={styles.sheetSub}>
                When you started and finished each book. A rough date is fine,
                it just helps your pace stats.
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={styles.close}
              accessibilityLabel="Close"
            >
              <Text style={styles.closeText}>×</Text>
            </Pressable>
          </View>

          <ScrollView
            style={{ flexShrink: 1 }}
            contentContainerStyle={{ padding: 16, gap: 12 }}
            keyboardShouldPersistTaps="handled"
          >
            {list.length === 0 ? (
              <View style={{ paddingVertical: 36, alignItems: "center" }}>
                <Text
                  style={[
                    styles.sheetTitle,
                    { fontSize: 20, textAlign: "center" },
                  ]}
                >
                  Every finished book has its dates
                </Text>
                <Text style={[styles.sheetSub, { textAlign: "center" }]}>
                  Your pace stats are as accurate as they can be.
                </Text>
              </View>
            ) : (
              list.map((b) => (
                <Row key={b.id} book={b} userId={userId} onSaved={onSaved} />
              ))
            )}
            {books.length > missing.length && (
              <Pressable
                onPress={() => setShowAll((v) => !v)}
                hitSlop={8}
                style={{ alignSelf: "flex-start", marginTop: 4 }}
              >
                <Text style={styles.toggle}>
                  {showAll
                    ? "Only books missing dates"
                    : `Show all ${books.length} finished books`}
                </Text>
              </Pressable>
            )}
          </ScrollView>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(15,23,42,0.45)",
  },
  sheet: {
    backgroundColor: colors.cream,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(15,23,42,0.15)",
    marginBottom: 10,
  },
  header: {
    flexDirection: "row",
    gap: 12,
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(15,23,42,0.06)",
  },
  sheetTitle: {
    fontFamily: fonts.serif,
    fontSize: 24,
    lineHeight: 31,
    color: colors.navy,
  },
  sheetSub: {
    marginTop: 4,
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.slate500,
  },
  close: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(15,23,42,0.05)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { fontSize: 20, lineHeight: 22, color: colors.slate500 },

  row: {
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
    padding: 14,
    gap: 12,
  },
  rowHead: { flexDirection: "row", alignItems: "center", gap: 12 },
  cover: {
    width: 38,
    aspectRatio: 2 / 3,
    borderRadius: 5,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 16,
    lineHeight: 21,
    color: colors.navy,
  },
  meta: { fontSize: 12, color: colors.slate500 },
  daysPill: {
    borderRadius: 12,
    backgroundColor: colors.sageSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  daysText: { fontSize: 12, fontWeight: "600", color: colors.sageDark },
  fields: { flexDirection: "row", gap: 10 },
  label: {
    fontSize: 12,
    fontWeight: "500",
    color: colors.slate500,
    marginBottom: 5,
  },
  btn: {
    minHeight: 46,
    paddingVertical: 10,
    borderRadius: 23,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnDark: { backgroundColor: colors.navy },
  btnDarkText: { color: colors.cream, fontSize: 14.5, fontWeight: "600" },
  btnSaved: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
  },
  btnSavedText: { color: colors.sageDark, fontSize: 14.5, fontWeight: "600" },
  hint: { fontSize: 11.5, lineHeight: 16, color: "#a47a25" },
  error: { fontSize: 12.5, color: "#a14e43" },
  toggle: {
    fontSize: 14,
    fontWeight: "500",
    color: colors.slate500,
    textDecorationLine: "underline",
  },
}));
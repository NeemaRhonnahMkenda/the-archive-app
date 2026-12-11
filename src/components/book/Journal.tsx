// src/components/book/Journal.tsx
// The reading journal: a composer for new notes, then your notes newest first or in book order.

import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  deleteNote,
  digitsOnly,
  formatDay,
  insertNote,
  locationLabel,
  parsePage,
  sortByPage,
  sortByRecent,
  todayLocal,
  updateNote,
  type JournalEntry,
} from "@/lib/book";
import { showAlert } from "@/lib/dialog";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import DateField from "./DateField";
import PaperInput from "./PaperInput";

type Props = {
  userId: string;
  bookId: string;
  entries: JournalEntry[];
  setEntries: React.Dispatch<React.SetStateAction<JournalEntry[]>>;
  showToast: (type: "success" | "error", message: string) => void;
  onDirtyChange: (dirty: boolean) => void;
  focusSignal: number; // bump to put the cursor in the composer
};

type SortMode = "recent" | "page";

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export default function Journal({
  userId,
  bookId,
  entries,
  setEntries,
  showToast,
  onDirtyChange,
  focusSignal,
}: Props) {
  // Chapter and page carry over from your latest note
  const [date, setDate] = useState(todayLocal());
  const [chapter, setChapter] = useState(
    () => sortByRecent(entries)[0]?.chapter ?? "",
  );
  const [page, setPage] = useState(() => {
    const p = sortByRecent(entries)[0]?.page_number;
    return p != null ? String(p) : "";
  });
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const textRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    onDirtyChange(text.trim().length > 0 || editingId !== null);
  }, [text, editingId, onDirtyChange]);

  useEffect(() => {
    if (focusSignal) setTimeout(() => textRef.current?.focus(), 350);
  }, [focusSignal]);

  const sorted = useMemo(
    () => (sortMode === "page" ? sortByPage(entries) : sortByRecent(entries)),
    [entries, sortMode],
  );
  const parsed = parsePage(page);
  const where = locationLabel(
    chapter.trim() || null,
    parsed === "invalid" ? null : parsed,
  );

  async function save() {
    if (saving) return;
    setError("");
    if (!text.trim())
      return setError("Write something before saving your note.");
    if (!date) return setError("Choose a date for this note.");
    if (parsed === "invalid")
      return setError("Page must be a whole number, like 143.");

    setSaving(true);
    const ch = chapter.trim() || null;
    const { data, error: err } = await insertNote(userId, bookId, {
      entry_date: date,
      content: text.trim(),
      chapter: ch,
      page_number: parsed,
    });
    setSaving(false);

    if (err || !data) {
      console.warn("Note save failed:", err?.message);
      setError("Your note couldn't be saved. Try again.");
      return;
    }
    setEntries((cur) => [data as JournalEntry, ...cur]);
    setText("");
    const at = locationLabel(ch, parsed);
    showToast("success", at ? `Note saved at ${lower(at)}.` : "Note saved.");
  }

  function confirmDelete(entry: JournalEntry) {
    showAlert("Delete this note?", "This can't be undone.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          const previous = entries;
          setEntries((cur) => cur.filter((e) => e.id !== entry.id));
          const err = await deleteNote(userId, entry.id);
          if (err) {
            setEntries(previous);
            showToast("error", "The note couldn't be deleted. Try again.");
          } else showToast("success", "Note deleted.");
        },
      },
    ]);
  }

  return (
    <View style={{ gap: 22 }}>
      {/* ---------- Composer ---------- */}
      <View style={styles.card}>
        <View>
          <Text style={styles.h2}>New note</Text>
          <Text style={styles.sub}>
            Jot down a moment, a quote or a theory.
          </Text>
        </View>

        <View style={styles.pair}>
          <Field label="Chapter" flex={1.4}>
            <TextInput
              value={chapter}
              onChangeText={setChapter}
              placeholder="12 or Prologue"
              placeholderTextColor={tc(colors.slate400)}
              style={styles.input}
              maxLength={60}
              returnKeyType="next"
            />
          </Field>
          <Field label="Page" flex={1}>
            <TextInput
              value={page}
              onChangeText={(v) => setPage(digitsOnly(v))}
              placeholder="143"
              placeholderTextColor={tc(colors.slate400)}
              keyboardType="number-pad"
              style={styles.input}
              maxLength={6}
            />
          </Field>
        </View>

        <PaperInput
          ref={textRef}
          value={text}
          onChangeText={setText}
          placeholder="What's on your mind at this point in the book?"
          minLines={6}
          accessibilityLabel="Your note"
        />

        <Field label="Date" flex={1}>
          <DateField
            boxed
            value={date}
            onChange={(v) => setDate(v || todayLocal())}
            max={todayLocal()}
            label="Date of this note"
          />
        </Field>

        {!!error && <Text style={styles.error}>{error}</Text>}

        <View style={{ gap: 8 }}>
          <Pressable
            onPress={save}
            disabled={saving}
            style={({ pressed }) => [
              styles.btnDark,
              (pressed || saving) && { opacity: 0.8 },
            ]}
            accessibilityRole="button"
            accessibilityHint={where ? `Saves at ${lower(where)}` : undefined}
          >
            {saving && (
              <ActivityIndicator size="small" color={tc(colors.cream)} />
            )}
            <Text
              style={styles.btnDarkText}
              numberOfLines={1}
              maxFontSizeMultiplier={1.25}
            >
              {saving ? "Saving…" : "Save note"}
            </Text>
          </Pressable>
          <Text style={styles.footnote} maxFontSizeMultiplier={1.25}>
            {where ? `Saves at ${lower(where)}. ` : ""}Private to you. Chapter
            and page carry over to your next note.
          </Text>
        </View>
      </View>

      {/* ---------- Notes ---------- */}
      {entries.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyMark}>
            <Text style={styles.emptyMarkText}>A</Text>
          </View>
          <Text style={styles.emptyTitle}>No notes yet</Text>
          <Text style={styles.emptyText}>
            Add the chapter or page with each note, and you&apos;ll be able to
            read your thoughts back in book order.
          </Text>
          <Pressable onPress={() => textRef.current?.focus()} hitSlop={8}>
            <Text style={styles.link}>Write your first note</Text>
          </Pressable>
        </View>
      ) : (
        <View>
          <View style={styles.listHead}>
            <Text style={styles.h3}>
              {entries.length} {entries.length === 1 ? "note" : "notes"}
            </Text>
            <View
              style={styles.segment}
              accessibilityRole="radiogroup"
              accessibilityLabel="Sort notes"
            >
              {(["recent", "page"] as const).map((m) => {
                const on = sortMode === m;
                return (
                  <Pressable
                    key={m}
                    onPress={() => setSortMode(m)}
                    style={[styles.segBtn, on && styles.segOn]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                  >
                    <Text
                      style={[styles.segText, on && styles.segTextOn]}
                      maxFontSizeMultiplier={1.2}
                    >
                      {m === "recent" ? "Newest first" : "Book order"}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={{ gap: 12 }}>
            {sorted.map((entry) =>
              editingId === entry.id ? (
                <EditNote
                  key={entry.id}
                  entry={entry}
                  userId={userId}
                  onCancel={() => setEditingId(null)}
                  onSaved={(saved) => {
                    setEntries((cur) =>
                      cur.map((e) => (e.id === saved.id ? saved : e)),
                    );
                    setEditingId(null);
                    showToast("success", "Note updated.");
                  }}
                />
              ) : (
                <NoteCard
                  key={entry.id}
                  entry={entry}
                  onEdit={() => setEditingId(entry.id)}
                  onDelete={() => confirmDelete(entry)}
                  disabled={editingId !== null}
                />
              ),
            )}
          </View>
        </View>
      )}
    </View>
  );
}

// ============================================================

function Field({
  label,
  flex,
  children,
}: {
  label: string;
  flex: number;
  children: React.ReactNode;
}) {
  return (
    <View style={{ flex }}>
      <Text style={styles.fieldLabel} maxFontSizeMultiplier={1.2}>
        {label}
      </Text>
      {children}
    </View>
  );
}

function NoteCard({
  entry,
  onEdit,
  onDelete,
  disabled,
}: {
  entry: JournalEntry;
  onEdit: () => void;
  onDelete: () => void;
  disabled: boolean;
}) {
  const where = locationLabel(entry.chapter, entry.page_number);
  const edited =
    entry.updated_at &&
    entry.updated_at.slice(0, 16) !== entry.created_at.slice(0, 16);
  return (
    <View style={styles.note}>
      <View style={styles.noteHead}>
        <View style={styles.bubble}>
          {entry.page_number != null ? (
            <Text
              maxFontSizeMultiplier={1}
              style={[
                styles.bubbleText,
                entry.page_number > 999 && { fontSize: 10 },
              ]}
            >
              {entry.page_number > 9999 ? "p." : entry.page_number}
            </Text>
          ) : (
            <View style={styles.bubbleDot} />
          )}
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.noteWhere} numberOfLines={2}>
            {where || "A note"}
          </Text>
          <Text style={styles.noteDate}>
            {formatDay(entry.entry_date, "long")}
            {edited ? " · edited" : ""}
          </Text>
        </View>
      </View>
      <Text style={styles.noteBody} selectable>
        {entry.content}
      </Text>
      <View style={styles.noteActions}>
        <Pressable
          onPress={onEdit}
          disabled={disabled}
          hitSlop={8}
          style={disabled && { opacity: 0.4 }}
        >
          <Text style={styles.noteAction}>Edit</Text>
        </Pressable>
        <Pressable
          onPress={onDelete}
          disabled={disabled}
          hitSlop={8}
          style={disabled && { opacity: 0.4 }}
        >
          <Text style={[styles.noteAction, { color: tc("#a14e43") }]}>
            Delete
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function EditNote({
  entry,
  userId,
  onCancel,
  onSaved,
}: {
  entry: JournalEntry;
  userId: string;
  onCancel: () => void;
  onSaved: (e: JournalEntry) => void;
}) {
  const [text, setText] = useState(entry.content);
  const [chapter, setChapter] = useState(entry.chapter ?? "");
  const [page, setPage] = useState(
    entry.page_number != null ? String(entry.page_number) : "",
  );
  const [date, setDate] = useState(entry.entry_date);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function save() {
    setError("");
    if (!text.trim())
      return setError(
        "A note can't be empty. Delete it instead if you no longer need it.",
      );
    const p = parsePage(page);
    if (p === "invalid")
      return setError("Page must be a whole number, like 143.");
    setSaving(true);
    const { data, error: err } = await updateNote(userId, entry.id, {
      content: text.trim(),
      chapter: chapter.trim() || null,
      page_number: p,
      entry_date: date || todayLocal(),
    });
    setSaving(false);
    if (err || !data) {
      console.warn("Note update failed:", err?.message);
      return setError("Your changes couldn't be saved. Try again.");
    }
    onSaved(data as JournalEntry);
  }

  return (
    <View style={[styles.note, styles.noteEditing]}>
      <View style={styles.pair}>
        <Field label="Chapter" flex={1.4}>
          <TextInput
            value={chapter}
            onChangeText={setChapter}
            placeholder="12 or Prologue"
            placeholderTextColor={tc(colors.slate400)}
            style={styles.input}
            maxLength={60}
          />
        </Field>
        <Field label="Page" flex={1}>
          <TextInput
            value={page}
            onChangeText={(v) => setPage(digitsOnly(v))}
            placeholder="143"
            placeholderTextColor={tc(colors.slate400)}
            keyboardType="number-pad"
            style={styles.input}
            maxLength={6}
          />
        </Field>
      </View>
      <PaperInput
        value={text}
        onChangeText={setText}
        minLines={4}
        accessibilityLabel="Edit note"
      />
      <Field label="Date" flex={1}>
        <DateField
          boxed
          value={date}
          onChange={(v) => setDate(v || entry.entry_date)}
          max={todayLocal()}
          label="Date of this note"
        />
      </Field>
      {!!error && <Text style={styles.error}>{error}</Text>}
      <View style={styles.pair}>
        <Pressable
          onPress={onCancel}
          style={({ pressed }) => [
            styles.btnOutline,
            { flex: 1 },
            pressed && { opacity: 0.7 },
          ]}
        >
          <Text style={styles.btnOutlineText}>Cancel</Text>
        </Pressable>
        <Pressable
          onPress={save}
          disabled={saving}
          style={({ pressed }) => [
            styles.btnDark,
            { flex: 1, marginTop: 0 },
            (pressed || saving) && { opacity: 0.8 },
          ]}
        >
          {saving && (
            <ActivityIndicator size="small" color={tc(colors.cream)} />
          )}
          <Text style={styles.btnDarkText}>
            {saving ? "Saving…" : "Save changes"}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

// ============================================================

const styles = themedStyles(() => ({
  card: {
    borderRadius: 26,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
    padding: 18,
    gap: 14,
    shadowColor: colors.navy,
    shadowOpacity: 0.06,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 2,
  },
  h2: { fontFamily: fonts.serif, fontSize: 24, color: colors.navy },
  sub: { marginTop: 4, fontSize: 14, lineHeight: 20, color: colors.slate500 },
  pair: { flexDirection: "row", gap: 10 },
  fieldLabel: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1,
    textTransform: "uppercase",
    color: colors.slate400,
    marginBottom: 6,
  },
  input: {
    minHeight: 48,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: "#fff",
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.navy,
    includeFontPadding: false,
  },
  error: { fontSize: 13, color: "#a14e43" },
  btnDark: {
    minHeight: 50,
    paddingVertical: 12,
    borderRadius: 25,
    backgroundColor: colors.navy,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 16,
  },
  btnDarkText: { color: colors.cream, fontSize: 15, fontWeight: "600" },
  btnOutline: {
    minHeight: 50,
    paddingVertical: 12,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  btnOutlineText: { color: colors.slate600, fontSize: 15, fontWeight: "600" },
  footnote: {
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.slate400,
    textAlign: "center",
  },

  empty: {
    borderRadius: 26,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(15,23,42,0.14)",
    backgroundColor: colors.card,
    padding: 28,
    alignItems: "center",
  },
  emptyMark: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.lilacSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyMarkText: { fontFamily: fonts.serif, fontSize: 24, color: colors.lilac },
  emptyTitle: { fontFamily: fonts.serif, fontSize: 22, color: colors.navy },
  emptyText: {
    marginTop: 8,
    fontSize: 14,
    lineHeight: 22,
    color: colors.slate500,
    textAlign: "center",
    maxWidth: 300,
  },
  link: {
    marginTop: 18,
    fontSize: 14,
    fontWeight: "600",
    color: colors.sageDark,
    textDecorationLine: "underline",
  },

  listHead: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 14,
    columnGap: 10,
    rowGap: 10,
  },
  h3: { fontFamily: fonts.serif, fontSize: 20, color: colors.navy },
  segment: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 20,
    backgroundColor: "rgba(15,23,42,0.05)",
  },
  segBtn: {
    paddingHorizontal: 12,
    minHeight: 32,
    paddingVertical: 6,
    borderRadius: 16,
    justifyContent: "center",
  },
  segOn: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
  segText: { fontSize: 12, color: colors.slate500 },
  segTextOn: { color: colors.navy, fontWeight: "600" },

  note: {
    borderRadius: 22,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
    padding: 16,
    gap: 12,
  },
  noteEditing: {
    borderColor: "rgba(122,148,124,0.45)",
    backgroundColor: "#fff",
  },
  noteHead: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  bubble: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.sageSoft,
    borderWidth: 1,
    borderColor: "rgba(122,148,124,0.25)",
    alignItems: "center",
    justifyContent: "center",
  },
  bubbleText: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.sageDark,
    includeFontPadding: false,
  },
  bubbleDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.sage,
  },
  noteWhere: {
    fontFamily: fonts.serif,
    fontSize: 17,
    lineHeight: 23,
    color: colors.navy,
  },
  noteDate: { marginTop: 1, fontSize: 12, color: colors.slate400 },
  noteBody: { fontSize: 15, lineHeight: 26, color: "#334155" },
  noteActions: {
    flexDirection: "row",
    gap: 20,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.06)",
  },
  noteAction: { fontSize: 13, fontWeight: "600", color: colors.slate500 },
}));
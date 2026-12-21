// src/components/diary/LogSessionSheet.tsx
// Log a new reading session, or edit one. Same rules as the website:
// picks up where you last stopped (session or journal note), quick times,
// "I finished this book", and moves a want-to-read book to Currently reading.

import DateField from "@/components/book/DateField";
import PaperInput from "@/components/book/PaperInput";
import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  fetchLastPosition,
  formatMinutes,
  locationLabel,
  parseWholeNumber,
  saveSession,
  setBookStatus,
  sortBooksForPicker,
  STATUS_LABEL,
  type BookOption,
  type ReadingSession,
  type SessionDraft,
  type SessionInput,
} from "@/lib/diary";
import { goToMainPage } from "@/lib/nav";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { SafeAreaView } from "react-native-safe-area-context";
import BookThumb from "./BookThumb";

const QUICK_MINUTES = [15, 30, 45, 60, 90];
const MAX_THOUGHTS = 2000;

/** 90 → { hours: "1", minutes: "30" }; 45 → { hours: "", minutes: "45" } */
function splitDuration(total: number) {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return { hours: h ? String(h) : "", minutes: m || !h ? String(m) : "" };
}
const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);
const digits = (v: string) => v.replace(/[^\d]/g, "");

export interface BookStatusChange {
  id: string;
  status: string;
}

type Props = {
  open: boolean;
  onClose: () => void;
  userId: string;
  books: BookOption[];
  today: string;
  initial?: ReadingSession | null; // editing
  draft?: SessionDraft | null; // prefilled (e.g. from a journal day)
  defaultBookId?: string | null;
  onSaved: (
    session: ReadingSession,
    bookChange: BookStatusChange | null,
  ) => void;
};

export default function LogSessionSheet({
  open,
  onClose,
  userId,
  books,
  today,
  initial = null,
  draft = null,
  defaultBookId = null,
  onSaved,
}: Props) {
  const { width } = useWindowDimensions();
  const wide = width >= 600;
  const isEdit = !!initial;
  const sortedBooks = useMemo(() => sortBooksForPicker(books), [books]);

  const [bookId, setBookId] = useState("");
  const [bookQuery, setBookQuery] = useState("");
  const [startChapter, setStartChapter] = useState("");
  const [startPage, setStartPage] = useState("");
  const [endChapter, setEndChapter] = useState("");
  const [endPage, setEndPage] = useState("");
  const [hours, setHours] = useState("");
  const [minutes, setMinutes] = useState("");
  const [date, setDate] = useState(today);
  const [thoughts, setThoughts] = useState("");
  const [finished, setFinished] = useState(false);
  const [prefillNote, setPrefillNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Don't overwrite a start position that's prefilled or typed by you
  const startTouched = useRef(false);

  // ---------- Reset when opened ----------
  useEffect(() => {
    if (!open) return;
    setError("");
    setBookQuery("");
    setPrefillNote("");
    setFinished(false);
    startTouched.current = false;

    if (initial) {
      const d = splitDuration(initial.minutes_read);
      setBookId(initial.book_id);
      setStartChapter(initial.start_chapter ?? "");
      setStartPage(
        initial.start_page != null ? String(initial.start_page) : "",
      );
      setEndChapter(initial.end_chapter ?? "");
      setEndPage(initial.end_page != null ? String(initial.end_page) : "");
      setHours(d.hours);
      setMinutes(d.minutes);
      setDate(initial.session_date);
      setThoughts(initial.thoughts ?? "");
      return;
    }
    if (draft) {
      startTouched.current = true; // keep the journal's positions
      setBookId(draft.book_id);
      setStartChapter(draft.start_chapter ?? "");
      setStartPage(draft.start_page != null ? String(draft.start_page) : "");
      setEndChapter(draft.end_chapter ?? "");
      setEndPage(draft.end_page != null ? String(draft.end_page) : "");
      setHours("");
      setMinutes("");
      setDate(draft.session_date);
      setThoughts(draft.thoughts ?? "");
      setPrefillNote(
        "Filled in from your journal notes. Add how long you read.",
      );
      return;
    }
    setBookId(
      books.some((b) => b.id === defaultBookId)
        ? defaultBookId!
        : (sortedBooks[0]?.id ?? ""),
    );
    setStartChapter("");
    setStartPage("");
    setEndChapter("");
    setEndPage("");
    setHours("");
    setMinutes("");
    setDate(today);
    setThoughts("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // ---------- Pick up where you last stopped ----------
  useEffect(() => {
    if (!open || isEdit || !bookId || startTouched.current) return;
    let cancelled = false;
    setPrefillNote("");
    fetchLastPosition(bookId)
      .then((last) => {
        if (cancelled || startTouched.current) return;
        setStartChapter(last?.chapter ?? "");
        setStartPage(last?.page != null ? String(last.page) : "");
        const where = last ? locationLabel(last.chapter, last.page) : "";
        if (where)
          setPrefillNote(
            `You were at ${lowerFirst(where)} ${last!.source === "journal" ? "in your journal" : "last session"}.`,
          );
      })
      .catch((e) => console.warn("Couldn't load last position:", e?.message));
    return () => {
      cancelled = true;
    };
  }, [open, isEdit, bookId]);

  // ---------- Derived ----------
  const selectedBook = books.find((b) => b.id === bookId) ?? null;
  const visibleBooks = useMemo(() => {
    const term = bookQuery.trim().toLowerCase();
    if (!term) return sortedBooks;
    return sortedBooks.filter(
      (b) =>
        b.title.toLowerCase().includes(term) ||
        (b.author ?? "").toLowerCase().includes(term),
    );
  }, [sortedBooks, bookQuery]);

  const parsedHours = parseWholeNumber(hours, 0, 24);
  const parsedMinutes = parseWholeNumber(minutes, 0, 600);
  const totalMinutes =
    (parsedHours === "invalid" ? 0 : (parsedHours ?? 0) * 60) +
    (parsedMinutes === "invalid" ? 0 : (parsedMinutes ?? 0));
  const parsedStart = parseWholeNumber(startPage, 0, 100000);
  const parsedEnd = parseWholeNumber(endPage, 0, 100000);
  const pagePreview =
    typeof parsedStart === "number" &&
    typeof parsedEnd === "number" &&
    parsedEnd >= parsedStart
      ? parsedEnd - parsedStart
      : null;
  const willStartReading =
    !isEdit &&
    !finished &&
    (selectedBook?.status === "want_to_read" || !selectedBook?.status);

  function quick(total: number) {
    const d = splitDuration(total);
    setHours(d.hours);
    setMinutes(d.minutes);
  }
  function changeBook(id: string) {
    if (id === bookId) return;
    startTouched.current = false; // new book: fetch its last position
    setBookId(id);
  }
  function touchStart() {
    startTouched.current = true;
    setPrefillNote("");
  }

  // ---------- Save ----------
  async function submit() {
    if (saving) return;
    setError("");
    if (!bookId) return setError("Choose the book you read.");
    if (parsedStart === "invalid" || parsedEnd === "invalid")
      return setError("Pages must be whole numbers, like 143.");
    if (
      typeof parsedStart === "number" &&
      typeof parsedEnd === "number" &&
      parsedEnd < parsedStart
    )
      return setError(
        "The page you stopped on is before the page you started on.",
      );
    if (parsedHours === "invalid" || parsedMinutes === "invalid")
      return setError("Enter the time as whole hours and minutes.");
    if (totalMinutes < 1) return setError("Add how long you read for.");
    if (totalMinutes > 1440)
      return setError("A session can't be longer than 24 hours.");
    if (!date) return setError("Choose the day you read.");
    if (date > today)
      return setError("That day hasn't happened yet. Choose today or earlier.");

    const payload: SessionInput = {
      book_id: bookId,
      session_date: date,
      start_chapter: startChapter.trim() || null,
      start_page: parsedStart,
      end_chapter: endChapter.trim() || null,
      end_page: parsedEnd,
      minutes_read: totalMinutes,
      thoughts: thoughts.trim() || null,
    };

    setSaving(true);
    try {
      const saved = await saveSession(userId, payload, initial?.id);
      // Move the book along the shelf: finished, or from want-to-read to reading
      let bookChange: BookStatusChange | null = null;
      const nextStatus = finished
        ? "finished"
        : willStartReading
          ? "reading"
          : null;
      if (
        nextStatus &&
        selectedBook &&
        nextStatus !== selectedBook.status &&
        (await setBookStatus(userId, bookId, nextStatus))
      )
        bookChange = { id: bookId, status: nextStatus };
      onSaved(saved, bookChange);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const close = () => {
    if (!saving) onClose();
  };

  const positionGroups = [
    {
      title: "Started at",
      chapter: startChapter,
      page: startPage,
      onChapter: (v: string) => (touchStart(), setStartChapter(v)),
      onPage: (v: string) => (touchStart(), setStartPage(digits(v))),
      ph: ["4", "120"],
    },
    {
      title: "Stopped at",
      chapter: endChapter,
      page: endPage,
      onChapter: setEndChapter,
      onPage: (v: string) => setEndPage(digits(v)),
      ph: ["6", "168"],
    },
  ];

  return (
    <Modal
      visible={open}
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={close}
      statusBarTranslucent={Platform.OS === "android"}
    >
      <SafeAreaView
        style={styles.screen}
        edges={Platform.OS === "ios" ? ["bottom"] : ["top", "bottom"]}
      >
        {/* Header */}
        <View style={styles.header}>
          {Platform.OS === "ios" && <View style={styles.grabber} />}
          <View style={styles.headRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>
                {isEdit ? "Edit session" : "Log reading"}
              </Text>
              <Text style={styles.subtitle}>
                {isEdit
                  ? "Fix anything that's not quite right."
                  : "Every day you read keeps your streak going."}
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
            contentContainerStyle={[
              styles.body,
              wide && { paddingHorizontal: 32 },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            {/* ---------- Book ---------- */}
            <View>
              <Text style={styles.h3}>What did you read?</Text>
              {books.length === 0 ? (
                <View style={styles.noBooks}>
                  <Text style={styles.muted}>
                    Add a book to your library first, then log your reading
                    here.
                  </Text>
                  <Pressable
                    onPress={() => {
                      onClose();
                      setTimeout(() => goToMainPage("/library"), 300);
                    }}
                    hitSlop={8}
                  >
                    <Text style={styles.link}>Go to My Library</Text>
                  </Pressable>
                </View>
              ) : (
                <>
                  {books.length > 6 && !isEdit && (
                    <TextInput
                      value={bookQuery}
                      onChangeText={setBookQuery}
                      placeholder="Search by title or author"
                      placeholderTextColor={tc(colors.slate400)}
                      autoCorrect={false}
                      style={[styles.input, styles.bookSearch]}
                      accessibilityLabel="Search your books"
                      maxFontSizeMultiplier={1.3}
                    />
                  )}
                  <ScrollView
                    style={styles.bookList}
                    nestedScrollEnabled
                    keyboardShouldPersistTaps="handled"
                    accessibilityRole="radiogroup"
                  >
                    {visibleBooks.length === 0 && (
                      <Text style={styles.muted}>
                        No books match that search.
                      </Text>
                    )}
                    {visibleBooks.map((book) => {
                      const checked = book.id === bookId;
                      const disabled = isEdit && !checked;
                      return (
                        <Pressable
                          key={book.id}
                          onPress={() => changeBook(book.id)}
                          disabled={disabled}
                          style={[
                            styles.bookRow,
                            checked && styles.bookRowOn,
                            disabled && { opacity: 0.35 },
                          ]}
                          accessibilityRole="radio"
                          accessibilityState={{ checked, disabled }}
                        >
                          <BookThumb
                            title={book.title}
                            coverUrl={book.cover_url}
                            customCoverPath={book.custom_cover_path}
                            width={36}
                          />
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.bookTitle} numberOfLines={1}>
                              {book.title}
                            </Text>
                            <Text style={styles.bookMeta} numberOfLines={1}>
                              {book.author ? `${book.author}, ` : ""}
                              {STATUS_LABEL[book.status ?? "want_to_read"]}
                            </Text>
                          </View>
                          <View
                            style={[styles.radio, checked && styles.radioOn]}
                          >
                            {checked && <View style={styles.radioDot} />}
                          </View>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                </>
              )}
            </View>

            {/* ---------- Position ---------- */}
            <View>
              <Text style={styles.h3}>Where did you start and stop?</Text>
              <Text
                style={[styles.muted, { marginTop: 4, marginBottom: 12 }]}
                accessibilityLiveRegion="polite"
              >
                {prefillNote ||
                  "A chapter can be a number or a name, like Prologue."}
              </Text>
              <View
                style={[styles.posGroups, wide && { flexDirection: "row" }]}
              >
                {positionGroups.map((g) => (
                  <View
                    key={g.title}
                    style={[styles.posCard, wide && { flex: 1 }]}
                  >
                    <Text style={styles.posTitle}>{g.title}</Text>
                    <View style={styles.pair}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.fieldLabel}>Chapter</Text>
                        <TextInput
                          value={g.chapter}
                          onChangeText={g.onChapter}
                          maxLength={100}
                          placeholder={g.ph[0]}
                          placeholderTextColor={tc(colors.slate400)}
                          style={styles.input}
                          accessibilityLabel={`${g.title} chapter`}
                          maxFontSizeMultiplier={1.3}
                        />
                      </View>
                      <View style={{ width: 96 }}>
                        <Text style={styles.fieldLabel}>Page</Text>
                        <TextInput
                          value={g.page}
                          onChangeText={g.onPage}
                          keyboardType="number-pad"
                          maxLength={6}
                          placeholder={g.ph[1]}
                          placeholderTextColor={tc(colors.slate400)}
                          style={styles.input}
                          accessibilityLabel={`${g.title} page`}
                          maxFontSizeMultiplier={1.3}
                        />
                      </View>
                    </View>
                  </View>
                ))}
              </View>
              {pagePreview != null && pagePreview > 0 && (
                <View style={styles.pagesPill}>
                  <Text style={styles.pagesText}>
                    {pagePreview} {pagePreview === 1 ? "page" : "pages"}
                  </Text>
                </View>
              )}
            </View>

            {/* ---------- Time ---------- */}
            <View>
              <Text style={[styles.h3, { marginBottom: 12 }]}>
                How long did you read?
              </Text>
              <View style={styles.quick} accessibilityLabel="Quick times">
                {QUICK_MINUTES.map((v) => {
                  const active = totalMinutes === v;
                  return (
                    <Pressable
                      key={v}
                      onPress={() => quick(v)}
                      style={[styles.quickBtn, active && styles.quickOn]}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                    >
                      <Text
                        style={[
                          styles.quickText,
                          active && {
                            color: tc(colors.navy),
                            fontWeight: "700",
                          },
                        ]}
                        maxFontSizeMultiplier={1.2}
                      >
                        {formatMinutes(v)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={[styles.pair, { marginTop: 14 }]}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Hours</Text>
                  <TextInput
                    value={hours}
                    onChangeText={(v) => setHours(digits(v))}
                    keyboardType="number-pad"
                    maxLength={2}
                    placeholder="0"
                    placeholderTextColor={tc(colors.slate400)}
                    style={styles.input}
                    accessibilityLabel="Hours"
                    maxFontSizeMultiplier={1.3}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.fieldLabel}>Minutes</Text>
                  <TextInput
                    value={minutes}
                    onChangeText={(v) => setMinutes(digits(v))}
                    keyboardType="number-pad"
                    maxLength={3}
                    placeholder="30"
                    placeholderTextColor={tc(colors.slate400)}
                    style={styles.input}
                    accessibilityLabel="Minutes"
                    maxFontSizeMultiplier={1.3}
                  />
                </View>
                <View style={{ flex: 1.5, minWidth: 0 }}>
                  <Text style={styles.fieldLabel}>Day</Text>
                  <DateField
                    boxed
                    value={date}
                    max={today}
                    onChange={(v) => setDate(v || today)}
                    label="Day you read"
                  />
                </View>
              </View>
            </View>

            {/* ---------- Thoughts ---------- */}
            <View>
              <View style={styles.labelRow}>
                <Text style={styles.h3}>Thoughts so far</Text>
                <Text style={styles.optional}>Optional</Text>
              </View>
              <PaperInput
                value={thoughts}
                onChangeText={(v) => setThoughts(v.slice(0, MAX_THOUGHTS))}
                minLines={5}
                placeholder="How's it going? A character you love, a twist you saw coming, a line worth keeping…"
                accessibilityLabel="Thoughts so far"
              />
              {thoughts.length > MAX_THOUGHTS * 0.8 && (
                <Text style={styles.left}>
                  {MAX_THOUGHTS - thoughts.length} characters left
                </Text>
              )}
            </View>

            {/* ---------- Status ---------- */}
            {selectedBook && selectedBook.status !== "finished" && (
              <View style={{ gap: 10 }}>
                <Pressable
                  onPress={() => setFinished((f) => !f)}
                  style={[styles.check, finished && styles.checkOn]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: finished }}
                >
                  <View style={[styles.box, finished && styles.boxOn]}>
                    {finished && (
                      <Text
                        style={{
                          color: tc("#fff"),
                          fontSize: 12,
                          fontWeight: "800",
                        }}
                      >
                        ✓
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.checkTitle}>I finished this book</Text>
                    <Text style={styles.checkSub}>
                      It moves to your Finished shelf.
                    </Text>
                  </View>
                </Pressable>
                {willStartReading && (
                  <Text style={styles.small}>
                    Logging this moves{" "}
                    <Text
                      style={{ fontWeight: "700", color: tc(colors.slate600) }}
                    >
                      {selectedBook.title}
                    </Text>{" "}
                    to Currently reading.
                  </Text>
                )}
              </View>
            )}
          </ScrollView>

          {/* ---------- Footer ---------- */}
          <View style={styles.footer}>
            {!!error && (
              <Text style={styles.error} accessibilityLiveRegion="polite">
                {error}
              </Text>
            )}
            <View style={styles.footerRow}>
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
                onPress={submit}
                disabled={saving || books.length === 0}
                style={({ pressed }) => [
                  styles.btnSage,
                  (saving || books.length === 0) && { opacity: 0.6 },
                  pressed && { opacity: 0.85 },
                ]}
                accessibilityRole="button"
              >
                {saving && (
                  <ActivityIndicator size="small" color={tc("#fff")} />
                )}
                <Text
                  style={styles.btnSageText}
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.2}
                >
                  {saving
                    ? "Saving…"
                    : isEdit
                      ? "Save changes"
                      : totalMinutes > 0
                        ? `Log ${formatMinutes(totalMinutes)}`
                        : "Log session"}
                </Text>
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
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
  headRow: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  title: {
    fontFamily: fonts.serif,
    fontSize: 28,
    lineHeight: 35,
    color: colors.navy,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 14,
    lineHeight: 20,
    color: colors.slate500,
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(15,23,42,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { fontSize: 22, lineHeight: 24, color: colors.slate500 },
  body: { padding: 20, gap: 30, paddingBottom: 30 },

  h3: {
    fontFamily: fonts.serif,
    fontSize: 20,
    lineHeight: 26,
    color: colors.navy,
  },
  muted: { fontSize: 14, lineHeight: 20, color: colors.slate500 },
  small: { fontSize: 13, lineHeight: 19, color: colors.slate500 },
  link: {
    marginTop: 10,
    fontSize: 14,
    fontWeight: "600",
    color: colors.sageDark,
    textDecorationLine: "underline",
  },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 10,
  },
  optional: { fontSize: 12, color: colors.slate400 },
  fieldLabel: {
    fontSize: 12,
    fontWeight: "500",
    color: colors.slate500,
    marginBottom: 6,
  },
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

  noBooks: {
    marginTop: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(15,23,42,0.15)",
    backgroundColor: colors.card,
    padding: 20,
    alignItems: "center",
  },
  bookSearch: { marginTop: 12, borderRadius: 24, paddingHorizontal: 18 },
  bookList: { marginTop: 12, maxHeight: 268 },
  bookRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    paddingRight: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: colors.field,
    marginBottom: 8,
  },
  bookRowOn: { borderColor: colors.sage, backgroundColor: colors.sageSoft },
  bookTitle: { fontFamily: fonts.serif, fontSize: 15.5, color: colors.navy },
  bookMeta: { fontSize: 12, color: colors.slate400 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.2)",
    backgroundColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.sage, backgroundColor: colors.sage },
  radioDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: "#fff" },

  posGroups: { gap: 12 },
  posCard: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
    backgroundColor: colors.card,
    padding: 14,
  },
  posTitle: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.slate600,
    marginBottom: 10,
  },
  pagesPill: {
    alignSelf: "flex-start",
    marginTop: 12,
    borderRadius: 12,
    backgroundColor: colors.sageSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  pagesText: { fontSize: 12, fontWeight: "700", color: colors.sageDark },

  quick: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 4,
    padding: 4,
    borderRadius: 22,
    backgroundColor: "rgba(15,23,42,0.05)",
    alignSelf: "flex-start",
  },
  quickBtn: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    justifyContent: "center",
  },
  quickOn: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
  quickText: { fontSize: 13, fontWeight: "500", color: colors.slate500 },
  left: {
    marginTop: 4,
    textAlign: "right",
    fontSize: 11,
    color: colors.slate400,
  },

  check: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: colors.field,
  },
  checkOn: { borderColor: colors.sage, backgroundColor: colors.sageSoft },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "rgba(15,23,42,0.25)",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#fff",
  },
  boxOn: { borderColor: colors.sage, backgroundColor: colors.sage },
  checkTitle: { fontSize: 14.5, fontWeight: "600", color: colors.navy },
  checkSub: { fontSize: 12.5, color: colors.slate400 },

  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 12,
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.06)",
    backgroundColor: colors.cream,
    gap: 8,
  },
  footerRow: { flexDirection: "row", gap: 10 },
  error: { fontSize: 13.5, lineHeight: 19, color: "#a14e43" },
  btnOutline: {
    minHeight: 52,
    paddingHorizontal: 22,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.field,
    alignItems: "center",
    justifyContent: "center",
  },
  btnOutlineText: { fontSize: 15, fontWeight: "600", color: colors.navy },
  btnSage: {
    flex: 1,
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: colors.sage,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  btnSageText: {
    fontSize: 15.5,
    fontWeight: "700",
    color: "#fff",
    flexShrink: 1,
  },
}));
// src/app/book/[id].tsx
// One book: cover, status journey, reading dates, rating, then your reading journal and final review.
// Mirrors the website's book page (src/app/library/[bookId]/page.tsx).

import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import {
  Component,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Text,
  View,
} from "react-native";
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
} from "react-native-keyboard-controller";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";

import BookExtras from "@/components/book/BookExtras";
import CopySheet from "@/components/book/CopySheet";
import CoverPhotoSheet, {
  SmallCamera,
  type PickedImage,
} from "@/components/book/CoverPhotoSheet";
import DateField from "@/components/book/DateField";
import { FormatIcon } from "@/components/book/FormatPicker";
import Journal from "@/components/book/Journal";
import JourneyStepper, { CLAY } from "@/components/book/JourneyStepper";
import ReviewPanel from "@/components/book/Review";
import { Stars } from "@/components/book/Stars";
import StoryCardSheet from "@/components/book/StoryCardSheet";
import Toast, { type ToastState } from "@/components/book/Toast";
import Glow from "@/components/Glow";
import BookCover from "@/components/library/BookCover";
import ProfileMenu from "@/components/nav/ProfileMenu";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  STATUS_OPTIONS,
  STATUS_TOAST,
  daysBetween,
  formatFinished,
  formatRating,
  loadBookPage,
  removeCoverPhoto,
  todayLocal,
  updateBook,
  uploadCoverPhoto,
  type BookRow,
  type BookStatus,
  type JournalEntry,
  type Review,
} from "@/lib/book";
import { copySummary, formatMeta, type BookFormat } from "@/lib/bookFormat";
import { celebrateFinished } from "@/lib/celebrate";
import { showAlert } from "@/lib/dialog";
import {
  coverSources,
  emitBookChange,
  normaliseStatus,
  signCovers,
} from "@/lib/library";
import { useBackLabel } from "@/lib/nav";
import { supabase } from "@/lib/supabase";

type Tab = "journal" | "review";

/**
 * If the story card can't open (for example the app was built before Skia was
 * added), say so instead of crashing the book page.
 */
class StoryCardBoundary extends Component<
  { onError: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.warn("Story card failed to open:", error.message);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** A phone-shaped frame with a sparkle: "make a story image" */
function StoryIcon({ color = "#9a86b9" }: { color?: string }) {
  return (
    <Svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      accessibilityElementsHidden
      importantForAccessibility="no"
    >
      <Rect
        x={6}
        y={2.5}
        width={12}
        height={19}
        rx={2.5}
        stroke={tc(color)}
        strokeWidth={1.8}
      />
      <Path
        d="M12 8.2l1 2.3 2.3 1-2.3 1-1 2.3-1-2.3-2.3-1 2.3-1z"
        fill={tc(color)}
      />
      <Circle cx={12} cy={18.6} r={0.9} fill={tc(color)} />
    </Svg>
  );
}

const STATUS_DOT: Record<BookStatus, string> = {
  want_to_read: colors.lilac,
  reading: colors.sage,
  finished: colors.navy,
  did_not_finish: CLAY,
};

export default function BookPage() {
  const { id } = useLocalSearchParams<{ id: string }>();

  // Data
  const [userId, setUserId] = useState<string | null>(null);
  const [book, setBook] = useState<BookRow | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [diaryPage, setDiaryPage] = useState<number | null>(null);
  const [datesAvailable, setDatesAvailable] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [coverVersion, setCoverVersion] = useState(0); // re-read signed cover links after a change

  // UI
  const [tab, setTab] = useState<Tab>("journal");
  const [savingStatus, setSavingStatus] = useState<BookStatus | null>(null);
  const [savingDates, setSavingDates] = useState(false);
  const [datesError, setDatesError] = useState("");
  const [coverSheet, setCoverSheet] = useState(false);
  // "Your copy": physical, read online or listened, and where it came from
  const [copySheet, setCopySheet] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  // Story card (social media image): which card to open with, or null when closed
  const [storyKind, setStoryKind] = useState<"about" | "review" | null>(null);
  const [journalDirty, setJournalDirty] = useState(false);
  const [reviewDirty, setReviewDirty] = useState(false);
  const [composerFocus, setComposerFocus] = useState(0);

  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  const tabsY = useRef(0);

  const showToast = useCallback(
    (type: "success" | "error", message: string) =>
      setToast({ type, message, key: Date.now() }),
    [],
  );
  const closeToast = useCallback(() => setToast(null), []);

  // ============================================================
  // Load
  // ============================================================

  const load = useCallback(async () => {
    if (!id) return;
    setLoadError("");
    try {
      const { data } = await supabase.auth.getSession();
      const uid = data.session?.user.id;
      if (!uid) return;
      setUserId(uid);

      const page = await loadBookPage(id, uid);
      if (page.book) await signCovers([page.book]);
      setBook(
        page.book
          ? { ...page.book, status: normaliseStatus(page.book.status) }
          : null,
      );
      setReview(page.review);
      setEntries(page.entries);
      setDiaryPage(page.diaryPage);
      setDatesAvailable(page.datesAvailable);
    } catch (err) {
      console.warn("Book page load failed:", (err as Error).message);
      setLoadError(
        "Something went wrong while loading this book. Check your connection and try again.",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // ============================================================
  // Leaving with unsaved work
  // ============================================================

  const hasUnsaved = journalDirty || reviewDirty;
  const [allowLeave, setAllowLeave] = useState(false);
  const pendingLeave = useRef<(() => void) | null>(null);

  usePreventRemove(hasUnsaved && !allowLeave, ({ repeat }) => {
    pendingLeave.current = repeat;
    showAlert(
      "Leave without saving?",
      "You have a note or review you haven't saved. If you leave now, it'll be lost.",
      [
        {
          text: "Keep editing",
          style: "cancel",
          onPress: () => (pendingLeave.current = null),
        },
        {
          text: "Leave",
          style: "destructive",
          onPress: () => setAllowLeave(true),
        },
      ],
    );
  });

  useEffect(() => {
    if (allowLeave && pendingLeave.current) {
      const go = pendingLeave.current;
      pendingLeave.current = null;
      go();
    }
  }, [allowLeave]);

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/library");
  const backLabel = useBackLabel();

  // ============================================================
  // Derived
  // ============================================================

  const status = (book?.status ?? "want_to_read") as BookStatus;
  const isDnf = status === "did_not_finish";
  const isDone = status === "finished" || isDnf;
  const showReviewNudge = isDone && !review;
  const statusLabel =
    STATUS_OPTIONS.find((o) => o.value === status)?.label ?? "Want to read";

  // Furthest page from your notes or diary; a finished book counts as read to the end
  const furthestPage = useMemo(() => {
    const total = book?.pages && book.pages > 0 ? book.pages : null;
    if (status === "finished" && total) return total;
    const pages = [...entries.map((e) => e.page_number), diaryPage].filter(
      (p): p is number => p != null && p > 0,
    );
    if (!pages.length) return null;
    const furthest = Math.max(...pages);
    return total ? Math.min(furthest, total) : furthest;
  }, [entries, diaryPage, book?.pages, status]);

  const savedFinished = formatFinished(
    review?.finished_year,
    review?.finished_month,
  );

  // "Finished March 2026 · 3 notes · Up to page 143 of 320"
  const metaLine = [
    savedFinished ? `${isDnf ? "Put down" : "Finished"} ${savedFinished}` : "",
    entries.length
      ? `${entries.length} ${entries.length === 1 ? "note" : "notes"}`
      : "",
    status === "finished" && book?.pages
      ? `${book.pages.toLocaleString()} pages`
      : furthestPage != null
        ? `${isDnf ? "Stopped at" : "Up to"} page ${furthestPage}${book?.pages ? ` of ${book.pages.toLocaleString()}` : ""}`
        : "",
  ].filter(Boolean);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const sources = useMemo(
    () => (book ? coverSources(book) : []),
    [book?.custom_cover_path, book?.cover_url, coverVersion],
  );

  // ============================================================
  // Status (optimistic, rolls back on failure)
  // ============================================================

  async function updateStatus(next: BookStatus) {
    if (!book || !userId || savingStatus || book.status === next) return;
    const previous = book;

    // Starting or finishing fills in today's date if you haven't set one
    const day = todayLocal();
    const dates: Partial<BookRow> = {};
    if (datesAvailable) {
      if (next === "reading" && !book.started_on) dates.started_on = day;
      if (
        (next === "finished" || next === "did_not_finish") &&
        !book.finished_on
      ) {
        dates.finished_on = day;
        if (book.started_on && book.started_on > day) dates.started_on = day;
      }
    }

    setBook({ ...book, status: next, ...dates });
    setSavingStatus(next);
    const error = await updateBook(book.id, userId, { status: next, ...dates });
    setSavingStatus(null);

    if (error) {
      console.warn(
        "Status update failed:",
        error.code === "23514"
          ? "books_status_check rejected this value. Run book-status.sql."
          : error.message,
      );
      setBook((cur) =>
        cur
          ? {
              ...cur,
              status: previous.status,
              started_on: previous.started_on,
              finished_on: previous.finished_on,
            }
          : cur,
      );
      showToast("error", "The status couldn't be changed. Try again.");
      return;
    }
    emitBookChange({ id: book.id, status: next });
    if (next === "finished") {
      // Confetti, Archie and "Book 24 of 50 this year"
      celebrateFinished({
        bookId: book.id,
        title: book.title,
        author: book.author,
        coverSources: sources,
        onRate: review ? undefined : () => openTab("review"),
      });
    } else {
      showToast("success", STATUS_TOAST[next]);
    }
  }

  async function saveDate(field: "started_on" | "finished_on", value: string) {
    if (!book || !userId) return;
    const next = {
      started_on: book.started_on ?? null,
      finished_on: book.finished_on ?? null,
      [field]: value || null,
    };
    if (
      next.started_on &&
      next.finished_on &&
      next.finished_on < next.started_on
    ) {
      setDatesError("The finish date can't be before the start date.");
      return;
    }
    setDatesError("");
    const previous = {
      started_on: book.started_on ?? null,
      finished_on: book.finished_on ?? null,
    };
    setBook({ ...book, ...next });
    setSavingDates(true);
    const error = await updateBook(book.id, userId, next);
    setSavingDates(false);
    if (error) {
      console.warn("Date update failed:", error.message);
      setBook((cur) => (cur ? { ...cur, ...previous } : cur));
      setDatesError(
        /started_on|finished_on/.test(error.message)
          ? "Reading dates need a database update. Run reading-dates.sql in Supabase."
          : "That date couldn't be saved. Try again.",
      );
      return;
    }
    showToast(
      "success",
      field === "started_on"
        ? value
          ? "Start date saved."
          : "Start date cleared."
        : value
          ? "Finish date saved."
          : "Finish date cleared.",
    );
  }

  // ============================================================
  // Cover photo
  // ============================================================

  async function saveCover(img: PickedImage) {
    if (!book || !userId) return;
    try {
      const path = await uploadCoverPhoto(book, userId, img);
      await signCovers([{ custom_cover_path: path }]);
      setBook((cur) => (cur ? { ...cur, custom_cover_path: path } : cur));
      setCoverVersion((v) => v + 1);
      emitBookChange({ id: book.id, custom_cover_path: path });
      showToast("success", "Cover photo saved.");
    } catch (err) {
      showToast(
        "error",
        (err as Error).message || "The cover didn't upload. Try again.",
      );
    }
  }

  async function removeCover() {
    if (!book || !userId) return;
    try {
      await removeCoverPhoto(book, userId);
      setBook((cur) => (cur ? { ...cur, custom_cover_path: null } : cur));
      emitBookChange({ id: book.id, custom_cover_path: null });
      showToast("success", "Back to the catalogue cover.");
    } catch (err) {
      showToast("error", (err as Error).message);
    }
  }

  // ============================================================
  // Navigation within the page
  // ============================================================

  function openTab(next: Tab, focusComposer = false) {
    setTab(next);
    requestAnimationFrame(() =>
      scrollRef.current?.scrollTo({
        y: Math.max(0, tabsY.current - 12),
        animated: true,
      }),
    );
    if (focusComposer) setComposerFocus((n) => n + 1);
  }

  // ============================================================
  // Render
  // ============================================================

  if (loading) return <LoadingState onBack={goBack} />;

  if (!book) {
    return (
      <Shell onBack={goBack}>
        <View style={styles.center}>
          <Text style={styles.eyebrow}>
            {loadError ? "Something went wrong" : "Not on your shelves"}
          </Text>
          <Text style={[styles.title, { marginTop: 10 }]}>
            {loadError ? "Couldn't load this book" : "Book not found"}
          </Text>
          <Text
            style={[
              styles.muted,
              { textAlign: "center", marginTop: 10, maxWidth: 300 },
            ]}
          >
            {loadError ||
              "It may have been removed, or it belongs to someone else's library."}
          </Text>
          <Pressable
            onPress={loadError ? () => (setLoading(true), load()) : goBack}
            style={[
              styles.btn,
              styles.btnDark,
              { marginTop: 24, paddingHorizontal: 28 },
            ]}
          >
            <Text style={styles.btnDarkText}>
              {loadError ? "Try again" : backLabel}
            </Text>
          </Pressable>
        </View>
      </Shell>
    );
  }

  const ratingValue = review?.rating ? Number(review.rating) : 0;
  const finishedCell = isDone || !!book.finished_on;
  const timeCell =
    book.started_on && book.finished_on && book.finished_on >= book.started_on
      ? plural(daysBetween(book.started_on, book.finished_on), "day")
      : book.started_on && !isDone
        ? `Day ${Math.max(1, daysBetween(book.started_on, todayLocal()))}`
        : null;

  return (
    <Shell onBack={goBack} toast={<Toast toast={toast} onClose={closeToast} />}>
      <View style={{ flex: 1 }}>
        <KeyboardAwareScrollView
          bottomOffset={28}
          ref={scrollRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
        >
          {/* ================= Hero: one card, one flow ================= */}
          <Animated.View
            entering={FadeInDown.duration(420)}
            style={styles.hero}
          >
            {/* Cover */}
            <View style={styles.coverOuter}>
              <View style={styles.cover}>
                <BookCover
                  sources={sources}
                  title={book.title}
                  author={book.author}
                />
                <View style={styles.coverFade} pointerEvents="box-none">
                  <Pressable
                    onPress={() => setCoverSheet(true)}
                    style={({ pressed }) => [
                      styles.coverBtn,
                      pressed && { opacity: 0.8 },
                    ]}
                    accessibilityRole="button"
                  >
                    <SmallCamera />
                    <Text
                      style={styles.coverBtnText}
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.15}
                    >
                      {book.custom_cover_path
                        ? "Change photo"
                        : "Add cover photo"}
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>

            {/* Title block */}
            <View style={styles.titleBlock}>
              <View style={styles.eyebrowRow}>
                <View
                  style={[
                    styles.eyebrowDot,
                    { backgroundColor: bg(STATUS_DOT[status]) },
                  ]}
                />
                <Text style={styles.eyebrow} maxFontSizeMultiplier={1.3}>
                  {statusLabel}
                </Text>
              </View>
              <Text style={styles.title}>{book.title}</Text>
              {!!book.author && (
                <Text style={styles.author}>
                  by{" "}
                  <Text style={{ color: tc(colors.slate600) }}>
                    {book.author}
                  </Text>
                </Text>
              )}
              {metaLine.length > 0 && (
                <View style={styles.meta}>
                  {metaLine.map((part, i) => (
                    <View key={part} style={styles.metaPart}>
                      {i > 0 && <View style={styles.metaDot} />}
                      <Text style={styles.metaText}>{part}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            <View style={styles.rule} />

            {/* Status journey */}
            <JourneyStepper
              status={status}
              saving={savingStatus}
              onChange={updateStatus}
            />

            {/* Facts: one strip, every cell the same shape */}
            <View style={styles.facts}>
              {datesAvailable ? (
                <>
                  <Fact label="Started" right bottom>
                    <DateField
                      value={book.started_on ?? null}
                      max={book.finished_on ?? todayLocal()}
                      onChange={(v) => saveDate("started_on", v)}
                      label="Date you started"
                      disabled={savingDates}
                      clearable
                    />
                  </Fact>
                  <Fact label={isDnf ? "Stopped" : "Finished"} bottom>
                    {finishedCell ? (
                      <DateField
                        value={book.finished_on ?? null}
                        min={book.started_on}
                        max={todayLocal()}
                        onChange={(v) => saveDate("finished_on", v)}
                        label={isDnf ? "Date you stopped" : "Date you finished"}
                        disabled={savingDates}
                        clearable
                      />
                    ) : (
                      <Text style={styles.factEmpty}>Not yet</Text>
                    )}
                  </Fact>
                  <Fact
                    label={
                      book.finished_on || isDone ? "Time to read" : "So far"
                    }
                    right
                  >
                    {timeCell ? (
                      <Text style={styles.factValue}>{timeCell}</Text>
                    ) : (
                      <Text style={styles.factEmpty}>—</Text>
                    )}
                  </Fact>
                </>
              ) : (
                <>
                  <Fact label="Notes" right bottom>
                    <Text style={styles.factValue}>{entries.length}</Text>
                  </Fact>
                  <Fact label={isDnf ? "Stopped at" : "Furthest page"} bottom>
                    <Text style={styles.factValue}>{furthestPage ?? "—"}</Text>
                  </Fact>
                  <Fact label={isDnf ? "Put down" : "Finished"} right>
                    <Text style={styles.factValue} numberOfLines={1}>
                      {savedFinished || "—"}
                    </Text>
                  </Fact>
                </>
              )}
              <Fact label="Your rating">
                {ratingValue ? (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                    }}
                  >
                    <Stars value={ratingValue} size={13} />
                    <Text style={[styles.factValue, { fontSize: 14 }]}>
                      {formatRating(ratingValue)}
                    </Text>
                  </View>
                ) : (
                  <Pressable onPress={() => openTab("review")} hitSlop={8}>
                    <Text style={styles.factLink}>Rate it</Text>
                  </Pressable>
                )}
              </Fact>
            </View>
            {!!datesError && <Text style={styles.error}>{datesError}</Text>}

            {/* Your copy: how you read it and where it came from */}
            <Pressable
              onPress={() => setCopySheet(true)}
              style={({ pressed }) => [
                styles.copyRow,
                pressed && { opacity: 0.75 },
              ]}
              accessibilityRole="button"
              accessibilityLabel={
                copySummary(book.format, book.bought_from)
                  ? `Your copy: ${copySummary(book.format, book.bought_from)}. Edit`
                  : "Add how you read it and where you got it"
              }
            >
              <View style={styles.copyIcon}>
                {formatMeta(book.format) ? (
                  <FormatIcon
                    format={book.format as BookFormat}
                    color={tc(colors.sageDark)}
                    size={18}
                  />
                ) : (
                  <Text style={{ color: tc(colors.sageDark), fontSize: 16 }}>
                    +
                  </Text>
                )}
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.copyLabel}>Your copy</Text>
                <Text
                  style={[
                    styles.copyText,
                    !copySummary(book.format, book.bought_from) && {
                      color: tc(colors.slate400),
                    },
                  ]}
                  numberOfLines={2}
                >
                  {copySummary(book.format, book.bought_from) ||
                    "Bought, read online or listened? Add it"}
                </Text>
              </View>
              <Text style={styles.copyEdit}>
                {copySummary(book.format, book.bought_from) ? "Edit" : "Add"}
              </Text>
            </Pressable>

            {/* Actions */}
            <View style={styles.actions}>
              {showReviewNudge ? (
                <ActionButton
                  primary
                  icon="★"
                  label={isDnf ? "Say why" : "Write review"}
                  onPress={() => openTab("review")}
                />
              ) : (
                <ActionButton
                  primary
                  icon="✎"
                  label="Add a note"
                  onPress={() => openTab("journal", true)}
                />
              )}
              <View style={styles.actionRow}>
                {showReviewNudge ? (
                  <ActionButton
                    icon="✎"
                    label="Add a note"
                    onPress={() => openTab("journal", true)}
                  />
                ) : (
                  <ActionButton
                    icon="★"
                    iconColor="#c5a24a"
                    label={review ? "Your review" : "Write review"}
                    onPress={() => openTab("review")}
                  />
                )}
                <Pressable
                  onPress={() =>
                    updateStatus(isDnf ? "reading" : "did_not_finish")
                  }
                  disabled={!!savingStatus}
                  style={({ pressed }) => [
                    styles.btn,
                    styles.half,
                    isDnf ? styles.dnfOn : styles.btnOutline,
                    pressed && { opacity: 0.75 },
                    !!savingStatus && { opacity: 0.6 },
                  ]}
                  accessibilityRole="switch"
                  accessibilityState={{ checked: isDnf }}
                  accessibilityHint={
                    isDnf
                      ? "Moves it back to Reading"
                      : "Marks it as did not finish"
                  }
                >
                  {savingStatus === "did_not_finish" ||
                  (isDnf && savingStatus === "reading") ? (
                    <ActivityIndicator size="small" color={tc(colors.navy)} />
                  ) : (
                    <View style={styles.clayDot} />
                  )}
                  <Text
                    style={[
                      styles.btnOutlineText,
                      styles.btnLabel,
                      isDnf && { color: tc("#7a3f33") },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    maxFontSizeMultiplier={1.2}
                  >
                    Did not finish
                  </Text>
                </Pressable>
              </View>
              {Platform.OS !== "web" && (
                <Pressable
                  onPress={() => setStoryKind(isDone ? "review" : "about")}
                  style={({ pressed }) => [
                    styles.btn,
                    styles.btnOutline,
                    pressed && { opacity: 0.8 },
                  ]}
                  accessibilityRole="button"
                  accessibilityHint="Makes an image of this book for Instagram or WhatsApp stories"
                >
                  <StoryIcon />
                  <Text
                    style={[styles.btnOutlineText, styles.btnLabel]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={1.2}
                  >
                    Story card
                  </Text>
                </Pressable>
              )}
            </View>
          </Animated.View>

          {/* Mood tags, genres and "Similar on your shelf" */}
          {userId && (
            <BookExtras
              key={book.id}
              bookId={book.id}
              userId={userId}
              title={book.title}
              author={book.author}
              showToast={showToast}
            />
          )}

          {/* ================= Tabs ================= */}
          <View
            style={styles.tabs}
            onLayout={(e) => (tabsY.current = e.nativeEvent.layout.y)}
            accessibilityRole="tablist"
          >
            {(
              [
                {
                  id: "journal",
                  label: "Journal",
                  badge: entries.length ? String(entries.length) : null,
                  dirty: journalDirty,
                },
                {
                  id: "review",
                  label: "Review",
                  badge: review ? "✓" : null,
                  dirty: reviewDirty,
                },
              ] as const
            ).map((t) => {
              const active = tab === t.id;
              return (
                <Pressable
                  key={t.id}
                  onPress={() => setTab(t.id)}
                  style={styles.tab}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                >
                  <View style={styles.tabInner}>
                    <Text
                      style={[styles.tabText, active && styles.tabTextOn]}
                      numberOfLines={1}
                      maxFontSizeMultiplier={1.25}
                    >
                      {t.label}
                    </Text>
                    {t.badge && (
                      <View style={[styles.badge, active && styles.badgeOn]}>
                        <Text
                          style={[
                            styles.badgeText,
                            active && { color: tc("#fff") },
                          ]}
                          maxFontSizeMultiplier={1}
                        >
                          {t.badge}
                        </Text>
                      </View>
                    )}
                    {t.dirty && (
                      <View
                        style={styles.dirtyDot}
                        accessibilityLabel="Unsaved changes"
                      />
                    )}
                  </View>
                  <View style={[styles.tabLine, active && styles.tabLineOn]} />
                </Pressable>
              );
            })}
          </View>

          {/* Both panels stay mounted so a half-written note or review survives switching tabs */}
          <View style={tab === "journal" ? undefined : styles.hidden}>
            {userId && (
              <Journal
                userId={userId}
                bookId={book.id}
                entries={entries}
                setEntries={setEntries}
                showToast={showToast}
                onDirtyChange={setJournalDirty}
                focusSignal={composerFocus}
              />
            )}
          </View>
          <View style={tab === "review" ? undefined : styles.hidden}>
            {userId && (
              <ReviewPanel
                userId={userId}
                bookId={book.id}
                isDnf={isDnf}
                isDone={isDone}
                statusLabel={statusLabel}
                review={review}
                onSaved={setReview}
                notesCount={entries.length}
                onSeeNotes={() => openTab("journal")}
                onMarkFinished={() => updateStatus("finished")}
                markingFinished={savingStatus === "finished"}
                showToast={showToast}
                onDirtyChange={setReviewDirty}
              />
            )}
          </View>
        </KeyboardAwareScrollView>
      </View>

      <CoverPhotoSheet
        open={coverSheet}
        hasCustomCover={!!book.custom_cover_path}
        onClose={() => setCoverSheet(false)}
        onPicked={saveCover}
        onRemove={removeCover}
      />
      {userId && (
        <CopySheet
          open={copySheet}
          onClose={() => setCopySheet(false)}
          bookId={book.id}
          userId={userId}
          format={(formatMeta(book.format)?.value ?? null) as BookFormat | null}
          from={book.bought_from ?? null}
          onSaved={(format, from, formatSaved) => {
            setCopySheet(false);
            setBook((cur) =>
              cur ? { ...cur, format, bought_from: from } : cur,
            );
            showToast(
              formatSaved ? "success" : "error",
              formatSaved
                ? "Saved."
                : "Saved where it came from. To save how you read it, run book-format.sql in Supabase.",
            );
          }}
        />
      )}
      {userId && storyKind !== null && (
        <StoryCardBoundary
          key={storyKind}
          onError={() => {
            setStoryKind(null);
            showToast(
              "error",
              "Story cards need the latest version of the app. Update it and try again.",
            );
          }}
        >
          <StoryCardSheet
            open={storyKind !== null}
            onClose={() => setStoryKind(null)}
            userId={userId}
            book={{ id: book.id, title: book.title, author: book.author }}
            coverSources={sources}
            rating={ratingValue}
            privateReview={review?.review_text ?? ""}
            finishedYear={
              review?.finished_year ??
              (book.finished_on ? Number(book.finished_on.slice(0, 4)) : null)
            }
            notes={entries}
            initialKind={storyKind ?? "review"}
            onToast={showToast}
          />
        </StoryCardBoundary>
      )}
    </Shell>
  );
}

// ============================================================
// Pieces
// ============================================================

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

function Shell({
  onBack,
  toast,
  children,
}: {
  onBack: () => void;
  toast?: React.ReactNode;
  children: React.ReactNode;
}) {
  const backLabel = useBackLabel();
  return (
    <View style={styles.screen}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={onBack}
            hitSlop={10}
            style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
          >
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
              <Path
                d="M19 12H5m0 0l6-6m-6 6l6 6"
                stroke={tc(colors.slate500)}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </Svg>
            <Text
              style={styles.backText}
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
            >
              {backLabel}
            </Text>
          </Pressable>
          <ProfileMenu />
        </View>
        {children}
      </SafeAreaView>
      {toast}
    </View>
  );
}

function LoadingState({ onBack }: { onBack: () => void }) {
  return (
    <Shell onBack={onBack}>
      <Animated.View entering={FadeIn.duration(200)} style={styles.content}>
        <View style={styles.hero}>
          <View style={[styles.cover, styles.skel]} />
          <View
            style={[
              styles.skel,
              {
                height: 12,
                width: 90,
                borderRadius: 6,
                alignSelf: "center",
                marginTop: 26,
              },
            ]}
          />
          <View
            style={[
              styles.skel,
              {
                height: 30,
                width: "75%",
                borderRadius: 10,
                alignSelf: "center",
                marginTop: 14,
              },
            ]}
          />
          <View
            style={[
              styles.skel,
              {
                height: 14,
                width: 140,
                borderRadius: 7,
                alignSelf: "center",
                marginTop: 12,
              },
            ]}
          />
          <View
            style={[
              styles.skel,
              { height: 84, borderRadius: 18, marginTop: 28 },
            ]}
          />
        </View>
      </Animated.View>
    </Shell>
  );
}

function Fact({
  label,
  right,
  bottom,
  children,
}: {
  label: string;
  right?: boolean;
  bottom?: boolean;
  children: React.ReactNode;
}) {
  return (
    <View
      style={[
        styles.fact,
        right && styles.factRight,
        bottom && styles.factBottom,
      ]}
    >
      <Text
        style={styles.factLabel}
        numberOfLines={1}
        maxFontSizeMultiplier={1.3}
      >
        {label}
      </Text>
      <View style={styles.factBody}>{children}</View>
    </View>
  );
}

function ActionButton({
  label,
  icon,
  iconColor,
  onPress,
  primary,
}: {
  label: string;
  icon: string;
  iconColor?: string;
  onPress: () => void;
  primary?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        primary ? styles.btnSage : [styles.btnOutline, styles.half],
        pressed && { opacity: 0.8 },
      ]}
      accessibilityRole="button"
    >
      <Text
        style={[
          primary ? styles.btnSageText : styles.btnOutlineText,
          iconColor ? { color: tc(iconColor) } : null,
        ]}
        maxFontSizeMultiplier={1.2}
      >
        {icon}
      </Text>
      <Text
        style={[
          primary ? styles.btnSageText : styles.btnOutlineText,
          styles.btnLabel,
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.8}
        maxFontSizeMultiplier={1.2}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// ============================================================
// Styles
// ============================================================

const COVER_W = 196;

const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: colors.cream },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 8,
  },
  back: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
  },
  backText: { flexShrink: 1, fontSize: 14, color: colors.slate500 },
  content: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 60 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 28,
    paddingBottom: 60,
  },
  muted: { fontSize: 14, lineHeight: 21, color: colors.slate500 },
  hidden: { display: "none" },

  // Hero card
  hero: {
    borderRadius: 30,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
    padding: 18,
    paddingTop: 24,
    shadowColor: colors.navy,
    shadowOpacity: 0.06,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 20 },
    elevation: 2,
  },
  coverOuter: {
    alignSelf: "center",
    width: COVER_W,
    borderRadius: 18,
    backgroundColor: "#e2e8f0",
    shadowColor: colors.navy,
    shadowOpacity: 0.22,
    shadowRadius: 22,
    shadowOffset: { width: 0, height: 18 },
    elevation: 12,
  },
  cover: {
    width: COVER_W,
    aspectRatio: 2 / 3,
    alignSelf: "center",
    borderRadius: 18,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
  },
  coverFade: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    padding: 10,
    backgroundColor: "rgba(15,23,42,0.28)",
  },
  coverBtn: {
    minHeight: 38,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 19,
    backgroundColor: "rgba(253,250,243,0.95)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  coverBtnText: { fontSize: 12, fontWeight: "700", color: colors.navy },

  titleBlock: { alignItems: "center", marginTop: 24 },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  eyebrowDot: { width: 6, height: 6, borderRadius: 3 },
  eyebrow: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 2,
    textTransform: "uppercase",
    color: colors.sage,
  },
  title: {
    marginTop: 10,
    fontFamily: fonts.serif,
    fontSize: 28,
    lineHeight: 35,
    color: colors.navy,
    textAlign: "center",
  },
  author: {
    marginTop: 6,
    fontSize: 16,
    lineHeight: 22,
    color: colors.slate500,
    textAlign: "center",
  },
  meta: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    rowGap: 4,
  },
  metaPart: { flexDirection: "row", alignItems: "center" },
  metaDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#cbd5e1",
    marginHorizontal: 8,
  },
  metaText: { fontSize: 13, lineHeight: 18, color: colors.slate500 },
  rule: {
    height: 1,
    backgroundColor: "rgba(15,23,42,0.06)",
    marginVertical: 20,
  },

  // Facts
  facts: {
    marginTop: 14,
    flexDirection: "row",
    flexWrap: "wrap",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
    backgroundColor: colors.cardSoft,
    overflow: "hidden",
  },
  fact: { width: "50%", paddingHorizontal: 14, paddingVertical: 12 },
  factRight: { borderRightWidth: 1, borderRightColor: "rgba(15,23,42,0.07)" },
  factBottom: {
    borderBottomWidth: 1,
    borderBottomColor: "rgba(15,23,42,0.07)",
  },
  factLabel: { fontSize: 11, color: colors.slate400 },
  factBody: { minHeight: 30, justifyContent: "center", marginTop: 4 },
  factValue: { fontSize: 15, fontWeight: "500", color: colors.navy },
  factEmpty: { fontSize: 15, color: "#cbd5e1" },
  factLink: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.sageDark,
    textDecorationLine: "underline",
  },
  error: { marginTop: 8, fontSize: 12, color: "#a14e43" },
  copyRow: {
    marginTop: 14,
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
    backgroundColor: colors.card,
  },
  copyIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    backgroundColor: colors.sageSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  copyLabel: {
    fontSize: 11.5,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.slate400,
  },
  copyText: { marginTop: 1, fontSize: 14.5, color: colors.navy },
  copyEdit: { fontSize: 13.5, fontWeight: "600", color: colors.sageDark },

  // Buttons
  actions: { marginTop: 18, gap: 10 },
  actionRow: { flexDirection: "row", gap: 10 },
  half: { flex: 1, minWidth: 0, paddingHorizontal: 8, gap: 6 },
  btn: {
    minHeight: 50,
    paddingVertical: 12,
    borderRadius: 25,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 14,
  },
  btnLabel: { flexShrink: 1 },
  btnSage: {
    backgroundColor: colors.sage,
    shadowColor: colors.sage,
    shadowOpacity: 0.3,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 3,
  },
  btnDark: { backgroundColor: colors.navy },
  btnDarkText: { color: colors.cream, fontSize: 15, fontWeight: "600" },
  btnSageText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  btnOutline: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
  },
  btnOutlineText: { color: colors.navy, fontSize: 13.5, fontWeight: "600" },
  dnfOn: { backgroundColor: "#e9d6cf", borderWidth: 1, borderColor: "#e9d6cf" },
  clayDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: CLAY },

  // Tabs
  tabs: {
    flexDirection: "row",
    marginTop: 30,
    marginBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(15,23,42,0.08)",
  },
  tab: { flex: 1 },
  tabInner: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingTop: 6,
    paddingBottom: 12,
    minHeight: 48,
  },
  tabText: {
    fontFamily: fonts.serif,
    fontSize: 20,
    lineHeight: 27,
    color: colors.slate400,
    flexShrink: 1,
  },
  tabTextOn: { color: colors.navy },
  badge: {
    minWidth: 20,
    minHeight: 20,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeOn: { backgroundColor: colors.navy },
  badgeText: {
    fontSize: 11,
    color: colors.slate500,
    includeFontPadding: false,
  },
  dirtyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.gold,
  },
  tabLine: {
    height: 2,
    borderRadius: 1,
    marginBottom: -1,
    backgroundColor: "transparent",
  },
  tabLineOn: { backgroundColor: colors.sage },

  skel: { backgroundColor: "rgba(15,23,42,0.07)" },
}));
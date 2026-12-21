// src/app/reading.tsx
// Your books by shelf (reading → want to read → finished), in grid or list,
// plus reading speed, how long books take you, habits and other stats.
// Mirrors the website's Reading page (src/app/reading/page.tsx).

import { goToMainPage } from "@/lib/nav";
import { useFocusEffect } from "expo-router";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
} from "react-native-keyboard-controller";
import Animated, { FadeIn } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import Glow from "@/components/Glow";
import GoalSummaryCard from "@/components/goals/GoalSummaryCard";
import ProfileMenu from "@/components/nav/ProfileMenu";
import FinishedByYear, {
  type YearFilter,
} from "@/components/reading/FinishedByYear";
import GrowBar from "@/components/reading/GrowBar";
import RatingBreakdown from "@/components/reading/RatingBreakdown";
import ReadingDatesSheet from "@/components/reading/ReadingDatesSheet";
import ReadingInsights from "@/components/reading/ReadingInsights";
import ShelfBookItem, { openBook } from "@/components/reading/ShelfBookItem";
import ShelfSection from "@/components/reading/ShelfSection";
import StatStrip from "@/components/reading/StatStrip";
import TopAuthors from "@/components/reading/TopAuthors";
import { ui } from "@/components/reading/ui";
import ViewToggle, { type ShelfView } from "@/components/reading/ViewToggle";
import { bd, bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import { onLibraryChange } from "@/lib/library";
import {
  computeInsights,
  computeStats,
  loadShelfData,
  type SessionLite,
  type ShelfBook,
} from "@/lib/shelf";
import { supabase } from "@/lib/supabase";

// ============================================================
// Config
// ============================================================

const VIEW_KEY = "archive:reading-view";
const SHELF_LIMIT = { grid: 12, list: 10 } as const;
const SIDE = 16;
const GAP = 14;
const MAX_WIDTH = 760;

type ShelfKey = "reading" | "want_to_read" | "finished" | "did_not_finish";
type Anchor = "reading" | "want" | "finished" | "insights" | "stats";

// localStorage exists on phones too (expo-sqlite installs it), but may be missing in tests
function readSaved(key: string) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}
function writeSaved(key: string, value: string) {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    // storage unavailable
  }
}

// ============================================================
// Sorting
// ============================================================

const byTitle = (a: ShelfBook, b: ShelfBook) => a.title.localeCompare(b.title);

function sortShelf(key: ShelfKey, books: ShelfBook[]) {
  const list = [...books];
  switch (key) {
    case "reading":
      return list.sort(
        (a, b) => (b.progress ?? -1) - (a.progress ?? -1) || byTitle(a, b),
      );
    case "finished":
      return list.sort((a, b) => {
        const ay = a.review?.finishedYear ?? 0;
        const by = b.review?.finishedYear ?? 0;
        if (ay !== by) return by - ay;
        return (
          (b.review?.finishedMonth ?? 0) - (a.review?.finishedMonth ?? 0) ||
          byTitle(a, b)
        );
      });
    default:
      return list.sort(
        (a, b) => new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime(),
      );
  }
}

// ============================================================
// Small pieces
// ============================================================

function EmptyShelf({
  children,
  action,
}: {
  children: string;
  action?: ReactNode;
}) {
  return (
    <View style={[ui.dashed, { paddingVertical: 28 }]}>
      <Text style={[ui.muted, { textAlign: "center" }]}>{children}</Text>
      {action && <View style={{ marginTop: 14 }}>{action}</View>}
    </View>
  );
}

function Button({
  label,
  onPress,
  tone = "outline",
}: {
  label: string;
  onPress: () => void;
  tone?: "outline" | "dark" | "sage";
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.btn,
        tone === "outline"
          ? styles.btnOutline
          : {
              backgroundColor: bg(tone === "dark" ? colors.navy : colors.sage),
            },
        pressed && { opacity: 0.8 },
      ]}
      accessibilityRole="button"
    >
      <Text
        style={[
          styles.btnText,
          tone !== "outline" && {
            color: tc(tone === "dark" ? colors.cream : "#fff"),
          },
        ]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.25}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function SectionHeading({
  eyebrow,
  title,
  text,
  action,
}: {
  eyebrow: string;
  title: string;
  text?: string;
  action?: ReactNode;
}) {
  return (
    <View style={{ marginBottom: 16, gap: 4 }}>
      <Text style={styles.eyebrow}>{eyebrow}</Text>
      <Text style={styles.h2}>{title}</Text>
      {!!text && <Text style={[ui.muted, { marginTop: 4 }]}>{text}</Text>}
      {action && (
        <View style={{ marginTop: 10, alignSelf: "flex-start" }}>{action}</View>
      )}
    </View>
  );
}

function SearchIcon() {
  return (
    <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
      <Circle
        cx={11}
        cy={11}
        r={7}
        stroke={tc(colors.slate400)}
        strokeWidth={2}
      />
      <Path
        d="m20 20-3.5-3.5"
        stroke={tc(colors.slate400)}
        strokeWidth={2}
        strokeLinecap="round"
      />
    </Svg>
  );
}

function Skeleton({ width }: { width: number }) {
  const w = (width - GAP * 2) / 3;
  return (
    <Animated.View entering={FadeIn.duration(200)} style={{ gap: 18 }}>
      <View
        style={[
          ui.card,
          {
            height: 230,
            padding: 0,
            backgroundColor: bg("rgba(15,23,42,0.05)"),
            borderColor: bd("transparent"),
          },
        ]}
      />
      <View style={[styles.skel, { height: 46, borderRadius: 23 }]} />
      <View
        style={[styles.skel, { height: 24, width: 180, borderRadius: 8 }]}
      />
      <View style={{ flexDirection: "row", gap: GAP }}>
        {[0, 1, 2].map((i) => (
          <View
            key={i}
            style={[
              styles.skel,
              { width: w, aspectRatio: 2 / 3, borderRadius: 10 },
            ]}
          />
        ))}
      </View>
    </Animated.View>
  );
}

// ============================================================
// Page
// ============================================================

export default function ReadingPage() {
  const currentYear = new Date().getFullYear();
  const { width: screenWidth } = useWindowDimensions();
  const contentWidth = Math.min(screenWidth, MAX_WIDTH) - SIDE * 2;

  const [userId, setUserId] = useState<string | null>(null);
  const [books, setBooks] = useState<ShelfBook[]>([]);
  const [sessions, setSessions] = useState<SessionLite[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [datesOpen, setDatesOpen] = useState(false);

  const [view, setView] = useState<ShelfView>(() =>
    readSaved(VIEW_KEY) === "list" ? "list" : "grid",
  );
  const [query, setQuery] = useState("");
  const [yearFilter, setYearFilter] = useState<YearFilter>(null);
  const [expanded, setExpanded] = useState<Partial<Record<ShelfKey, boolean>>>(
    {},
  );

  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  const bodyY = useRef(0);
  const anchors = useRef<Partial<Record<Anchor, number>>>({});
  const toolbarH = useRef(64);

  function changeView(next: ShelfView) {
    setView(next);
    writeSaved(VIEW_KEY, next);
  }

  // ---------- Load ----------
  const load = useCallback(async (uid: string, quiet = false) => {
    if (!quiet) setLoading(true);
    setLoadError("");
    try {
      const data = await loadShelfData(uid);
      setBooks(data.books);
      setSessions(data.sessions);
    } catch (err) {
      console.warn("Reading page load failed:", (err as Error).message);
      if (!quiet)
        setLoadError(
          "Your shelves couldn't be loaded. Check your connection and try again.",
        );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user.id ?? null;
      setUserId(uid);
      if (uid) load(uid);
    });
  }, [load]);

  // Coming back from a book: refresh quietly so status, reviews and dates are current
  const firstFocus = useRef(true);
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      if (userId) load(userId, true);
    }, [userId, load]),
  );

  // A book added from the menu while you're here
  useEffect(
    () => onLibraryChange(() => userId && load(userId, true)),
    [userId, load],
  );

  async function refresh() {
    if (!userId) return;
    setRefreshing(true);
    await load(userId, true);
    setRefreshing(false);
  }

  // ---------- Derived ----------
  const stats = useMemo(
    () => computeStats(books, currentYear),
    [books, currentYear],
  );
  const insights = useMemo(
    () => computeInsights(books, sessions),
    [books, sessions],
  );
  const finishedBooks = useMemo(() => {
    const list = books.filter((b) => b.status === "finished");
    return list.sort(
      (a, b) =>
        Number(!!(a.savedStartedOn && a.savedFinishedOn)) -
          Number(!!(b.savedStartedOn && b.savedFinishedOn)) ||
        (b.finishedOn ?? "").localeCompare(a.finishedOn ?? ""),
    );
  }, [books]);

  // A date saved in the sheet: update the book here so the stats follow at once
  function datesSaved(
    bookId: string,
    startedOn: string | null,
    finishedOn: string | null,
  ) {
    setBooks((current) =>
      current.map((b) => {
        if (b.id !== bookId) return b;
        const sessionsFor = sessions
          .filter((s) => s.book_id === bookId)
          .map((s) => s.session_date)
          .sort();
        const start = startedOn ?? sessionsFor[0] ?? null;
        const end = finishedOn ?? sessionsFor[sessionsFor.length - 1] ?? null;
        return {
          ...b,
          savedStartedOn: startedOn,
          savedFinishedOn: finishedOn,
          startedOn: start,
          finishedOn: end,
          startEstimated: !startedOn && !!start,
          finishEstimated: !finishedOn && !!end,
        };
      }),
    );
  }

  const term = query.trim().toLowerCase();
  const shelves = useMemo(() => {
    const matches = (b: ShelfBook) =>
      !term ||
      b.title.toLowerCase().includes(term) ||
      (b.author ?? "").toLowerCase().includes(term);
    const pick = (key: ShelfKey) =>
      sortShelf(
        key,
        books.filter((b) => b.status === key && matches(b)),
      );
    const finishedAll = pick("finished");
    const finished =
      yearFilter === null
        ? finishedAll
        : finishedAll.filter((b) =>
            yearFilter === "unknown"
              ? !b.review?.finishedYear
              : b.review?.finishedYear === yearFilter,
          );
    return {
      reading: pick("reading"),
      want_to_read: pick("want_to_read"),
      finished,
      finishedAll,
      did_not_finish: pick("did_not_finish"),
    };
  }, [books, term, yearFilter]);

  const searchHasNoResults =
    !!term &&
    shelves.reading.length +
      shelves.want_to_read.length +
      shelves.finishedAll.length +
      shelves.did_not_finish.length ===
      0;
  const limit = SHELF_LIMIT[view];
  const visible = (key: ShelfKey, list: ShelfBook[]) =>
    expanded[key] ? list : list.slice(0, limit);
  const showAll = (key: ShelfKey) =>
    setExpanded((e) => ({ ...e, [key]: true }));
  const yearChips = stats.byYear.map((y) => y.year ?? ("unknown" as const));
  const reviewPct = stats.counts.finished
    ? Math.round((stats.reviewed / stats.counts.finished) * 100)
    : 0;

  // ---------- Jumping around the page ----------
  const setAnchor = (key: Anchor) => (y: number) => {
    anchors.current[key] = y;
  };
  function jumpTo(key: Anchor) {
    const y = anchors.current[key];
    if (y == null) return;
    scrollRef.current?.scrollTo({
      y: Math.max(0, bodyY.current + y - toolbarH.current - 8),
      animated: true,
    });
  }
  function pickYear(year: YearFilter) {
    setYearFilter(year);
    if (year !== null) requestAnimationFrame(() => jumpTo("finished"));
  }

  // ---------- Grid sizes ----------
  const cols = {
    featured: contentWidth >= 560 ? 3 : 2,
    shelf: contentWidth >= 820 ? 5 : contentWidth >= 560 ? 4 : 3,
  };
  const itemWidth = (n: number) =>
    Math.floor((contentWidth - GAP * (n - 1)) / n);

  function renderBooks(list: ShelfBook[], featured = false) {
    if (view === "list") {
      return (
        <View style={{ gap: 10 }}>
          {list.map((b) => (
            <ShelfBookItem
              key={b.id}
              book={b}
              view="list"
              width={contentWidth}
            />
          ))}
        </View>
      );
    }
    const n = featured ? cols.featured : cols.shelf;
    const w = itemWidth(n);
    return (
      <View style={styles.grid}>
        {list.map((b) => (
          <ShelfBookItem
            key={b.id}
            book={b}
            view="grid"
            width={w}
            featured={featured}
          />
        ))}
      </View>
    );
  }

  function showMore(total: number, keyName: ShelfKey) {
    if (expanded[keyName] || total <= limit) return null;
    return (
      <View style={{ marginTop: 18, alignItems: "center" }}>
        <Button
          label={`Show all ${total} ↓`}
          onPress={() => showAll(keyName)}
        />
      </View>
    );
  }

  const hasBooks = !loading && !loadError && books.length > 0;

  // ============================================================
  // Render
  // ============================================================

  return (
    <View style={styles.screen}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <View style={styles.topBar}>
          <Text style={styles.wordmark} maxFontSizeMultiplier={1.2}>
            The Archive
          </Text>
          <ProfileMenu />
        </View>

        <KeyboardAwareScrollView
          bottomOffset={28}
          ref={scrollRef}
          contentContainerStyle={styles.scroll}
          stickyHeaderIndices={hasBooks ? [1] : undefined}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={tc(colors.sage)}
              colors={[bg(colors.sage)]}
            />
          }
        >
          {/* ================= Header ================= */}
          <View style={styles.inner}>
            <Text style={styles.eyebrow}>Your reading life</Text>
            <Text style={styles.h1}>Reading</Text>
            <Text style={styles.lead}>
              What&apos;s open on the nightstand, what&apos;s waiting its turn,
              and everything you&apos;ve closed the last page on.
            </Text>

            {hasBooks && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginTop: 18, marginHorizontal: -SIDE }}
                contentContainerStyle={{ gap: 8, paddingHorizontal: SIDE }}
              >
                {(
                  [
                    {
                      key: "reading",
                      label: "Reading",
                      n: stats.counts.reading,
                    },
                    {
                      key: "want",
                      label: "Want to read",
                      n: stats.counts.want_to_read,
                    },
                    {
                      key: "finished",
                      label: "Finished",
                      n: stats.counts.finished,
                    },
                    { key: "insights", label: "How you read", n: null },
                    { key: "stats", label: "Stats", n: null },
                  ] as const
                ).map((link) => (
                  <Pressable
                    key={link.key}
                    onPress={() => jumpTo(link.key)}
                    style={({ pressed }) => [
                      styles.jump,
                      pressed && { opacity: 0.7 },
                    ]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.jumpText} maxFontSizeMultiplier={1.25}>
                      {link.label}
                    </Text>
                    {link.n !== null && (
                      <Text style={styles.jumpCount}>{link.n}</Text>
                    )}
                  </Pressable>
                ))}
              </ScrollView>
            )}

            {hasBooks && (
              <View style={{ marginTop: 22 }}>
                <StatStrip stats={stats} year={currentYear} />
              </View>
            )}

            {/* Reading goal for this year (opens the Goals page) */}
            <View style={{ marginTop: 14 }}>
              <GoalSummaryCard userId={userId} />
            </View>
          </View>

          {/* ================= Toolbar (sticks to the top) ================= */}
          {hasBooks ? (
            <View
              style={styles.toolbar}
              onLayout={(e) => (toolbarH.current = e.nativeEvent.layout.height)}
            >
              <View style={[styles.inner, styles.toolbarRow]}>
                <View style={styles.search}>
                  <SearchIcon />
                  <TextInput
                    value={query}
                    onChangeText={setQuery}
                    placeholder="Search title or author"
                    placeholderTextColor={tc(colors.slate400)}
                    style={styles.searchInput}
                    returnKeyType="search"
                    autoCorrect={false}
                    clearButtonMode="while-editing"
                    accessibilityLabel="Search your shelves"
                    maxFontSizeMultiplier={1.3}
                  />
                  {!!query && (
                    <Pressable
                      onPress={() => setQuery("")}
                      hitSlop={10}
                      accessibilityLabel="Clear search"
                    >
                      <Text style={styles.clear}>×</Text>
                    </Pressable>
                  )}
                </View>
                <ViewToggle view={view} onChange={changeView} />
              </View>
            </View>
          ) : (
            <View />
          )}

          {/* ================= Body ================= */}
          <View
            style={[styles.inner, { marginTop: 18 }]}
            onLayout={(e) => (bodyY.current = e.nativeEvent.layout.y)}
          >
            {loading ? (
              <Skeleton width={contentWidth} />
            ) : loadError ? (
              <View style={styles.errorBox}>
                <Text
                  style={{
                    color: tc("#a14e43"),
                    textAlign: "center",
                    fontSize: 14,
                    lineHeight: 21,
                  }}
                >
                  {loadError}
                </Text>
                <View style={{ marginTop: 14 }}>
                  <Button
                    tone="dark"
                    label="Try again"
                    onPress={() => userId && load(userId)}
                  />
                </View>
              </View>
            ) : books.length === 0 ? (
              <View
                style={[ui.card, { alignItems: "center", paddingVertical: 40 }]}
              >
                <View style={styles.emptyMark}>
                  <Text
                    style={{
                      fontFamily: fonts.serif,
                      fontSize: 28,
                      color: tc(colors.lilac),
                    }}
                  >
                    A
                  </Text>
                </View>
                <Text style={[styles.h2, { textAlign: "center" }]}>
                  Your shelves are empty
                </Text>
                <Text style={[ui.muted, { textAlign: "center", marginTop: 8 }]}>
                  Add books to your library and they&apos;ll be sorted here by
                  what you&apos;re reading, what&apos;s next and what
                  you&apos;ve finished.
                </Text>
                <View style={{ marginTop: 20 }}>
                  <Button
                    tone="sage"
                    label="Go to My Library"
                    onPress={() => goToMainPage("/library")}
                  />
                </View>
              </View>
            ) : (
              <>
                {searchHasNoResults ? (
                  <EmptyShelf
                    action={
                      <Button
                        label="Clear search"
                        onPress={() => setQuery("")}
                      />
                    }
                  >{`Nothing on your shelves matches “${query.trim()}”.`}</EmptyShelf>
                ) : (
                  <View style={{ gap: 40 }}>
                    {/* 1. Currently reading */}
                    <ShelfSection
                      title="Currently reading"
                      subtitle="Closest to the end first"
                      count={shelves.reading.length}
                      dot={colors.sage}
                      onLayout={setAnchor("reading")}
                    >
                      {shelves.reading.length === 0 ? (
                        <EmptyShelf
                          action={
                            shelves.want_to_read[0] ? (
                              <Button
                                tone="sage"
                                label={`Start ${shelves.want_to_read[0].title.length > 24 ? "your next book" : shelves.want_to_read[0].title}`}
                                onPress={() =>
                                  openBook(shelves.want_to_read[0].id)
                                }
                              />
                            ) : undefined
                          }
                        >
                          {term
                            ? "No current reads match your search."
                            : "Nothing on the nightstand right now."}
                        </EmptyShelf>
                      ) : (
                        renderBooks(shelves.reading, true)
                      )}
                    </ShelfSection>

                    {/* 2. Want to read */}
                    <ShelfSection
                      title="Want to read"
                      subtitle="Most recently added first"
                      count={shelves.want_to_read.length}
                      dot={colors.lilac}
                      onLayout={setAnchor("want")}
                    >
                      {shelves.want_to_read.length === 0 ? (
                        <EmptyShelf>
                          {term
                            ? "Nothing on this shelf matches your search."
                            : "Your to-read pile is empty. Lucky you, or time to go shopping."}
                        </EmptyShelf>
                      ) : (
                        <>
                          {renderBooks(
                            visible("want_to_read", shelves.want_to_read),
                          )}
                          {showMore(
                            shelves.want_to_read.length,
                            "want_to_read",
                          )}
                        </>
                      )}
                    </ShelfSection>

                    {/* 3. Finished */}
                    <ShelfSection
                      title="Finished"
                      count={shelves.finishedAll.length}
                      dot={colors.navy}
                      onLayout={setAnchor("finished")}
                      subtitle={
                        stats.counts.finished > 0 ? (
                          <View style={styles.reviewed}>
                            <View style={{ width: 90 }}>
                              <GrowBar
                                percent={reviewPct}
                                color={tc(colors.sage)}
                                height={5}
                              />
                            </View>
                            <Text style={styles.reviewedText}>
                              {stats.reviewed} of {stats.counts.finished}{" "}
                              reviewed
                            </Text>
                          </View>
                        ) : undefined
                      }
                      toolbar={
                        yearChips.length > 1 ? (
                          <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            style={{ marginHorizontal: -SIDE }}
                            contentContainerStyle={{
                              gap: 6,
                              paddingHorizontal: SIDE,
                            }}
                          >
                            {[null, ...yearChips].map((year) => {
                              const active = yearFilter === year;
                              return (
                                <Pressable
                                  key={String(year)}
                                  onPress={() => setYearFilter(year)}
                                  style={[styles.chip, active && styles.chipOn]}
                                  accessibilityRole="button"
                                  accessibilityState={{ selected: active }}
                                >
                                  <Text
                                    style={[
                                      styles.chipText,
                                      active && styles.chipTextOn,
                                    ]}
                                    maxFontSizeMultiplier={1.2}
                                  >
                                    {year === null
                                      ? "All years"
                                      : year === "unknown"
                                        ? "No date"
                                        : year}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </ScrollView>
                        ) : undefined
                      }
                    >
                      {shelves.finished.length === 0 ? (
                        <EmptyShelf
                          action={
                            yearFilter !== null ? (
                              <Button
                                label="Show all years"
                                onPress={() => setYearFilter(null)}
                              />
                            ) : undefined
                          }
                        >
                          {yearFilter !== null
                            ? `No finished books ${yearFilter === "unknown" ? "without a date" : `in ${yearFilter}`}${term ? " match your search" : ""}.`
                            : term
                              ? "No finished books match your search."
                              : "Books you finish will land here. Mark one as finished from its page."}
                        </EmptyShelf>
                      ) : (
                        <>
                          {renderBooks(visible("finished", shelves.finished))}
                          {showMore(shelves.finished.length, "finished")}
                        </>
                      )}
                    </ShelfSection>

                    {/* 4. Did not finish (folded away) */}
                    {shelves.did_not_finish.length > 0 && (
                      <ShelfSection
                        title="Did not finish"
                        subtitle="Not every book is for everyone"
                        count={shelves.did_not_finish.length}
                        dot="#b07a6a"
                        defaultOpen={false}
                      >
                        {renderBooks(
                          visible("did_not_finish", shelves.did_not_finish),
                        )}
                        {showMore(
                          shelves.did_not_finish.length,
                          "did_not_finish",
                        )}
                      </ShelfSection>
                    )}
                  </View>
                )}

                {/* ================= How you read ================= */}
                <View
                  style={{ marginTop: 56 }}
                  onLayout={(e) =>
                    setAnchor("insights")(e.nativeEvent.layout.y)
                  }
                >
                  <SectionHeading
                    eyebrow="Speed, pace & habits"
                    title="How you read"
                    text="Based on what you log in your diary and the days you start and finish your books. The more you log, the more accurate it gets."
                    action={
                      finishedBooks.length > 0 ? (
                        <Button
                          label="Edit reading dates"
                          onPress={() => setDatesOpen(true)}
                        />
                      ) : undefined
                    }
                  />
                  <ReadingInsights
                    insights={insights}
                    onAddDates={() => setDatesOpen(true)}
                  />
                </View>

                {/* ================= Stats ================= */}
                <View
                  style={{ marginTop: 56 }}
                  onLayout={(e) => setAnchor("stats")(e.nativeEvent.layout.y)}
                >
                  <SectionHeading
                    eyebrow="In numbers"
                    title="Your reading, at a glance"
                  />
                  <View style={{ gap: 14 }}>
                    <FinishedByYear
                      data={stats.byYear}
                      selected={yearFilter}
                      onSelect={pickYear}
                      currentYear={currentYear}
                      reviews={{
                        finished: stats.counts.finished,
                        reviewed: stats.reviewed,
                        written: stats.writtenReviews,
                        unreviewed: stats.unreviewed,
                      }}
                    />
                    <RatingBreakdown
                      dist={stats.ratingDist}
                      avg={stats.avgRating}
                    />
                    <TopAuthors authors={stats.topAuthors} />
                  </View>
                </View>
              </>
            )}
          </View>
        </KeyboardAwareScrollView>
      </SafeAreaView>

      {userId && (
        <ReadingDatesSheet
          open={datesOpen}
          onClose={() => setDatesOpen(false)}
          userId={userId}
          books={finishedBooks}
          onSaved={datesSaved}
        />
      )}
    </View>
  );
}

// ============================================================
// Styles
// ============================================================

const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: colors.cream },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  wordmark: { fontFamily: fonts.serif, fontSize: 20, color: colors.navy },
  scroll: { paddingBottom: 70 },
  inner: {
    width: "100%",
    maxWidth: MAX_WIDTH,
    alignSelf: "center",
    paddingHorizontal: SIDE,
  },

  eyebrow: {
    fontSize: 11.5,
    fontWeight: "600",
    letterSpacing: 2.4,
    textTransform: "uppercase",
    color: colors.sage,
  },
  h1: {
    marginTop: 8,
    fontFamily: fonts.serif,
    fontSize: 40,
    lineHeight: 48,
    color: colors.navy,
  },
  h2: {
    fontFamily: fonts.serif,
    fontSize: 28,
    lineHeight: 36,
    color: colors.navy,
  },
  lead: { marginTop: 8, fontSize: 16, lineHeight: 24, color: colors.slate600 },

  jump: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 40,
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
  },
  jumpText: { fontSize: 14, color: colors.slate600 },
  jumpCount: { fontSize: 12, color: colors.slate400 },

  toolbar: {
    backgroundColor: colors.cream,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(15,23,42,0.05)",
    marginTop: 18,
  },
  toolbarRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  search: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: 23,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    color: colors.navy,
    paddingVertical: 10,
    includeFontPadding: false,
  },
  clear: { fontSize: 20, color: colors.slate400, lineHeight: 22 },

  grid: { flexDirection: "row", flexWrap: "wrap", columnGap: GAP, rowGap: 22 },
  reviewed: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginLeft: 19,
    marginTop: 4,
  },
  reviewedText: { fontSize: 13, color: colors.slate500 },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    justifyContent: "center",
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 12.5, fontWeight: "500", color: colors.slate600 },
  chipTextOn: { color: colors.cream },

  btn: {
    minHeight: 46,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
  btnOutline: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
  },
  btnText: { fontSize: 14.5, fontWeight: "600", color: colors.navy },

  errorBox: {
    borderRadius: 24,
    backgroundColor: "#fbefed",
    borderWidth: 1,
    borderColor: "rgba(239,68,68,0.2)",
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: "center",
  },
  emptyMark: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.lilacSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 18,
  },
  skel: { backgroundColor: "rgba(15,23,42,0.06)" },
}));
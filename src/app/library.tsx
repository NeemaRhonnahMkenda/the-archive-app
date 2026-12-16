// src/app/library.tsx
// My Library: your books as a grid of covers, with stats, search, shelf and mood filters and sorting.
// Archie greets you at the top, helps you pick your next read, and nudges the books
// that have waited longest. Same data as the website's Library page.

import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import { BarcodeGlyph, useAddBook } from "@/components/add/AddBookSheet";
import PendingBooksCard from "@/components/add/PendingBooksCard";
import Archie from "@/components/archie/Archie";
import Glow from "@/components/Glow";
import GoalSummaryCard from "@/components/goals/GoalSummaryCard";
import ArchieGreeting from "@/components/library/ArchieGreeting";
import BookCard from "@/components/library/BookCard";
import DiscoverSection from "@/components/library/DiscoverSection";
import LibraryStatsCard from "@/components/library/LibraryStatsCard";
import SortSheet from "@/components/library/SortSheet";
import ProfileMenu from "@/components/nav/ProfileMenu";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  computeStats,
  fetchBooksPage,
  fetchFacets,
  normaliseStatus,
  onBookChange,
  onLibraryChange,
  PAGE_SIZE,
  signCovers,
  SORT_OPTIONS,
  STATUS_META,
  STATUS_ORDER,
  type Book,
  type LibraryStats,
  type SortKey,
  type StatusFilter,
} from "@/lib/library";
import { moodMeta, MOODS } from "@/lib/moods";
import { supabase } from "@/lib/supabase";

const SIDE = 20; // screen padding
const GAP = 14; // space between covers

// ------------------------------------------------------------
// Icons
// ------------------------------------------------------------

function SearchIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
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
function SortIcon() {
  return (
    <Svg width={16} height={16} viewBox="0 0 24 24" fill="none">
      <Path
        d="M7 4v16m0 0-3-3m3 3 3-3M17 20V4m0 0-3 3m3-3 3 3"
        stroke={tc(colors.navy)}
        strokeWidth={1.8}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

// ------------------------------------------------------------
// Screen
// ------------------------------------------------------------

export default function Library() {
  const { width } = useWindowDimensions();
  const columns = width >= 900 ? 6 : width >= 600 ? 4 : 3;
  const cardWidth = Math.floor(
    (width - SIDE * 2 - GAP * (columns - 1)) / columns,
  );

  const [userId, setUserId] = useState<string | null>(null);

  const [stats, setStats] = useState<LibraryStats | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const addBook = useAddBook();
  const insets = useSafeAreaInsets();
  const [error, setError] = useState("");

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState(""); // debounced
  const [status, setStatus] = useState<StatusFilter>("all");
  const [mood, setMood] = useState<string | null>(null);
  const [sort, setSort] = useState<SortKey>("newest");
  const [sortOpen, setSortOpen] = useState(false);

  const requestId = useRef(0); // ignore answers to older searches

  // Who's signed in
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setUserId(data.session?.user.id ?? null);
    });
  }, []);

  // Wait until you stop typing before searching
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput.trim()), 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const loadStats = useCallback(async (uid: string) => {
    try {
      setStats(computeStats(await fetchFacets(uid)));
    } catch (err) {
      console.warn("Library stats failed:", (err as Error).message);
    }
  }, []);

  const loadFirstPage = useCallback(
    async (uid: string) => {
      const id = ++requestId.current;
      setError("");
      try {
        const page = await fetchBooksPage({
          userId: uid,
          search,
          status,
          sort,
          mood,
          from: 0,
        });
        await signCovers(page);
        if (id !== requestId.current) return;
        setBooks(page);
        setHasMore(page.length === PAGE_SIZE);
      } catch (err) {
        if (id !== requestId.current) return;
        console.warn("Library load failed:", (err as Error).message);
        setError(
          "Your library couldn't be loaded. Check your connection and try again.",
        );
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    [search, status, sort, mood],
  );

  // First load, and whenever search, shelf or sort changes
  useEffect(() => {
    if (!userId) return;
    setLoading(true);
    loadFirstPage(userId);
  }, [userId, loadFirstPage]);

  useEffect(() => {
    if (userId) loadStats(userId);
  }, [userId, loadStats]);

  // Changes made on a book page show up here straight away
  useEffect(
    () =>
      onBookChange((patch) => {
        setBooks((current) =>
          current
            .map((b) => (b.id === patch.id ? { ...b, ...patch } : b))
            .filter(
              (b) =>
                b.id !== patch.id ||
                ((status === "all" ||
                  !patch.status ||
                  normaliseStatus(patch.status) === status) &&
                  (!mood || !patch.moods || patch.moods.includes(mood))),
            ),
        );
        if (userId) loadStats(userId);
      }),
    [userId, status, mood, loadStats],
  );

  // A book added from the "Add a book" sheet (here or from the menu): reload the first page and the numbers
  useEffect(
    () =>
      onLibraryChange(() => {
        if (!userId) return;
        loadFirstPage(userId);
        loadStats(userId);
      }),
    [userId, loadFirstPage, loadStats],
  );

  async function loadMore() {
    if (!userId || loading || loadingMore || !hasMore) return;
    const id = requestId.current;
    setLoadingMore(true);
    try {
      const page = await fetchBooksPage({
        userId,
        search,
        status,
        sort,
        mood,
        from: books.length,
      });
      await signCovers(page);
      if (id !== requestId.current) return;
      setBooks((current) => [
        ...current,
        ...page.filter((b) => !current.some((c) => c.id === b.id)),
      ]);
      setHasMore(page.length === PAGE_SIZE);
    } catch (err) {
      console.warn("Loading more failed:", (err as Error).message);
    } finally {
      setLoadingMore(false);
    }
  }

  async function refresh() {
    if (!userId) return;
    setRefreshing(true);
    await Promise.all([loadFirstPage(userId), loadStats(userId)]);
    setRefreshing(false);
  }

  const openBook = useCallback((book: Book) => {
    router.push({ pathname: "/book/[id]", params: { id: book.id } });
  }, []);

  const filtered = !!search || status !== "all" || !!mood;
  const clearFilters = useCallback(() => {
    setSearchInput("");
    setStatus("all");
    setMood(null);
  }, []);
  const anyMoods = !!stats && Object.values(stats.moodCounts).some((n) => n > 0);
  const sortLabel = SORT_OPTIONS.find((o) => o.value === sort)?.label ?? "Sort";

  // Passed as an element (not a component) so the search box keeps focus while you type
  const header = useMemo(
    () => (
      <View style={styles.headerWrap}>
        <Animated.View entering={FadeInDown.duration(450)}>
          <Text style={styles.eyebrow}>YOUR COLLECTION</Text>
          <Text style={styles.title} accessibilityRole="header">
            My Library
          </Text>

          {/* Archie: his mood follows your day; tap him for facts and tips */}
          <ArchieGreeting userId={userId} stats={stats} />

          {/* Add a book: scan the barcode or type the ISBN */}
          <View style={styles.addRow}>
            <Pressable
              onPress={() => addBook.open("scan")}
              style={({ pressed }) => [
                styles.addBtn,
                styles.addPrimary,
                pressed && { opacity: 0.85 },
              ]}
              accessibilityRole="button"
            >
              <BarcodeGlyph color={tc("#fff")} />
              <Text
                style={styles.addPrimaryText}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
              >
                Scan barcode
              </Text>
            </Pressable>
            <Pressable
              onPress={() => addBook.open("type")}
              style={({ pressed }) => [
                styles.addBtn,
                styles.addOutline,
                pressed && { opacity: 0.75 },
              ]}
              accessibilityRole="button"
            >
              <Text
                style={styles.addOutlineText}
                numberOfLines={1}
                maxFontSizeMultiplier={1.2}
              >
                Type ISBN
              </Text>
            </Pressable>
          </View>

          {/* Books saved for later while offline */}
          <PendingBooksCard userId={userId} />
        </Animated.View>

        {stats && stats.total > 0 && (
          <Animated.View
            entering={FadeInDown.delay(100).duration(450)}
            style={{ marginTop: 20 }}
          >
            <LibraryStatsCard stats={stats} />
          </Animated.View>
        )}

        {/* This year's reading goal: progress ring, pace and next step (opens Goals) */}
        <Animated.View
          entering={FadeInDown.delay(160).duration(450)}
          style={{ marginTop: 14 }}
        >
          <GoalSummaryCard userId={userId} />
        </Animated.View>

        {/* What should I read next? and books waiting the longest (hidden while filtering) */}
        {!filtered && <DiscoverSection userId={userId} />}

        {/* Search */}
        <View style={styles.search}>
          <SearchIcon />
          <TextInput
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder="Search title or author"
            placeholderTextColor={tc(colors.slate400)}
            style={styles.searchInput}
            returnKeyType="search"
            autoCorrect={false}
            clearButtonMode="while-editing"
            selectionColor={tc(colors.sage)}
            cursorColor={tc(colors.sage)}
          />
          {!!searchInput && (
            <Pressable
              onPress={() => setSearchInput("")}
              hitSlop={10}
              accessibilityLabel="Clear search"
            >
              <Text style={styles.clear}>✕</Text>
            </Pressable>
          )}
        </View>

        {/* Shelves + sort */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
          style={{ marginHorizontal: -SIDE }}
        >
          {(["all", ...STATUS_ORDER] as StatusFilter[]).map((s) => {
            const active = status === s;
            const count = s === "all" ? stats?.total : stats?.counts[s];
            return (
              <Pressable
                key={s}
                onPress={() => setStatus(s)}
                style={[styles.chip, active && styles.chipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                {s !== "all" && (
                  <View
                    style={[
                      styles.chipDot,
                      {
                        backgroundColor: bg(
                          active ? colors.cream : STATUS_META[s].dot,
                        ),
                      },
                    ]}
                  />
                )}
                <Text
                  style={[styles.chipText, active && styles.chipTextActive]}
                >
                  {s === "all" ? "All books" : STATUS_META[s].short}
                  {count != null ? `  ${count}` : ""}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {/* Moods you've tagged (on a book's page) */}
        {anyMoods && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={[styles.chips, { paddingTop: 8 }]}
            style={{ marginHorizontal: -SIDE }}
          >
            {MOODS.filter((m) => (stats?.moodCounts[m.value] ?? 0) > 0 || mood === m.value).map(
              (m) => {
                const active = mood === m.value;
                return (
                  <Pressable
                    key={m.value}
                    onPress={() => setMood(active ? null : m.value)}
                    style={[styles.chip, styles.moodChip, active && styles.moodChipActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={`${m.label} books`}
                  >
                    <Text style={styles.moodEmoji}>{m.emoji}</Text>
                    <Text style={[styles.chipText, active && styles.moodTextActive]}>
                      {m.label}
                      {`  ${stats?.moodCounts[m.value] ?? 0}`}
                    </Text>
                  </Pressable>
                );
              },
            )}
          </ScrollView>
        )}

        <View style={styles.resultRow}>
          <Text style={styles.resultText}>
            {loading
              ? "Loading…"
              : filtered
                ? `${books.length}${hasMore ? "+" : ""} ${books.length === 1 ? "match" : "matches"}`
                : `Showing ${sortLabel.toLowerCase()}`}
          </Text>
          <Pressable
            onPress={() => setSortOpen(true)}
            style={({ pressed }) => [
              styles.sortButton,
              pressed && { opacity: 0.7 },
            ]}
            accessibilityRole="button"
          >
            <SortIcon />
            <Text style={styles.sortText}>{sortLabel}</Text>
          </Pressable>
        </View>
      </View>
    ),
    [
      stats,
      searchInput,
      status,
      mood,
      anyMoods,
      loading,
      filtered,
      books.length,
      hasMore,
      sortLabel,
      addBook,
      userId,
    ],
  );

  // ---------- Empty / loading / error ----------
  function renderEmpty() {
    if (loading) {
      return (
        <View style={[styles.skeletonGrid, { gap: GAP }]}>
          {Array.from({ length: columns * 2 }, (_, i) => (
            <View key={i} style={{ width: cardWidth }}>
              <View style={[styles.skeletonCover]} />
              <View style={[styles.skeletonLine, { width: "85%" }]} />
              <View style={[styles.skeletonLine, { width: "55%" }]} />
            </View>
          ))}
        </View>
      );
    }
    if (error) {
      return (
        <View style={styles.empty}>
          <Archie mood="worried" size={84} />
          <Text style={styles.emptyTitle}>Archie can&apos;t reach your shelves</Text>
          <Text style={styles.emptyText}>{error}</Text>
          <Pressable onPress={refresh} style={styles.emptyButton}>
            <Text style={styles.emptyButtonText}>Try again</Text>
          </Pressable>
        </View>
      );
    }
    if (filtered) {
      const moodLabel = mood ? moodMeta(mood)?.label.toLowerCase() : null;
      return (
        <View style={styles.empty}>
          <Archie mood="sleepy" size={84} />
          <Text style={styles.emptyTitle}>Nothing matches</Text>
          <Text style={styles.emptyText}>
            {search
              ? `Archie looked everywhere, but no books match "${search}"${status !== "all" || mood ? " with these filters" : ""}.`
              : moodLabel
                ? `No ${moodLabel} books${status !== "all" ? " on this shelf" : ""} yet. Tag moods on a book's page.`
                : "No books on this shelf yet."}
          </Text>
          <Pressable onPress={clearFilters} style={styles.emptyButton}>
            <Text style={styles.emptyButtonText}>Show all books</Text>
          </Pressable>
        </View>
      );
    }
    return (
      <View style={styles.empty}>
        <Archie mood="happy" size={96} />
        <Text style={styles.emptyTitle}>Your shelves are empty</Text>
        <Text style={styles.emptyText}>
          Hi, I&apos;m Archie! Scan the barcode on the back of a book, or type
          its ISBN, and I&apos;ll put it on your shelf.
        </Text>
        <Pressable
          onPress={() => addBook.open("scan")}
          style={[styles.emptyButton, { backgroundColor: bg(colors.sage) }]}
          accessibilityRole="button"
        >
          <Text style={[styles.emptyButtonText, { color: tc("#fff") }]}>
            Add your first book
          </Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        {/* Top bar */}
        <View style={styles.topBar}>
          <Text style={styles.wordmark}>The Archive</Text>
          <ProfileMenu />
        </View>

        <FlatList
          key={columns} // FlatList needs a fresh mount when the column count changes
          data={loading && !books.length ? [] : books}
          keyExtractor={(b) => b.id}
          numColumns={columns}
          renderItem={({ item }) => (
            <BookCard book={item} width={cardWidth} onPress={openBook} />
          )}
          columnWrapperStyle={{ gap: GAP }}
          contentContainerStyle={styles.list}
          ListHeaderComponent={header}
          ListEmptyComponent={renderEmpty()}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                style={{ marginVertical: 24 }}
                color={tc(colors.sage)}
              />
            ) : (
              <View style={{ height: 24 }} />
            )
          }
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={tc(colors.sage)}
              colors={[bg(colors.sage)]}
            />
          }
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
          initialNumToRender={12}
          windowSize={7}
        />

        {loading && books.length > 0 && (
          <Animated.View
            entering={FadeIn}
            style={styles.updating}
            pointerEvents="none"
          >
            <ActivityIndicator size="small" color={tc(colors.sage)} />
          </Animated.View>
        )}
      </SafeAreaView>

      {/* Always-there shortcut while you scroll */}
      <Pressable
        onPress={() => addBook.open("scan")}
        style={({ pressed }) => [
          styles.fab,
          { bottom: 24 + insets.bottom },
          pressed && { transform: [{ scale: 0.95 }] },
        ]}
        accessibilityRole="button"
        accessibilityLabel="Add a book"
      >
        <Text style={styles.fabPlus} maxFontSizeMultiplier={1}>
          +
        </Text>
      </Pressable>

      <SortSheet
        open={sortOpen}
        value={sort}
        onChange={setSort}
        onClose={() => setSortOpen(false)}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: colors.cream },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SIDE,
    paddingVertical: 8,
  },
  wordmark: { fontFamily: fonts.serif, fontSize: 20, color: colors.navy },

  list: { paddingHorizontal: SIDE, paddingBottom: 110, rowGap: 22 },
  headerWrap: { paddingTop: 12, paddingBottom: 4 },

  eyebrow: {
    fontSize: 12,
    letterSpacing: 3,
    fontWeight: "600",
    color: colors.sage,
    marginBottom: 6,
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 38,
    lineHeight: 44,
    color: colors.navy,
  },
  addRow: { flexDirection: "row", gap: 10, marginTop: 16 },
  addBtn: {
    minHeight: 46,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 23,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  addPrimary: { flex: 1.2, backgroundColor: colors.sage },
  addPrimaryText: {
    color: "#fff",
    fontSize: 14.5,
    fontWeight: "600",
    flexShrink: 1,
  },
  addOutline: {
    flex: 1,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
  },
  addOutlineText: {
    color: colors.navy,
    fontSize: 14.5,
    fontWeight: "600",
    flexShrink: 1,
  },
  fab: {
    position: "absolute",
    right: 20,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.navy,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: colors.navy,
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  fabPlus: { color: colors.cream, fontSize: 30, lineHeight: 32, marginTop: -2 },

  search: {
    marginTop: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 50,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
  },
  searchInput: {
    flex: 1,
    minHeight: 46,
    paddingVertical: 0,
    fontSize: 16,
    color: colors.navy,
    includeFontPadding: false,
  },
  clear: { fontSize: 14, color: colors.slate400, paddingHorizontal: 4 },

  chips: { gap: 8, paddingHorizontal: SIDE, paddingTop: 14, paddingBottom: 2 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.85)",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
  },
  chipActive: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipDot: { width: 7, height: 7, borderRadius: 4 },
  chipText: { fontSize: 13, fontWeight: "500", color: colors.slate600 },
  chipTextActive: { color: colors.cream, fontWeight: "600" },
  moodChip: { height: 34, paddingHorizontal: 12, gap: 5 },
  moodChipActive: {
    backgroundColor: colors.sageSoft,
    borderColor: colors.sage,
    borderWidth: 1.5,
  },
  moodEmoji: { fontSize: 14 },
  moodTextActive: { color: colors.sageDark, fontWeight: "700" },

  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 16,
    marginBottom: 4,
  },
  resultText: { fontSize: 13, color: colors.slate500 },
  sortButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: 999,
    backgroundColor: "rgba(15,23,42,0.05)",
  },
  sortText: { fontSize: 13, fontWeight: "600", color: colors.navy },

  skeletonGrid: { flexDirection: "row", flexWrap: "wrap", rowGap: 22 },
  skeletonCover: {
    aspectRatio: 2 / 3,
    borderRadius: 8,
    backgroundColor: "rgba(15,23,42,0.07)",
  },
  skeletonLine: {
    height: 10,
    borderRadius: 5,
    backgroundColor: "rgba(15,23,42,0.07)",
    marginTop: 9,
  },

  empty: {
    alignItems: "center",
    paddingVertical: 48,
    paddingHorizontal: 12,
    gap: 10,
  },
  emptyTitle: { fontFamily: fonts.serif, fontSize: 24, color: colors.navy },
  emptyText: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.slate500,
    textAlign: "center",
    maxWidth: 320,
  },
  emptyButton: {
    marginTop: 8,
    paddingHorizontal: 20,
    height: 44,
    borderRadius: 999,
    backgroundColor: colors.navy,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyButtonText: { fontSize: 14, fontWeight: "600", color: colors.cream },

  updating: {
    position: "absolute",
    top: 70,
    alignSelf: "center",
    backgroundColor: "#fff",
    borderRadius: 999,
    padding: 8,
    elevation: 3,
    shadowColor: colors.navy,
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
}));
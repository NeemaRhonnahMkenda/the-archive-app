// src/app/wishlist.tsx
// "Want to Read": books you're hoping to get. Search by title, author or ISBN (or scan
// the barcode in a bookshop) to see whether you already own it, add it to your wishlist,
// share the list, and move a book into your library when you get it.
// Mirrors the website's wishlist page; searches Open Library and Google Books (and ISBNdb if on).

import { router } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
} from "react-native-keyboard-controller";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Path } from "react-native-svg";

import Glow from "@/components/Glow";
import { BarcodeGlyph } from "@/components/add/AddBookSheet";
import BarcodeScanner from "@/components/add/BarcodeScanner";
import Toast, { type ToastState } from "@/components/book/Toast";
import BookCover from "@/components/library/BookCover";
import ProfileMenu from "@/components/nav/ProfileMenu";
import MoveToLibrarySheet from "@/components/wishlist/MoveToLibrarySheet";
import ShareWishlistCard from "@/components/wishlist/ShareWishlistCard";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  cleanIsbn,
  ISBN_PATTERN,
  LookupError,
  lookupIsbn,
  searchCatalogue,
  type BookResult,
} from "@/lib/addBook";
import { showAlert } from "@/lib/dialog";
import { emitLibraryChange, onLibraryChange } from "@/lib/library";
import { supabase } from "@/lib/supabase";
import {
  addToWishlist,
  buildIndex,
  dedupeResults,
  itemAsKeys,
  loadWishlist,
  matchBook,
  removeFromWishlist,
  resultKey,
  yearOf,
  type BookKeys,
  type WishlistItem,
} from "@/lib/wishlist";

const SIDE = 16;
const GAP = 14;
const MAX_WIDTH = 900;

export default function WishlistPage() {
  const { width: screenWidth } = useWindowDimensions();
  const contentWidth = Math.min(screenWidth, MAX_WIDTH) - SIDE * 2;
  const columns =
    contentWidth >= 820
      ? 5
      : contentWidth >= 600
        ? 4
        : contentWidth >= 420
          ? 3
          : 2;
  const cardWidth = Math.floor((contentWidth - GAP * (columns - 1)) / columns);

  // Data
  const [userId, setUserId] = useState<string | null>(null);
  const [items, setItems] = useState<WishlistItem[]>([]);
  const [libraryKeys, setLibraryKeys] = useState<BookKeys[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");

  // Search
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<BookResult[] | null>(null);
  const [searchError, setSearchError] = useState("");
  const [isbnLookup, setIsbnLookup] = useState(false);
  const [fromScan, setFromScan] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [addingKey, setAddingKey] = useState<string | null>(null);

  // Wishlist
  const [filter, setFilter] = useState("");
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [moving, setMoving] = useState<WishlistItem | null>(null);
  const [toast, setToast] = useState<ToastState>(null);

  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const showToast = useCallback(
    (
      type: "success" | "error",
      message: string,
      action?: { label: string; onPress: () => void },
    ) => setToast({ type, message, key: Date.now(), action }),
    [],
  );

  // ============================================================
  // Load
  // ============================================================

  const load = useCallback(async (uid: string, quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const data = await loadWishlist(uid);
      setItems(data.items);
      setLibraryKeys(data.libraryKeys);
      setLoadError(data.error);
    } catch {
      setLoadError("Your wishlist couldn't be loaded. Pull down to try again.");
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

  // A book added to the library elsewhere: refresh the "you own this" checks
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

  // ============================================================
  // Matching
  // ============================================================

  const libraryIndex = useMemo(() => buildIndex(libraryKeys), [libraryKeys]);
  const wishlistIndex = useMemo(
    () => buildIndex(items.map(itemAsKeys)),
    [items],
  );
  const libraryMatch = (b: BookKeys) => matchBook(libraryIndex, b);
  const wishlistMatch = (b: BookKeys) => matchBook(wishlistIndex, b);

  // ============================================================
  // Search
  // ============================================================

  async function searchByIsbn(isbn: string) {
    setSearching(true);
    setSearchError("");
    setResults(null);
    setIsbnLookup(true);
    try {
      setResults([await lookupIsbn(isbn)]);
    } catch (err) {
      setResults([]);
      setSearchError(
        err instanceof LookupError
          ? err.kind === "not_found"
            ? `No book found for ISBN ${isbn}. Try searching by the title instead.`
            : err.message
          : "The lookup failed. Check your connection and try again.",
      );
    } finally {
      setSearching(false);
    }
  }

  async function searchByText(q: string) {
    setSearching(true);
    setSearchError("");
    setResults(null);
    setIsbnLookup(false);
    try {
      setResults(dedupeResults(await searchCatalogue(q)));
    } catch (err) {
      setResults([]);
      setSearchError(
        err instanceof LookupError
          ? err.message
          : "The search failed. Check your connection and try again.",
      );
    } finally {
      setSearching(false);
    }
  }

  async function runSearch() {
    const q = query.trim();
    setFromScan(false);
    setScanning(false);
    Keyboard.dismiss();
    if (q.length < 2) {
      setSearchError("Type a title, an author, or an ISBN.");
      return;
    }
    const isbn = cleanIsbn(q);
    if (ISBN_PATTERN.test(isbn)) await searchByIsbn(isbn);
    else await searchByText(q);
  }

  function clearSearch() {
    setQuery("");
    setResults(null);
    setSearchError("");
    setIsbnLookup(false);
    setFromScan(false);
  }

  function startScanning() {
    Keyboard.dismiss();
    setSearchError("");
    setResults(null);
    setIsbnLookup(false);
    setFromScan(false);
    setScanning(true);
  }

  function scanned(code: string) {
    setScanning(false);
    setQuery(code);
    setFromScan(true);
    searchByIsbn(code);
  }

  function searchTitleInstead() {
    setQuery("");
    setResults(null);
    setSearchError("");
    setFromScan(false);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
    setTimeout(() => inputRef.current?.focus(), 250);
  }

  // ============================================================
  // Add / remove / move
  // ============================================================

  async function add(result: BookResult) {
    if (!userId || !result.title) return;
    const key = resultKey(result);
    setAddingKey(key);
    try {
      const item = await addToWishlist(userId, result);
      setItems((current) => [item, ...current]);
      showToast("success", `Added “${result.title}” to your wishlist.`);
    } catch (e) {
      showToast("error", (e as Error).message);
    } finally {
      setAddingKey(null);
    }
  }

  function remove(item: WishlistItem) {
    showAlert(
      "Remove from your wishlist?",
      `“${item.title}” will be taken off your wishlist.`,
      [
        { text: "Keep it", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            if (!userId) return;
            setRemovingId(item.id);
            const previous = items;
            setItems((current) => current.filter((i) => i.id !== item.id));
            try {
              await removeFromWishlist(userId, item.id);
              showToast("success", `Removed “${item.title}”.`);
            } catch (e) {
              setItems(previous);
              showToast("error", (e as Error).message);
            } finally {
              setRemovingId(null);
            }
          },
        },
      ],
    );
  }

  function moved(
    item: WishlistItem,
    newBookId: string | null,
    title: string,
    author: string | null,
  ) {
    setItems((current) => current.filter((i) => i.id !== item.id));
    setLibraryKeys((current) => [
      ...current,
      { isbn13: item.isbn_13, isbn10: item.isbn_10, title, author },
    ]);
    setMoving(null);
    emitLibraryChange();
    showToast("success", `“${title}” is now in your library.`, {
      label: "Open it",
      onPress: () =>
        newBookId
          ? router.push({ pathname: "/book/[id]", params: { id: newBookId } })
          : router.navigate("/library"),
    });
  }

  // ============================================================
  // Derived
  // ============================================================

  const filteredItems = useMemo(() => {
    const term = filter.trim().toLowerCase();
    if (!term) return items;
    return items.filter(
      (i) =>
        i.title.toLowerCase().includes(term) ||
        (i.author ?? "").toLowerCase().includes(term) ||
        (i.isbn_13 ?? "").includes(term) ||
        (i.isbn_10 ?? "").toLowerCase().includes(term),
    );
  }, [items, filter]);

  const singleResult = isbnLookup && results?.length === 1 ? results[0] : null;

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

        <View style={{ flex: 1 }}>
          <KeyboardAwareScrollView
            bottomOffset={28}
            ref={scrollRef}
            contentContainerStyle={styles.scroll}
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
            <View style={styles.inner}>
              {/* ================= Header ================= */}
              <Animated.View entering={FadeInDown.duration(400)}>
                <Text style={styles.eyebrow}>Your wishlist</Text>
                <Text style={styles.h1}>Want to Read</Text>
                <Text style={styles.lead}>
                  Books you&apos;re hoping to get. When one arrives, move it to
                  your library.
                </Text>
              </Animated.View>

              {/* ================= Find a book ================= */}
              <View style={[styles.card, { marginTop: 22 }]}>
                <Text style={styles.h2}>Find a book</Text>
                <Text style={styles.muted}>
                  Search by title, author or ISBN. In a bookshop, scan the
                  barcode to see if you already have it.
                </Text>

                <View style={styles.searchBar}>
                  <SearchIcon />
                  <TextInput
                    ref={inputRef}
                    value={query}
                    onChangeText={(v) => {
                      setQuery(v);
                      setSearchError("");
                    }}
                    placeholder="Title, author or ISBN"
                    placeholderTextColor={tc(colors.slate400)}
                    returnKeyType="search"
                    onSubmitEditing={runSearch}
                    autoCorrect={false}
                    style={styles.searchInput}
                    accessibilityLabel="Title, author or ISBN"
                    maxFontSizeMultiplier={1.3}
                  />
                  {!!query && !searching && (
                    <Pressable
                      onPress={clearSearch}
                      hitSlop={10}
                      accessibilityLabel="Clear search"
                    >
                      <Text style={styles.clearX}>×</Text>
                    </Pressable>
                  )}
                </View>
                <View style={styles.searchButtons}>
                  <Pressable
                    onPress={
                      scanning ? () => setScanning(false) : startScanning
                    }
                    style={({ pressed }) => [
                      styles.scanBtn,
                      scanning && styles.scanOn,
                      pressed && { opacity: 0.8 },
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: scanning }}
                    accessibilityLabel={
                      scanning ? "Stop scanning" : "Scan a barcode"
                    }
                  >
                    <BarcodeGlyph
                      color={tc(scanning ? "#fff" : colors.sageDark)}
                    />
                    <Text
                      style={[
                        styles.scanText,
                        scanning && { color: tc("#fff") },
                      ]}
                    >
                      {scanning ? "Stop" : "Scan"}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={runSearch}
                    disabled={searching}
                    style={({ pressed }) => [
                      styles.searchBtn,
                      (pressed || searching) && { opacity: 0.85 },
                    ]}
                    accessibilityRole="button"
                  >
                    {searching && (
                      <ActivityIndicator
                        size="small"
                        color={tc(colors.cream)}
                      />
                    )}
                    <Text style={styles.searchBtnText}>
                      {searching ? "Searching" : "Search"}
                    </Text>
                  </Pressable>
                </View>

                {/* Camera */}
                {scanning && (
                  <Animated.View
                    entering={FadeIn.duration(200)}
                    style={{ marginTop: 14 }}
                  >
                    <BarcodeScanner
                      onScanned={scanned}
                      busy={searching}
                      onTypeInstead={() => setScanning(false)}
                    />
                  </Animated.View>
                )}

                {/* Error */}
                {!!searchError && (
                  <View
                    style={styles.errorRow}
                    accessibilityLiveRegion="polite"
                  >
                    <Text style={styles.errorText}>{searchError}</Text>
                    <View style={styles.inlineActions}>
                      {isbnLookup && (
                        <Pressable
                          onPress={searchTitleInstead}
                          style={({ pressed }) => [
                            styles.pill,
                            pressed && { opacity: 0.75 },
                          ]}
                        >
                          <Text style={styles.pillText}>Search by title</Text>
                        </Pressable>
                      )}
                      {fromScan && (
                        <Pressable
                          onPress={startScanning}
                          style={({ pressed }) => [
                            styles.pill,
                            pressed && { opacity: 0.75 },
                          ]}
                        >
                          <Text style={styles.pillText}>Scan another</Text>
                        </Pressable>
                      )}
                    </View>
                  </View>
                )}

                {/* Single ISBN: do I own this? */}
                {singleResult && (
                  <Verdict
                    result={singleResult}
                    owned={libraryMatch(singleResult)}
                    listed={wishlistMatch(singleResult)}
                    adding={addingKey === resultKey(singleResult)}
                    fromScan={fromScan}
                    onAdd={() => add(singleResult)}
                    onScanAgain={startScanning}
                    onClear={clearSearch}
                  />
                )}

                {/* Title / author results */}
                {!singleResult && results && results.length > 0 && (
                  <View style={{ marginTop: 18 }}>
                    <View style={styles.resultsHead}>
                      <Text style={styles.small}>
                        {results.length}{" "}
                        {results.length === 1 ? "result" : "results"}
                      </Text>
                      <Pressable onPress={clearSearch} hitSlop={8}>
                        <Text
                          style={[
                            styles.small,
                            { textDecorationLine: "underline" },
                          ]}
                        >
                          Clear
                        </Text>
                      </Pressable>
                    </View>
                    {results.map((r, i) => (
                      <ResultRow
                        key={`${resultKey(r)}-${i}`}
                        result={r}
                        owned={libraryMatch(r)}
                        listed={wishlistMatch(r)}
                        adding={addingKey === resultKey(r)}
                        onAdd={() => add(r)}
                        first={i === 0}
                      />
                    ))}
                  </View>
                )}
              </View>

              {/* ================= Share ================= */}
              <View style={{ marginTop: 18 }}>
                <ShareWishlistCard userId={userId} items={items} />
              </View>

              {/* ================= Wishlist ================= */}
              <View style={{ marginTop: 34 }}>
                <View style={styles.listHead}>
                  <View>
                    <Text style={styles.h2Big}>Your wishlist</Text>
                    <Text style={styles.muted}>
                      {items.length} {items.length === 1 ? "book" : "books"}
                    </Text>
                  </View>
                  {items.length > 5 && (
                    <TextInput
                      value={filter}
                      onChangeText={setFilter}
                      placeholder="Filter your wishlist"
                      placeholderTextColor={tc(colors.slate400)}
                      style={[
                        styles.filter,
                        { width: screenWidth >= 600 ? 260 : "100%" },
                      ]}
                      clearButtonMode="while-editing"
                      accessibilityLabel="Filter your wishlist"
                      maxFontSizeMultiplier={1.3}
                    />
                  )}
                </View>

                {!!loadError && (
                  <View
                    style={[
                      styles.errorRow,
                      { marginTop: 0, marginBottom: 16 },
                    ]}
                  >
                    <Text style={styles.errorText}>{loadError}</Text>
                  </View>
                )}

                {loading ? (
                  <View style={styles.grid}>
                    {Array.from({ length: columns * 2 }, (_, i) => (
                      <View key={i} style={{ width: cardWidth }}>
                        <View
                          style={[
                            styles.skel,
                            { aspectRatio: 2 / 3, borderRadius: 10 },
                          ]}
                        />
                        <View
                          style={[
                            styles.skel,
                            {
                              height: 12,
                              width: "80%",
                              borderRadius: 6,
                              marginTop: 10,
                            },
                          ]}
                        />
                      </View>
                    ))}
                  </View>
                ) : items.length === 0 ? (
                  <View style={styles.empty}>
                    <View style={styles.emptyMark}>
                      <Text
                        style={{
                          fontFamily: fonts.serif,
                          fontSize: 24,
                          color: tc(colors.navy),
                        }}
                      >
                        A
                      </Text>
                    </View>
                    <Text style={styles.emptyTitle}>
                      Nothing on your wishlist yet
                    </Text>
                    <Text
                      style={[
                        styles.muted,
                        { textAlign: "center", maxWidth: 300 },
                      ]}
                    >
                      Search above for a book you&apos;d like to read, or scan
                      one in a bookshop.
                    </Text>
                    <Pressable
                      onPress={searchTitleInstead}
                      style={({ pressed }) => [
                        styles.emptyBtn,
                        pressed && { opacity: 0.85 },
                      ]}
                      accessibilityRole="button"
                    >
                      <Text style={styles.emptyBtnText}>Search for a book</Text>
                    </Pressable>
                  </View>
                ) : filteredItems.length === 0 ? (
                  <Text style={styles.muted}>
                    No wishlist books match “{filter.trim()}”.
                  </Text>
                ) : (
                  <View style={styles.grid}>
                    {filteredItems.map((item) => (
                      <WishCard
                        key={item.id}
                        item={item}
                        width={cardWidth}
                        owned={libraryMatch(itemAsKeys(item))}
                        removing={removingId === item.id}
                        onGotIt={() => setMoving(item)}
                        onRemove={() => remove(item)}
                      />
                    ))}
                  </View>
                )}
              </View>
            </View>
          </KeyboardAwareScrollView>
        </View>
      </SafeAreaView>

      <MoveToLibrarySheet
        item={moving}
        onClose={() => setMoving(null)}
        onMoved={moved}
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </View>
  );
}

// ============================================================
// Pieces
// ============================================================

function Verdict({
  result: r,
  owned,
  listed,
  adding,
  fromScan,
  onAdd,
  onScanAgain,
  onClear,
}: {
  result: BookResult;
  owned: ReturnType<typeof matchBook>;
  listed: ReturnType<typeof matchBook>;
  adding: boolean;
  fromScan: boolean;
  onAdd: () => void;
  onScanAgain: () => void;
  onClear: () => void;
}) {
  const v =
    owned === "exact"
      ? {
          tone: "owned",
          title: "You already own this",
          body: "This exact edition is in your library.",
        }
      : owned === "edition"
        ? {
            tone: "owned",
            title: "You own another edition",
            body: "It's in your library with a different ISBN.",
          }
        : listed === "exact"
          ? {
              tone: "listed",
              title: "Already on your wishlist",
              body: "You've been hoping to get this one.",
            }
          : listed === "edition"
            ? {
                tone: "listed",
                title: "Another edition is on your wishlist",
                body: "You wished for a different edition of this book.",
              }
            : {
                tone: "new",
                title: "Not in your library",
                body: "You don't have this book yet.",
              };
  const tone =
    v.tone === "owned"
      ? styles.toneOwned
      : v.tone === "listed"
        ? styles.toneListed
        : styles.toneNew;
  const canAdd = listed !== "exact" && owned !== "exact";

  return (
    <Animated.View
      entering={FadeInDown.duration(260)}
      style={[styles.verdict, tone]}
      accessibilityLiveRegion="polite"
    >
      <View style={{ flexDirection: "row", gap: 14 }}>
        <View style={styles.verdictCover}>
          <BookCover
            sources={r.coverUrl ? [r.coverUrl] : []}
            title={r.title ?? "Untitled"}
            author={r.author}
            compact
          />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={styles.verdictTitle}>{v.title}</Text>
          <Text style={styles.muted}>{v.body}</Text>
          <Text style={styles.verdictBook} numberOfLines={2}>
            {r.title}
          </Text>
          <Text style={styles.small} numberOfLines={1}>
            {[r.author, yearOf(r.publishedDate)].filter(Boolean).join(", ")}
          </Text>
          {!!(r.isbn13 || r.isbn10) && (
            <Text style={[styles.small, { color: tc(colors.slate400) }]}>
              ISBN {r.isbn13 || r.isbn10}
            </Text>
          )}
        </View>
      </View>
      <View style={styles.verdictActions}>
        {canAdd && (
          <Pressable
            onPress={onAdd}
            disabled={adding || !r.title}
            style={({ pressed }) => [
              styles.btnDark,
              (pressed || adding) && { opacity: 0.85 },
            ]}
            accessibilityRole="button"
          >
            {adding && (
              <ActivityIndicator size="small" color={tc(colors.cream)} />
            )}
            <Text style={styles.btnDarkText}>
              {owned === "edition" || listed === "edition"
                ? "Add this edition to wishlist"
                : "Add to wishlist"}
            </Text>
          </Pressable>
        )}
        <View style={{ flexDirection: "row", gap: 8 }}>
          {fromScan && (
            <Pressable
              onPress={onScanAgain}
              style={({ pressed }) => [
                styles.pill,
                { flex: 1, minHeight: 44 },
                pressed && { opacity: 0.75 },
              ]}
            >
              <Text style={styles.pillText}>Scan another</Text>
            </Pressable>
          )}
          <Pressable
            onPress={onClear}
            style={({ pressed }) => [
              styles.ghost,
              { flex: fromScan ? 0 : 1 },
              pressed && { opacity: 0.6 },
            ]}
          >
            <Text style={styles.ghostText}>Clear</Text>
          </Pressable>
        </View>
      </View>
    </Animated.View>
  );
}

function ResultRow({
  result: r,
  owned,
  listed,
  adding,
  onAdd,
  first,
}: {
  result: BookResult;
  owned: ReturnType<typeof matchBook>;
  listed: ReturnType<typeof matchBook>;
  adding: boolean;
  onAdd: () => void;
  first: boolean;
}) {
  const status = owned
    ? { label: "In your library", kind: owned }
    : listed
      ? { label: "On your wishlist", kind: listed }
      : null;
  const canAddEdition = status?.kind === "edition" && listed !== "exact";

  return (
    <View style={[styles.result, !first && styles.resultRule]}>
      <View style={styles.resultCover}>
        <BookCover
          sources={r.coverUrl ? [r.coverUrl] : []}
          title={r.title ?? ""}
          author={null}
          tiny
        />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.resultTitle} numberOfLines={2}>
          {r.title}
        </Text>
        <Text style={styles.small} numberOfLines={1}>
          {[r.author, yearOf(r.publishedDate)].filter(Boolean).join(", ")}
        </Text>
        {!!(r.isbn13 || r.isbn10) && (
          <Text
            style={[styles.small, { color: tc(colors.slate400) }]}
            numberOfLines={1}
          >
            ISBN {r.isbn13 || r.isbn10}
          </Text>
        )}
      </View>
      {status ? (
        <View style={{ alignItems: "flex-end", gap: 4, maxWidth: 120 }}>
          <View
            style={[
              styles.badge,
              owned
                ? { backgroundColor: bg(colors.sageSoft) }
                : { backgroundColor: bg(colors.lilacSoft) },
            ]}
          >
            <Text
              style={[
                styles.badgeText,
                { color: tc(owned ? colors.sageDark : colors.navy) },
              ]}
              numberOfLines={1}
            >
              {status.label}
            </Text>
          </View>
          {status.kind === "edition" && (
            <Text style={styles.tiny}>Different edition</Text>
          )}
          {canAddEdition && (
            <Pressable onPress={onAdd} disabled={adding} hitSlop={8}>
              {adding ? (
                <ActivityIndicator size="small" color={tc(colors.sageDark)} />
              ) : (
                <Text style={styles.linkSmall}>Add this edition</Text>
              )}
            </Pressable>
          )}
        </View>
      ) : (
        <Pressable
          onPress={onAdd}
          disabled={adding || !r.title}
          style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.75 }]}
          accessibilityRole="button"
          accessibilityLabel={`Add ${r.title} to your wishlist`}
        >
          {adding ? (
            <ActivityIndicator size="small" color={tc(colors.sageDark)} />
          ) : (
            <Text style={styles.addBtnText}>+ Add</Text>
          )}
        </Pressable>
      )}
    </View>
  );
}

function WishCard({
  item,
  width,
  owned,
  removing,
  onGotIt,
  onRemove,
}: {
  item: WishlistItem;
  width: number;
  owned: ReturnType<typeof matchBook>;
  removing: boolean;
  onGotIt: () => void;
  onRemove: () => void;
}) {
  return (
    <View style={{ width }}>
      <View style={styles.wishCover}>
        <BookCover
          sources={item.cover_url ? [item.cover_url] : []}
          title={item.title}
          author={item.author}
          compact={width < 140}
        />
      </View>
      <View style={{ flex: 1, marginTop: 10 }}>
        <Text style={styles.wishTitle} numberOfLines={2}>
          {item.title}
        </Text>
        {!!item.author && (
          <Text style={styles.small} numberOfLines={1}>
            {item.author}
          </Text>
        )}
        {owned && (
          <Text style={styles.ownedNote}>
            {owned === "exact"
              ? "You already have this in your library."
              : "You have another edition in your library."}
          </Text>
        )}
      </View>
      <View style={styles.wishActions}>
        <Pressable
          onPress={onGotIt}
          style={({ pressed }) => [styles.gotIt, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel={`I got ${item.title}. Move it to my library`}
        >
          <Text
            style={styles.gotItText}
            numberOfLines={1}
            maxFontSizeMultiplier={1.2}
          >
            I got it
          </Text>
        </Pressable>
        <Pressable
          onPress={onRemove}
          disabled={removing}
          style={({ pressed }) => [
            styles.removeBtn,
            (pressed || removing) && { opacity: 0.6 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`Remove ${item.title} from your wishlist`}
        >
          <Text style={styles.removeText} maxFontSizeMultiplier={1}>
            ×
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function SearchIcon() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
      <Circle
        cx={11}
        cy={11}
        r={7}
        stroke={tc(colors.slate400)}
        strokeWidth={1.8}
      />
      <Path
        d="m20 20-3.5-3.5"
        stroke={tc(colors.slate400)}
        strokeWidth={1.8}
        strokeLinecap="round"
      />
    </Svg>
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
  lead: { marginTop: 8, fontSize: 16, lineHeight: 24, color: colors.slate600 },
  h2: {
    fontFamily: fonts.serif,
    fontSize: 23,
    lineHeight: 30,
    color: colors.navy,
  },
  h2Big: {
    fontFamily: fonts.serif,
    fontSize: 28,
    lineHeight: 36,
    color: colors.navy,
  },
  muted: { marginTop: 4, fontSize: 14, lineHeight: 20, color: colors.slate500 },
  small: { fontSize: 12.5, lineHeight: 18, color: colors.slate500 },
  tiny: { fontSize: 11, color: colors.slate400 },

  card: {
    borderRadius: 24,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
    padding: 18,
  },

  searchBar: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.cream,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    color: colors.navy,
    paddingVertical: 12,
    includeFontPadding: false,
  },
  clearX: { fontSize: 22, lineHeight: 24, color: colors.slate400 },
  searchButtons: { flexDirection: "row", gap: 10, marginTop: 10 },
  scanBtn: {
    minHeight: 48,
    paddingHorizontal: 18,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(122,148,124,0.5)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  scanOn: { backgroundColor: colors.sage, borderColor: colors.sage },
  scanText: { fontSize: 14.5, fontWeight: "600", color: colors.sageDark },
  searchBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.navy,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  searchBtnText: { color: colors.cream, fontSize: 15, fontWeight: "600" },

  errorRow: { marginTop: 14, gap: 10 },
  errorText: { fontSize: 14, lineHeight: 20, color: "#a14e43" },
  inlineActions: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  pill: {
    minHeight: 40,
    paddingHorizontal: 18,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.sage,
    alignItems: "center",
    justifyContent: "center",
  },
  pillText: { fontSize: 14, fontWeight: "600", color: colors.sageDark },

  verdict: {
    marginTop: 18,
    borderRadius: 20,
    borderWidth: 1,
    padding: 14,
    gap: 14,
  },
  toneOwned: {
    backgroundColor: colors.sageSoft,
    borderColor: "rgba(122,148,124,0.3)",
  },
  toneListed: {
    backgroundColor: colors.lilacSoft,
    borderColor: "rgba(154,134,185,0.3)",
  },
  toneNew: { backgroundColor: colors.cream, borderColor: "rgba(15,23,42,0.1)" },
  verdictCover: {
    width: 84,
    aspectRatio: 2 / 3,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
  },
  verdictTitle: {
    fontFamily: fonts.serif,
    fontSize: 20,
    lineHeight: 26,
    color: colors.navy,
  },
  verdictBook: {
    marginTop: 10,
    fontSize: 14.5,
    fontWeight: "600",
    lineHeight: 20,
    color: colors.navy,
  },
  verdictActions: { gap: 8 },
  btnDark: {
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 24,
    backgroundColor: colors.navy,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnDarkText: {
    color: colors.cream,
    fontSize: 14.5,
    fontWeight: "600",
    textAlign: "center",
  },
  ghost: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  ghostText: { fontSize: 14, color: colors.slate500 },

  resultsHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 6,
  },
  result: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
  },
  resultRule: { borderTopWidth: 1, borderTopColor: "rgba(15,23,42,0.06)" },
  resultCover: {
    width: 44,
    aspectRatio: 2 / 3,
    borderRadius: 5,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
  },
  resultTitle: {
    fontFamily: fonts.serif,
    fontSize: 15.5,
    lineHeight: 20,
    color: colors.navy,
  },
  badge: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 11.5, fontWeight: "600" },
  linkSmall: {
    fontSize: 12,
    color: colors.sageDark,
    textDecorationLine: "underline",
  },
  addBtn: {
    minWidth: 70,
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.sage,
    alignItems: "center",
    justifyContent: "center",
  },
  addBtnText: { fontSize: 14, fontWeight: "600", color: colors.sageDark },

  listHead: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 18,
  },
  filter: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: 23,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    fontSize: 15,
    color: colors.navy,
    includeFontPadding: false,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", columnGap: GAP, rowGap: 26 },
  wishCover: {
    width: "100%",
    aspectRatio: 2 / 3,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
  wishTitle: {
    fontFamily: fonts.serif,
    fontSize: 15.5,
    lineHeight: 20,
    color: colors.navy,
  },
  ownedNote: {
    marginTop: 6,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.sageDark,
  },
  wishActions: { flexDirection: "row", gap: 8, marginTop: 10 },
  gotIt: {
    flex: 1,
    minHeight: 40,
    borderRadius: 20,
    backgroundColor: colors.navy,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  gotItText: { color: colors.cream, fontSize: 13.5, fontWeight: "600" },
  removeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.field,
    alignItems: "center",
    justifyContent: "center",
  },
  removeText: { fontSize: 20, lineHeight: 22, color: colors.slate400 },

  empty: {
    alignItems: "center",
    gap: 6,
    borderRadius: 24,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(15,23,42,0.14)",
    backgroundColor: colors.card,
    paddingVertical: 34,
    paddingHorizontal: 20,
  },
  emptyMark: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.lilacSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 8,
  },
  emptyTitle: {
    fontFamily: fonts.serif,
    fontSize: 22,
    lineHeight: 28,
    color: colors.navy,
    textAlign: "center",
  },
  emptyBtn: {
    marginTop: 14,
    minHeight: 46,
    paddingHorizontal: 22,
    borderRadius: 23,
    backgroundColor: colors.sage,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyBtnText: { color: "#fff", fontSize: 14.5, fontWeight: "600" },
  skel: { backgroundColor: "rgba(15,23,42,0.06)" },
}));
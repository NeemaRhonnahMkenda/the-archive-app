// src/app/family.tsx
// Family library: everyone keeps their own shelves; here you see every book the family owns.
// Three tabs:
//   Shelves:  family stats, overlap finder, and the shared shelves (filter, search, invite)
//   Together: Archie's family greeting, who's reading now, cheers, the feed, challenge,
//             book club, read-along nights, this week's titles, badges and the monthly wrap
//   Share:    recommendations, lending, gift ideas from wishlists, taste match
// Phones: one column. Tablets: shelves with a sidebar.
// Opened from a notification (/family?focus=recs etc.), it switches to the right tab and
// scrolls to that section: recommendations, lending, cheers, book club, read-alongs or badges.

import { goToMainPage } from "@/lib/nav";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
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
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import Glow from "@/components/Glow";
import Toast, { type ToastState } from "@/components/book/Toast";
import Avatar from "@/components/family/Avatar";
import BookPeekSheet from "@/components/family/BookPeekSheet";
import FamilyBookCard from "@/components/family/FamilyBookCard";
import InviteCard from "@/components/family/InviteCard";
import MembersCard from "@/components/family/MembersCard";
import ShareTab from "@/components/family/fun/ShareTab";
import ShelvesExtras from "@/components/family/fun/ShelvesExtras";
import TogetherTab from "@/components/family/fun/TogetherTab";
import { FamilyFocusContext, type FocusTarget } from "@/components/family/fun/focus";
import { FamIcon, type FamIconName } from "@/components/family/fun/icons";
import ProfileMenu from "@/components/nav/ProfileMenu";
import { bd, bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  buildMemberMeta,
  createFamily,
  EMAIL_PATTERN,
  FALLBACK_META,
  inviterNameFor,
  loadFamily,
  loadMyWishlistKeys,
  MEMBER_COLORS,
  sendInvite,
  STATUS_FILTERS,
  type FamilyBook,
  type FamilyData,
} from "@/lib/family";
import { requestLoan } from "@/lib/familyFun";
import { onBookChange, onLibraryChange } from "@/lib/library";
import { FOCUS_TAB, isFamilyFocus } from "@/lib/notifications";
import { supabase } from "@/lib/supabase";
import {
  addToWishlist,
  buildIndex,
  matchBook,
  type BookKeys,
} from "@/lib/wishlist";

const SIDE = 16;
const GAP = 14;
const MAX_WIDTH = 1180;
const WIDE = 960; // sidebar from here
const SIDEBAR = 330;

type Tab = "together" | "share" | "shelves";
const TABS: { id: Tab; label: string; icon: FamIconName }[] = [
  { id: "shelves", label: "Shelves", icon: "books" },
  { id: "together", label: "Together", icon: "users" },
  { id: "share", label: "Share", icon: "swap" },
];

const keysOf = (b: FamilyBook): BookKeys => ({
  isbn13: b.isbn_13,
  isbn10: b.isbn_10,
  title: b.title,
  author: b.author,
});

export default function FamilyPage() {
  const { width: screenWidth } = useWindowDimensions();
  const wide = screenWidth >= WIDE;
  const pageWidth = Math.min(screenWidth, MAX_WIDTH) - SIDE * 2;
  const shelfWidth = wide ? pageWidth - SIDEBAR - 28 : pageWidth;
  const columns = shelfWidth >= 760 ? 4 : shelfWidth >= 520 ? 3 : 2;
  const cardWidth = Math.floor((shelfWidth - GAP * (columns - 1)) / columns);

  // Data
  const [userId, setUserId] = useState<string | null>(null);
  const [data, setData] = useState<FamilyData | null>(null);
  const [wishKeys, setWishKeys] = useState<BookKeys[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");

  // Create / invite
  const [familyName, setFamilyName] = useState("");
  const [createError, setCreateError] = useState("");
  const [creating, setCreating] = useState(false);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [sending, setSending] = useState(false);

  // Filters
  const [search, setSearch] = useState("");
  const [ownerFilter, setOwnerFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");

  // Book preview
  const [peek, setPeek] = useState<FamilyBook | null>(null);
  const [adding, setAdding] = useState(false);
  const [borrowing, setBorrowing] = useState(false);

  // Tabs; refreshKey tells the Together and Share tabs to reload on pull-to-refresh
  const [tab, setTab] = useState<Tab>("shelves");
  const [refreshKey, setRefreshKey] = useState(0);

  // Opened from a notification: which section to scroll to once it has loaded
  const params = useLocalSearchParams<{ focus?: string; n?: string }>();
  const [focus, setFocus] = useState<FocusTarget>(null);
  const contentRef = useRef<React.ComponentRef<typeof View>>(null);
  useEffect(() => {
    const f = params.focus;
    if (!isFamilyFocus(f)) return;
    setTab(FOCUS_TAB[f]);
    setFocus({ id: f, nonce: Number(params.n) || Date.now() });
    // Clear it from the address, so coming back later doesn't jump again
    router.setParams({ focus: undefined, n: undefined });
  }, [params.focus, params.n]);
  // If the section isn't there (e.g. no cheers today), stop waiting for it
  useEffect(() => {
    if (!focus) return;
    const t = setTimeout(() => setFocus((f) => (f?.nonce === focus.nonce ? null : f)), 8000);
    return () => clearTimeout(t);
  }, [focus]);
  const focusContext = useMemo(
    () => ({
      target: focus,
      anchor: contentRef,
      scrollTo: (y: number) => scrollRef.current?.scrollTo({ y, animated: true }),
      done: (nonce: number) => setFocus((f) => (f?.nonce === nonce ? null : f)),
    }),
    [focus],
  );

  const [toast, setToast] = useState<ToastState>(null);
  const showToast = useCallback(
    (type: "success" | "error", message: string) =>
      setToast({ type, message, key: Date.now() }),
    [],
  );

  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  const inviteInput = useRef<React.ComponentRef<typeof TextInput>>(null);
  // Where the invite card sits in the scroll view (phones): column + side block + card
  const inviteY = useRef(0);
  const offsets = useRef({ column: 0, side: 0 });

  // ============================================================
  // Load
  // ============================================================

  const load = useCallback(async (uid: string, quiet = false) => {
    if (!quiet) setLoading(true);
    setLoadError("");
    try {
      const [family, wish] = await Promise.all([
        loadFamily(uid),
        loadMyWishlistKeys(uid),
      ]);
      setData(family);
      setWishKeys(wish);
    } catch (e) {
      setLoadError(
        (e as Error).message ||
          "Something went wrong while loading your family.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: s }) => {
      const uid = s.session?.user.id ?? null;
      setUserId(uid);
      if (uid) load(uid);
      else router.replace("/login");
    });
  }, [load]);

  // Your own books changing elsewhere (added, status, cover): refresh quietly
  useEffect(
    () => onLibraryChange(() => userId && load(userId, true)),
    [userId, load],
  );
  useEffect(
    () =>
      onBookChange((patch) =>
        setData((d) =>
          d
            ? {
                ...d,
                books: d.books.map((b) =>
                  b.id === patch.id
                    ? {
                        ...b,
                        ...(patch.status ? { status: patch.status } : {}),
                        ...("custom_cover_path" in patch
                          ? {
                              custom_cover_path:
                                patch.custom_cover_path ?? null,
                            }
                          : {}),
                      }
                    : b,
                ),
              }
            : d,
        ),
      ),
    [],
  );

  function refresh() {
    if (!userId) return;
    setRefreshing(true);
    setRefreshKey((k) => k + 1);
    load(userId, true);
  }

  // ============================================================
  // Derived
  // ============================================================

  const family = data?.family ?? null;
  const members = useMemo(() => data?.members ?? [], [data]);
  const books = useMemo(() => data?.books ?? [], [data]);
  const invites = data?.invites ?? [];

  const meta = useMemo(
    () => buildMemberMeta(members, userId),
    [members, userId],
  );
  const metaFor = useCallback(
    (id: string) => meta[id] ?? FALLBACK_META,
    [meta],
  );
  const memberIds = useMemo(() => members.map((m) => m.user_id), [members]);
  const profileIncomplete =
    !!userId &&
    !!family &&
    !members.find((m) => m.user_id === userId)?.username;

  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    books.forEach((b) => (c[b.user_id] = (c[b.user_id] ?? 0) + 1));
    return c;
  }, [books]);

  // Mark other people's books you already own (✓) or want (♥)
  const myBooks = useMemo(
    () => books.filter((b) => b.user_id === userId),
    [books, userId],
  );
  const myIndex = useMemo(() => buildIndex(myBooks.map(keysOf)), [myBooks]);
  const wishIndex = useMemo(() => buildIndex(wishKeys), [wishKeys]);
  const markFor = useCallback(
    (b: FamilyBook): "own" | "wish" | null => {
      if (b.user_id === userId) return null;
      if (matchBook(myIndex, keysOf(b))) return "own";
      if (matchBook(wishIndex, keysOf(b))) return "wish";
      return null;
    },
    [userId, myIndex, wishIndex],
  );

  const term = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      books.filter(
        (b) =>
          (ownerFilter === "all" || b.user_id === ownerFilter) &&
          (statusFilter === "all" || b.status === statusFilter) &&
          (!term ||
            b.title.toLowerCase().includes(term) ||
            (b.author ?? "").toLowerCase().includes(term)),
      ),
    [books, ownerFilter, statusFilter, term],
  );
  const filtersOn = ownerFilter !== "all" || statusFilter !== "all" || !!term;

  function clearFilters() {
    setSearch("");
    setOwnerFilter("all");
    setStatusFilter("all");
  }

  // ============================================================
  // Actions
  // ============================================================

  async function handleCreate() {
    if (!userId || creating) return;
    const name = familyName.trim();
    if (!name) return setCreateError("Enter a name for your family library.");
    setCreateError("");
    setCreating(true);
    try {
      await createFamily(userId, name);
      setFamilyName("");
      await load(userId, true);
      showToast(
        "success",
        `${name} is ready. Invite someone to start sharing books.`,
      );
    } catch (e) {
      setCreateError((e as Error).message);
    } finally {
      setCreating(false);
    }
  }

  async function handleInvite() {
    if (!family || !userId || sending) return;
    const email = inviteEmail.trim().toLowerCase();
    if (!email)
      return setInviteError("Enter an email address to send an invitation.");
    if (!EMAIL_PATTERN.test(email))
      return setInviteError(
        "That email address doesn't look right. Check it and try again.",
      );
    setInviteError("");
    setSending(true);
    try {
      const { data: s } = await supabase.auth.getSession();
      const user = s.session?.user;
      const result = await sendInvite({
        family,
        email,
        inviterName: inviterNameFor(
          members,
          userId,
          user?.user_metadata,
          user?.email,
        ),
      });
      if (result.ok) {
        setInviteEmail("");
        showToast("success", `Invitation sent to ${email}.`);
      } else if (result.saved) {
        setInviteEmail("");
        showToast("error", result.message);
      } else {
        setInviteError(result.message);
      }
      if (result.ok || (!result.ok && result.saved)) await load(userId, true);
    } finally {
      setSending(false);
    }
  }

  function jumpToInvite() {
    // The invite card lives on the Shelves tab
    if (tab !== "shelves") {
      setTab("shelves");
      setTimeout(jumpToInvite, 350);
      return;
    }
    if (!wide)
      scrollRef.current?.scrollTo({
        y: Math.max(
          offsets.current.column + offsets.current.side + inviteY.current - 20,
          0,
        ),
        animated: true,
      });
    setTimeout(() => inviteInput.current?.focus(), wide ? 0 : 450);
  }

  function openBook(book: FamilyBook) {
    if (book.user_id === userId)
      router.push({ pathname: "/book/[id]", params: { id: book.id } });
    else setPeek(book);
  }

  async function addPeekToWishlist(book: FamilyBook) {
    if (!userId) return;
    setAdding(true);
    try {
      await addToWishlist(userId, {
        title: book.title,
        author: book.author,
        isbn10: book.isbn_10,
        isbn13: book.isbn_13,
        publisher: null,
        publishedDate: null,
        pages: null,
        binding: null,
        coverUrl: book.cover_url,
        openLibraryId: null,
      });
      setWishKeys((k) => [...k, keysOf(book)]);
      setPeek(null);
      showToast("success", `Added “${book.title}” to your wishlist.`);
    } catch (e) {
      showToast("error", (e as Error).message);
    } finally {
      setAdding(false);
    }
  }

  async function borrowPeek(book: FamilyBook) {
    setBorrowing(true);
    try {
      await requestLoan(book.id, null);
      setPeek(null);
      showToast(
        "success",
        `Asked ${metaFor(book.user_id).name.replace(/^@/, "")} to borrow “${book.title}”. You'll see it under Share.`,
      );
    } catch (e) {
      showToast("error", (e as Error).message);
    } finally {
      setBorrowing(false);
    }
  }

  function openMyCopy() {
    if (!peek) return;
    const target = buildIndex([keysOf(peek)]);
    const mine = myBooks.find((b) => matchBook(target, keysOf(b)));
    setPeek(null);
    if (mine) router.push({ pathname: "/book/[id]", params: { id: mine.id } });
  }

  // ============================================================
  // Render pieces
  // ============================================================

  const topBar = (
    <View style={styles.topBar}>
      <Text style={styles.wordmark} maxFontSizeMultiplier={1.2}>
        The Archive
      </Text>
      <ProfileMenu />
    </View>
  );

  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={refresh}
      tintColor={tc(colors.sage)}
      colors={[bg(colors.sage)]}
    />
  );

  // ---------------- Loading ----------------
  if (loading) {
    return (
      <View style={styles.screen}>
        <Glow />
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          {topBar}
          <View
            style={[styles.inner, { paddingTop: 24 }]}
            accessibilityLabel="Loading your family"
            accessibilityState={{ busy: true }}
          >
            <View style={[styles.skel, { width: 120, height: 14 }]} />
            <View
              style={[styles.skel, { width: 240, height: 40, marginTop: 14 }]}
            />
            <View style={[styles.grid, { marginTop: 36 }]}>
              {Array.from({ length: columns * 2 }).map((_, i) => (
                <View
                  key={i}
                  style={[
                    styles.skel,
                    { width: cardWidth, aspectRatio: 2 / 3, borderRadius: 12 },
                  ]}
                />
              ))}
            </View>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  // ---------------- Couldn't load ----------------
  if (loadError || !data) {
    return (
      <View style={styles.screen}>
        <Glow />
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          {topBar}
          <ScrollView
            contentContainerStyle={{ flexGrow: 1 }}
            refreshControl={refreshControl}
          >
            <View style={[styles.inner, { paddingTop: 40 }]}>
              <View style={[styles.card, { alignItems: "center", gap: 12 }]}>
                <Text style={styles.h2}>Your family didn&apos;t load</Text>
                <Text style={[styles.muted, { textAlign: "center" }]}>
                  {loadError || "Check your connection and try again."}
                </Text>
                <Pressable
                  onPress={() => userId && load(userId)}
                  style={styles.btnSage}
                >
                  <Text style={styles.btnSageText}>Try again</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    );
  }

  // ---------------- No family yet ----------------
  if (!family) {
    return (
      <View style={styles.screen}>
        <Glow />
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          {topBar}
          <View style={{ flex: 1 }}>
            <KeyboardAwareScrollView
              bottomOffset={28}
              contentContainerStyle={{ paddingBottom: 60 }}
              keyboardShouldPersistTaps="handled"
              refreshControl={refreshControl}
            >
              <View style={[styles.inner, { maxWidth: 560, paddingTop: 30 }]}>
                <Animated.View
                  entering={FadeInDown.duration(400)}
                  style={{ alignItems: "center" }}
                >
                  <View style={styles.spines} accessible={false}>
                    {MEMBER_COLORS.slice(0, 4).map((c, i) => (
                      <View
                        key={c}
                        style={[
                          styles.spine,
                          {
                            backgroundColor: bg(c),
                            transform: [{ rotate: `${(i - 1.5) * 6}deg` }],
                            marginLeft: i ? -10 : 0,
                          },
                        ]}
                      />
                    ))}
                  </View>
                  <Text
                    style={[styles.h1, { textAlign: "center" }]}
                    maxFontSizeMultiplier={1.3}
                  >
                    Start a family library
                  </Text>
                  <Text style={[styles.lead, { textAlign: "center" }]}>
                    Everyone keeps their own shelves. Together, you can see
                    every book the family owns.
                  </Text>
                </Animated.View>

                <View style={[styles.card, { marginTop: 28 }]}>
                  <Text style={styles.label}>Family name</Text>
                  <TextInput
                    value={familyName}
                    onChangeText={(v) => {
                      setFamilyName(v);
                      setCreateError("");
                    }}
                    maxLength={60}
                    placeholder="The Otieno Family"
                    placeholderTextColor={tc(colors.slate400)}
                    autoCapitalize="words"
                    autoCorrect={false}
                    returnKeyType="done"
                    onSubmitEditing={handleCreate}
                    editable={!creating}
                    style={[
                      styles.input,
                      !!createError && { borderColor: bd("#e8cbc4") },
                    ]}
                    accessibilityLabel="Family name"
                    maxFontSizeMultiplier={1.3}
                  />
                  <Text style={[styles.tiny, { marginTop: 8 }]}>
                    You can invite people once it&apos;s created.
                  </Text>
                  {!!createError && (
                    <Text style={styles.error} accessibilityLiveRegion="polite">
                      {createError}
                    </Text>
                  )}
                  <Pressable
                    onPress={handleCreate}
                    disabled={creating}
                    style={({ pressed }) => [
                      styles.btnNavy,
                      creating && { opacity: 0.6 },
                      pressed && { backgroundColor: bg(colors.sage) },
                    ]}
                    accessibilityRole="button"
                  >
                    {creating && (
                      <ActivityIndicator size="small" color={tc("#fff")} />
                    )}
                    <Text style={styles.btnNavyText}>
                      {creating ? "Creating family…" : "Create family"}
                    </Text>
                  </Pressable>
                </View>

                <Text
                  style={[styles.tiny, { textAlign: "center", marginTop: 18 }]}
                >
                  Been invited? Open the link in your invitation email to join
                  that family.
                </Text>
              </View>
            </KeyboardAwareScrollView>
          </View>
        </SafeAreaView>
        <Toast toast={toast} onClose={() => setToast(null)} />
      </View>
    );
  }

  // ---------------- Family library ----------------

  const header = (
    <Animated.View
      entering={FadeInDown.duration(400)}
      style={[
        styles.header,
        wide && { flexDirection: "row", alignItems: "flex-end" },
      ]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={styles.eyebrow}>Family library</Text>
        <Text style={styles.h1} maxFontSizeMultiplier={1.3}>
          {family.name}
        </Text>
        <Text style={styles.sub}>
          {books.length} {books.length === 1 ? "book" : "books"} across{" "}
          {members.length} {members.length === 1 ? "shelf" : "shelves"}
        </Text>
      </View>
      <View style={[styles.headerSide, wide && { alignItems: "flex-end" }]}>
        <View
          style={{ flexDirection: "row" }}
          accessible
          accessibilityLabel={`Family members: ${members.map((m) => metaFor(m.user_id).name).join(", ")}`}
        >
          {members.slice(0, 6).map((m, i) => {
            const mm = metaFor(m.user_id);
            return (
              <View key={m.user_id} style={{ marginLeft: i ? -10 : 0 }}>
                <Avatar
                  name={mm.name}
                  color={tc(mm.color)}
                  imageUrl={mm.avatarUrl}
                  size="lg"
                  ring
                />
              </View>
            );
          })}
          {members.length > 6 && (
            <View style={[styles.more, { marginLeft: -10 }]}>
              <Text style={styles.moreText}>+{members.length - 6}</Text>
            </View>
          )}
        </View>
        <Pressable
          onPress={jumpToInvite}
          style={({ pressed }) => [
            styles.inviteBtn,
            pressed && { opacity: 0.8 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Invite someone"
        >
          <Text style={styles.inviteBtnText}>+ Invite</Text>
        </Pressable>
      </View>
    </Animated.View>
  );

  const nudge = profileIncomplete && (
    <View style={styles.nudge}>
      <Text style={styles.nudgeText}>
        Add a username and picture to your profile so your family can tell your
        books apart.
      </Text>
    </View>
  );

  const warning = !!data.warning && (
    <View style={styles.warn}>
      <Text style={styles.warnText}>{data.warning}</Text>
    </View>
  );

  const filters = (
    <View style={{ gap: 12 }}>
      {/* Whose books */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8, paddingRight: 8 }}
        accessibilityLabel="Show books from"
      >
        <Chip
          label="Everyone"
          count={books.length}
          active={ownerFilter === "all"}
          onPress={() => setOwnerFilter("all")}
        />
        {members.map((m) => {
          const mm = metaFor(m.user_id);
          return (
            <Chip
              key={m.user_id}
              label={mm.label}
              count={counts[m.user_id] ?? 0}
              active={ownerFilter === m.user_id}
              onPress={() =>
                setOwnerFilter(ownerFilter === m.user_id ? "all" : m.user_id)
              }
              avatar={
                <Avatar
                  name={mm.name}
                  color={tc(mm.color)}
                  imageUrl={mm.avatarUrl}
                  size="sm"
                />
              }
            />
          );
        })}
      </ScrollView>

      {/* Search */}
      <View style={styles.searchBar}>
        <Text style={styles.searchIcon} accessible={false}>
          ⌕
        </Text>
        <TextInput
          value={search}
          onChangeText={setSearch}
          placeholder="Search by title or author"
          placeholderTextColor={tc(colors.slate400)}
          autoCorrect={false}
          returnKeyType="search"
          style={styles.searchInput}
          accessibilityLabel="Search the family library"
          maxFontSizeMultiplier={1.3}
        />
        {!!search && (
          <Pressable
            onPress={() => setSearch("")}
            hitSlop={10}
            accessibilityLabel="Clear search"
          >
            <Text style={styles.clearX}>×</Text>
          </Pressable>
        )}
      </View>

      {/* Status */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6 }}
        accessibilityLabel="Filter by reading status"
      >
        {STATUS_FILTERS.map((o) => {
          const on = statusFilter === o.value;
          return (
            <Pressable
              key={o.value}
              onPress={() => setStatusFilter(o.value)}
              style={[styles.statusChip, on && styles.statusChipOn]}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
            >
              <Text
                style={[
                  styles.statusText,
                  on && { color: tc(colors.navy), fontWeight: "700" },
                ]}
                maxFontSizeMultiplier={1.2}
              >
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={styles.resultRow}>
        <Text style={styles.tiny} accessibilityLiveRegion="polite">
          {filtered.length} {filtered.length === 1 ? "book" : "books"} shown
        </Text>
        {filtersOn && (
          <Pressable onPress={clearFilters} hitSlop={8}>
            <Text style={styles.link}>Clear filters</Text>
          </Pressable>
        )}
      </View>
    </View>
  );

  const shelves = (
    <View>
      <ShelvesExtras
        books={books}
        memberIds={memberIds}
        metaFor={metaFor}
        onOpen={openBook}
        refreshKey={refreshKey}
      />
      <Text
        style={[styles.h2, { marginBottom: 14 }]}
        accessibilityRole="header"
      >
        Shared shelves
      </Text>
      {filters}
      {filtered.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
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
            {books.length === 0 ? "The shelves are empty" : "No books match"}
          </Text>
          <Text style={styles.emptyText}>
            {books.length === 0
              ? "Books anyone in the family adds to their library will show up here."
              : "Change the search, pick another person, or choose a different status."}
          </Text>
          {books.length === 0 ? (
            <Pressable
              onPress={() => goToMainPage("/library")}
              style={styles.btnSage}
            >
              <Text style={styles.btnSageText}>Add a book to your library</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={clearFilters}
              hitSlop={8}
              style={{ marginTop: 6 }}
            >
              <Text style={styles.link}>Clear filters</Text>
            </Pressable>
          )}
        </View>
      ) : (
        <View style={[styles.grid, { marginTop: 16 }]}>
          {filtered.map((book) => (
            <Animated.View key={book.id} entering={FadeIn.duration(220)}>
              <FamilyBookCard
                book={book}
                owner={metaFor(book.user_id)}
                width={cardWidth}
                mark={markFor(book)}
                onPress={openBook}
              />
            </Animated.View>
          ))}
        </View>
      )}
      {filtered.length > 0 && (
        <Text style={[styles.tiny, { marginTop: 18, textAlign: "center" }]}>
          ✓ you have it too · ♥ on your wishlist · Tap someone&apos;s book to
          see more
        </Text>
      )}
    </View>
  );

  const sideCards = (
    <View style={{ gap: 18 }}>
      <MembersCard
        members={members}
        meta={meta}
        founderId={family.created_by}
        counts={counts}
        selected={ownerFilter}
        onSelect={setOwnerFilter}
      />
      <View onLayout={(e) => (inviteY.current = e.nativeEvent.layout.y)}>
        <InviteCard
          ref={inviteInput}
          email={inviteEmail}
          onChangeEmail={(v) => {
            setInviteEmail(v);
            setInviteError("");
          }}
          sending={sending}
          onSend={handleInvite}
          invites={invites}
          error={inviteError}
        />
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        {topBar}
        <View style={{ flex: 1 }}>
          <KeyboardAwareScrollView
            bottomOffset={28}
            ref={scrollRef}
            contentContainerStyle={{ paddingBottom: 80 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshControl={refreshControl}
          >
            <View ref={contentRef} collapsable={false} style={styles.inner}>
              <FamilyFocusContext.Provider value={focusContext}>
              {header}
              {nudge}
              {warning}

              {/* Tabs */}
              <View style={styles.tabs} accessibilityRole="tablist">
                {TABS.map((t) => {
                  const on = tab === t.id;
                  return (
                    <Pressable
                      key={t.id}
                      onPress={() => setTab(t.id)}
                      style={[styles.tab, on && styles.tabOn]}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                    >
                      <FamIcon name={t.icon} size={17} color={on ? colors.goldLight : colors.slate500} strokeWidth={on ? 1.8 : 1.5} />
                      <Text
                        style={[styles.tabText, on && styles.tabTextOn]}
                        maxFontSizeMultiplier={1.2}
                      >
                        {t.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {tab === "together" && userId ? (
                <View style={wide ? { maxWidth: 760, width: "100%", alignSelf: "center" } : undefined}>
                  <TogetherTab
                    family={family}
                    userId={userId}
                    metaFor={metaFor}
                    books={books}
                    showToast={showToast}
                    refreshKey={refreshKey}
                  />
                </View>
              ) : tab === "share" && userId ? (
                <View style={wide ? { maxWidth: 760, width: "100%", alignSelf: "center" } : undefined}>
                  <ShareTab
                    userId={userId}
                    memberIds={memberIds}
                    metaFor={metaFor}
                    books={books}
                    showToast={showToast}
                    refreshKey={refreshKey}
                  />
                </View>
              ) : wide ? (
                <View
                  style={{
                    flexDirection: "row",
                    gap: 28,
                    alignItems: "flex-start",
                    marginTop: 8,
                  }}
                >
                  <View style={{ width: shelfWidth }}>{shelves}</View>
                  <View style={{ width: SIDEBAR }}>{sideCards}</View>
                </View>
              ) : (
                // Phones: the members and invite cards come after the shelves; "+ Invite" scrolls to them
                <View
                  style={{ marginTop: 8, gap: 32 }}
                  onLayout={(e) =>
                    (offsets.current.column = e.nativeEvent.layout.y)
                  }
                >
                  {shelves}
                  <View
                    onLayout={(e) =>
                      (offsets.current.side = e.nativeEvent.layout.y)
                    }
                  >
                    {sideCards}
                  </View>
                </View>
              )}
              </FamilyFocusContext.Provider>
            </View>
          </KeyboardAwareScrollView>
        </View>
      </SafeAreaView>

      <BookPeekSheet
        book={peek}
        owner={peek ? metaFor(peek.user_id) : FALLBACK_META}
        mark={peek ? markFor(peek) : null}
        adding={adding}
        onAddToWishlist={addPeekToWishlist}
        onOpenMine={openMyCopy}
        onClose={() => setPeek(null)}
        onBorrow={borrowPeek}
        borrowing={borrowing}
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </View>
  );
}

// ============================================================
// Small pieces
// ============================================================

function Chip({
  label,
  count,
  active,
  onPress,
  avatar,
}: {
  label: string;
  count: number;
  active: boolean;
  onPress: () => void;
  avatar?: React.ReactNode;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        avatar ? { paddingLeft: 6 } : null,
        active && styles.chipOn,
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${label}, ${count} ${count === 1 ? "book" : "books"}`}
    >
      {avatar}
      <Text
        style={[styles.chipText, active && { color: tc(colors.cream) }]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
      >
        {label}
      </Text>
      <View
        style={[
          styles.chipCount,
          active && { backgroundColor: bg("rgba(255,255,255,0.15)") },
        ]}
      >
        <Text
          style={[styles.chipCountText, active && { color: tc(colors.cream) }]}
          maxFontSizeMultiplier={1.2}
        >
          {count}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  tabs: {
    flexDirection: "row",
    gap: 6,
    marginTop: 18,
    padding: 5,
    borderRadius: 999,
    backgroundColor: "rgba(15,23,42,0.05)",
  },
  tab: {
    flex: 1,
    height: 42,
    borderRadius: 999,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  tabOn: {
    backgroundColor: colors.navy,
    shadowColor: colors.navy,
    shadowOpacity: 0.18,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 3,
  },
  tabText: { fontSize: 14, fontWeight: "600", color: colors.slate600 },
  tabTextOn: { color: colors.cream, fontWeight: "700" },
  screen: { flex: 1, backgroundColor: colors.cream },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  wordmark: { fontFamily: fonts.serif, fontSize: 20, color: colors.navy },
  inner: {
    width: "100%",
    maxWidth: MAX_WIDTH,
    alignSelf: "center",
    paddingHorizontal: SIDE,
  },
  skel: { backgroundColor: "rgba(15,23,42,0.08)", borderRadius: 10 },
  grid: { flexDirection: "row", flexWrap: "wrap", columnGap: GAP, rowGap: 28 },

  eyebrow: { fontSize: 13, fontWeight: "600", color: colors.sage },
  h1: {
    marginTop: 6,
    fontFamily: fonts.serif,
    fontSize: 38,
    lineHeight: 44,
    color: colors.navy,
  },
  sub: { marginTop: 8, fontSize: 15, color: colors.slate500 },
  lead: {
    marginTop: 12,
    fontSize: 16.5,
    lineHeight: 25,
    color: colors.slate600,
  },
  h2: {
    fontFamily: fonts.serif,
    fontSize: 26,
    lineHeight: 32,
    color: colors.navy,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.slate600,
    marginBottom: 8,
  },
  muted: { fontSize: 14, lineHeight: 20, color: colors.slate500 },
  tiny: { fontSize: 12, lineHeight: 17, color: colors.slate400 },
  link: {
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.sageDark,
    textDecorationLine: "underline",
  },
  error: { marginTop: 10, fontSize: 13.5, lineHeight: 19, color: "#a14e43" },
  card: {
    borderRadius: 26,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
    padding: 20,
  },
  input: {
    minHeight: 50,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.cream,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.navy,
    includeFontPadding: false,
  },

  header: {
    paddingTop: 8,
    paddingBottom: 22,
    marginBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(15,23,42,0.08)",
    gap: 16,
  },
  headerSide: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  more: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.lilacSoft,
    borderWidth: 2,
    borderColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
  },
  moreText: { fontSize: 13, fontWeight: "700", color: "#6c5c85" },
  inviteBtn: {
    minHeight: 42,
    paddingHorizontal: 18,
    borderRadius: 21,
    backgroundColor: colors.navy,
    justifyContent: "center",
  },
  inviteBtnText: { color: colors.cream, fontSize: 14, fontWeight: "700" },

  nudge: {
    marginBottom: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(197,162,74,0.25)",
    backgroundColor: "#faf3e2",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  nudgeText: { fontSize: 13.5, lineHeight: 19, color: "#7a5d1c" },
  warn: {
    marginBottom: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#e8cbc4",
    backgroundColor: "#f8e9e5",
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  warnText: { fontSize: 13.5, lineHeight: 19, color: "#a14e43" },

  chip: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingLeft: 14,
    paddingRight: 8,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.field,
    maxWidth: 220,
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { flexShrink: 1, fontSize: 14, color: colors.slate600 },
  chipCount: {
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
  },
  chipCountText: { fontSize: 12, color: colors.slate500 },

  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.field,
  },
  searchIcon: { fontSize: 18, color: colors.slate400 },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    color: colors.navy,
    paddingVertical: 10,
    includeFontPadding: false,
  },
  clearX: { fontSize: 22, lineHeight: 24, color: colors.slate400 },
  statusChip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    justifyContent: "center",
    backgroundColor: "rgba(15,23,42,0.05)",
  },
  statusChipOn: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
  },
  statusText: { fontSize: 13, color: colors.slate500 },
  resultRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    minHeight: 22,
  },

  empty: {
    marginTop: 18,
    borderRadius: 26,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(15,23,42,0.14)",
    backgroundColor: colors.card,
    padding: 28,
    alignItems: "center",
    gap: 8,
  },
  emptyIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "rgba(216,208,227,0.45)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  emptyTitle: {
    fontFamily: fonts.serif,
    fontSize: 22,
    color: colors.navy,
    textAlign: "center",
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.slate500,
    textAlign: "center",
    maxWidth: 340,
  },

  spines: { flexDirection: "row", marginBottom: 26 },
  spine: {
    width: 46,
    height: 64,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.cream,
  },

  btnSage: {
    marginTop: 8,
    minHeight: 48,
    paddingHorizontal: 22,
    borderRadius: 24,
    backgroundColor: colors.sage,
    alignItems: "center",
    justifyContent: "center",
  },
  btnSageText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  btnNavy: {
    marginTop: 18,
    minHeight: 52,
    borderRadius: 26,
    backgroundColor: colors.navy,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  btnNavyText: { color: colors.cream, fontSize: 15.5, fontWeight: "700" },
}));
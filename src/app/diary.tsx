// src/app/diary.tsx
// Reading diary: your streak, today's goal, the last 12 weeks, and every session and
// journal day, newest first. Mirrors the website's diary page.
// Phones: one column with a sticky "Log reading" button. Tablets: activity beside stats.

import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";

import Glow from "@/components/Glow";
import Toast, { type ToastState } from "@/components/book/Toast";
import GoalPicker from "@/components/diary/GoalPicker";
import JournalDayCard from "@/components/diary/JournalDayCard";
import LogSessionSheet, {
  type BookStatusChange,
} from "@/components/diary/LogSessionSheet";
import ReadingHeatmap from "@/components/diary/ReadingHeatmap";
import SessionCard from "@/components/diary/SessionCard";
import StatTiles from "@/components/diary/StatTiles";
import StreakCelebration from "@/components/diary/StreakCelebration";
import StreakFlame from "@/components/diary/StreakFlame";
import StreakHero from "@/components/diary/StreakHero";
import ProfileMenu from "@/components/nav/ProfileMenu";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  ACTIVITY_WINDOW_DAYS,
  addDays,
  buildActivity,
  dayHeading,
  deleteSession,
  fetchBookOptions,
  fetchJournalDays,
  fetchOldestActivityDate,
  fetchReadingStats,
  fetchSessionsInRange,
  formatMinutes,
  localDateString,
  todayMinutes,
  type BookOption,
  type JournalDay,
  type ReadingSession,
  type ReadingStats,
  type SessionDraft,
} from "@/lib/diary";
import {
  emitBookChange,
  onBookChange,
  onLibraryChange,
  type BookPatch,
} from "@/lib/library";
import { supabase } from "@/lib/supabase";

const SIDE = 16;
const MAX_WIDTH = 1100;
const WIDE = 900; // side-by-side layout from here
const MAX_EMPTY_WINDOWS = 24; // "Show older" skips up to two years of empty months

export default function DiaryPage() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = width >= WIDE;
  const { log } = useLocalSearchParams<{ log?: string }>();

  const [today, setToday] = useState(localDateString());
  const [userId, setUserId] = useState<string | null>(null);
  const [stats, setStats] = useState<ReadingStats | null>(null);
  const [books, setBooks] = useState<BookOption[]>([]);
  const [sessions, setSessions] = useState<ReadingSession[]>([]);
  const [journalDays, setJournalDays] = useState<JournalDay[]>([]);
  const [rangeFrom, setRangeFrom] = useState(
    addDays(today, -(ACTIVITY_WINDOW_DAYS - 1)),
  );
  const [oldest, setOldest] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [loadError, setLoadError] = useState("");

  // Sheets
  const [logOpen, setLogOpen] = useState(false);
  const [editing, setEditing] = useState<ReadingSession | null>(null);
  const [draft, setDraft] = useState<SessionDraft | null>(null);
  const [logBookId, setLogBookId] = useState<string | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [celebrate, setCelebrate] = useState<{
    streak: number;
    goalMet: boolean;
  } | null>(null);
  const [toast, setToast] = useState<ToastState>(null);
  const handledLogParam = useRef<string | null>(null);

  const showToast = (type: "success" | "error", message: string) =>
    setToast({ type, message, key: Date.now() });

  // ============================================================
  // Load
  // ============================================================

  const load = useCallback(async (uid: string, quiet = false) => {
    if (!quiet) setLoading(true);
    setLoadError("");
    const now = localDateString();
    const from = addDays(now, -(ACTIVITY_WINDOW_DAYS - 1));
    setToday(now);
    try {
      const [s, b, sess, jd, old] = await Promise.all([
        fetchReadingStats(now),
        fetchBookOptions(uid),
        fetchSessionsInRange(uid, from, now),
        fetchJournalDays(from, now),
        fetchOldestActivityDate(uid),
      ]);
      setStats(s);
      setBooks(b);
      setSessions(sess);
      setJournalDays(jd);
      setOldest(old);
      setRangeFrom(from);
    } catch (e) {
      setLoadError((e as Error).message || "Your diary couldn't load.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const uid = data.session?.user.id ?? null;
      setUserId(uid);
      if (uid) load(uid);
      else router.replace("/login");
    });
  }, [load]);

  // Stay in step with the rest of the app
  useEffect(
    () =>
      onLibraryChange(
        () =>
          userId &&
          fetchBookOptions(userId)
            .then(setBooks)
            .catch(() => {}),
      ),
    [userId],
  );
  useEffect(
    () =>
      onBookChange((patch: BookPatch) => {
        if (patch.status)
          setBooks((list) =>
            list.map((b) =>
              b.id === patch.id ? { ...b, status: patch.status! } : b,
            ),
          );
      }),
    [],
  );

  const refreshStats = useCallback(async () => {
    const fresh = await fetchReadingStats(localDateString());
    setStats(fresh);
    return fresh;
  }, []);

  function refresh() {
    if (!userId) return;
    setRefreshing(true);
    load(userId, true);
  }

  // ============================================================
  // Opening the log sheet
  // ============================================================

  // Book to preselect: the one you're reading most recently, else the first in the picker
  const defaultBookId = useMemo(() => {
    const recent = sessions.find((s) =>
      books.some((b) => b.id === s.book_id && b.status === "reading"),
    );
    return (
      recent?.book_id ?? books.find((b) => b.status === "reading")?.id ?? null
    );
  }, [sessions, books]);

  const openLog = useCallback(
    (bookId?: string | null) => {
      setEditing(null);
      setDraft(null);
      setLogBookId(bookId ?? defaultBookId);
      setLogOpen(true);
    },
    [defaultBookId],
  );

  function openEdit(session: ReadingSession) {
    setDraft(null);
    setEditing(session);
    setLogOpen(true);
  }

  function openFromJournal(day: JournalDay) {
    setEditing(null);
    setDraft({
      book_id: day.book_id,
      session_date: day.activity_date,
      start_chapter: day.first_chapter,
      start_page: day.start_page,
      end_chapter: day.last_chapter,
      end_page: day.end_page,
    });
    setLogOpen(true);
  }

  // ?log=<bookId> (e.g. from a book page): open the sheet for that book once it's loaded
  useEffect(() => {
    if (!log || loading || handledLogParam.current === log) return;
    handledLogParam.current = log;
    openLog(books.some((b) => b.id === log) ? log : null);
    router.setParams({ log: undefined });
  }, [log, loading, books, openLog]);

  // ============================================================
  // Save / delete
  // ============================================================

  async function handleSaved(
    saved: ReadingSession,
    bookChange: BookStatusChange | null,
  ) {
    const wasEdit = !!editing;
    const firstToday =
      !wasEdit && saved.session_date === today && !stats?.read_today;
    setLogOpen(false);

    // Show it straight away: replace or add, and drop that day's journal card for the book
    setSessions((list) => {
      const others = list.filter((s) => s.id !== saved.id);
      return saved.session_date >= rangeFrom ? [saved, ...others] : others;
    });
    setJournalDays((list) =>
      list.filter(
        (d) =>
          !(
            d.book_id === saved.book_id &&
            d.activity_date === saved.session_date
          ),
      ),
    );

    if (bookChange) {
      setBooks((list) =>
        list.map((b) =>
          b.id === bookChange.id ? { ...b, status: bookChange.status } : b,
        ),
      );
      emitBookChange({
        id: bookChange.id,
        status: bookChange.status as BookPatch["status"],
      });
    }
    if (!oldest || saved.session_date < oldest) setOldest(saved.session_date);

    const goalBefore = stats
      ? todayMinutes(stats) >= stats.goal_minutes
      : false;
    let fresh: ReadingStats | null = null;
    try {
      fresh = await refreshStats();
    } catch {
      /* the session is saved; stats catch up on the next refresh */
    }
    const goalNow = fresh ? todayMinutes(fresh) >= fresh.goal_minutes : false;

    if (firstToday && fresh?.read_today) {
      setCelebrate({ streak: fresh.current_streak, goalMet: goalNow });
      if (bookChange?.status === "finished")
        showToast("success", "Finished. It's on your Finished shelf now.");
      return;
    }
    if (bookChange?.status === "finished")
      showToast("success", "Finished. It's on your Finished shelf now.");
    else if (!wasEdit && !goalBefore && goalNow)
      showToast("success", "You've met today's reading goal.");
    else
      showToast(
        "success",
        wasEdit
          ? "Session updated."
          : `Logged ${formatMinutes(saved.minutes_read)}.`,
      );
  }

  async function handleDelete(id: string) {
    if (!userId) return;
    const before = sessions;
    setSessions((list) => list.filter((s) => s.id !== id)); // optimistic
    try {
      await deleteSession(userId, id);
      showToast("success", "Session deleted.");
      refreshStats().catch(() => {});
    } catch (e) {
      setSessions(before);
      showToast(
        "error",
        (e as Error).message || "That session couldn't be deleted.",
      );
    }
  }

  // ============================================================
  // Older entries
  // ============================================================

  const hasOlder = !!oldest && oldest < rangeFrom;

  async function showOlder() {
    if (!userId || loadingOlder || !hasOlder) return;
    setLoadingOlder(true);
    try {
      let to = addDays(rangeFrom, -1);
      for (let i = 0; i < MAX_EMPTY_WINDOWS; i++) {
        const from = addDays(to, -(ACTIVITY_WINDOW_DAYS - 1));
        const [sess, jd] = await Promise.all([
          fetchSessionsInRange(userId, from, to),
          fetchJournalDays(from, to),
        ]);
        setRangeFrom(from);
        if (sess.length || jd.length) {
          setSessions((list) => [
            ...list,
            ...sess.filter((s) => !list.some((x) => x.id === s.id)),
          ]);
          setJournalDays((list) => [...list, ...jd]);
          break;
        }
        if (!oldest || from <= oldest) break;
        to = addDays(from, -1);
      }
    } catch (e) {
      showToast(
        "error",
        (e as Error).message || "Older entries couldn't load.",
      );
    } finally {
      setLoadingOlder(false);
    }
  }

  // ============================================================
  // Render
  // ============================================================

  const groups = useMemo(
    () => buildActivity(sessions, journalDays),
    [sessions, journalDays],
  );
  const hasAnyActivity =
    !!stats && (stats.totals.sessions > 0 || stats.totals.notes > 0);
  const showStickyLog = !wide && !!stats && !loadError;

  const header = (
    <Animated.View entering={FadeInDown.duration(400)}>
      <Text style={styles.eyebrow}>Your diary</Text>
      <Text style={styles.h1} maxFontSizeMultiplier={1.3}>
        Reading Diary
      </Text>
      <Text style={styles.lead}>
        Log what you read each day. Every session and journal note keeps your
        streak alive.
      </Text>
    </Animated.View>
  );

  const sideColumn = stats && (
    <View style={{ gap: 16 }}>
      <StatTiles stats={stats} />
      <ReadingHeatmap days={stats.days} today={stats.today} />
    </View>
  );

  const activity = (
    <View style={{ gap: 14 }}>
      <View style={styles.activityHead}>
        <Text style={styles.h2}>Your sessions</Text>
        {!wide && (
          <Pressable onPress={() => openLog()} hitSlop={8}>
            <Text style={styles.link}>+ Log reading</Text>
          </Pressable>
        )}
      </View>

      {groups.length === 0 && !hasAnyActivity && (
        <View style={styles.empty}>
          <StreakFlame lit={false} size={56} />
          <Text style={styles.emptyTitle}>Your diary is empty</Text>
          <Text style={styles.emptyText}>
            Log your first reading session, or write a note in a book&apos;s
            journal, to start a streak.
          </Text>
          <Pressable
            onPress={() => openLog()}
            style={({ pressed }) => [
              styles.btnSage,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={styles.btnSageText}>Log your first session</Text>
          </Pressable>
        </View>
      )}
      {groups.length === 0 && hasAnyActivity && (
        <Text style={styles.muted}>
          Nothing logged in the last {ACTIVITY_WINDOW_DAYS} days.
        </Text>
      )}

      {groups.map((group) => (
        <View key={group.date} style={{ gap: 10 }}>
          <View style={styles.dayHead}>
            <Text style={styles.dayTitle}>{dayHeading(group.date, today)}</Text>
            {group.minutes > 0 && (
              <Text style={styles.dayMinutes}>
                {formatMinutes(group.minutes)}
              </Text>
            )}
          </View>
          {group.items.map((item) =>
            item.kind === "session" ? (
              <Animated.View key={item.key} entering={FadeIn.duration(250)}>
                <SessionCard
                  session={item.session}
                  onEdit={openEdit}
                  onDelete={handleDelete}
                />
              </Animated.View>
            ) : (
              <Animated.View key={item.key} entering={FadeIn.duration(250)}>
                <JournalDayCard day={item.day} onAddTime={openFromJournal} />
              </Animated.View>
            ),
          )}
        </View>
      ))}

      {hasOlder && (
        <Pressable
          onPress={showOlder}
          disabled={loadingOlder}
          style={({ pressed }) => [
            styles.btnOutline,
            pressed && { opacity: 0.7 },
          ]}
        >
          {loadingOlder && (
            <ActivityIndicator size="small" color={tc(colors.sage)} />
          )}
          <Text style={styles.btnOutlineText}>
            {loadingOlder ? "Loading…" : "Show older entries"}
          </Text>
        </Pressable>
      )}
    </View>
  );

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

        <ScrollView
          contentContainerStyle={{
            paddingBottom: showStickyLog
              ? 110 + insets.bottom
              : 60 + insets.bottom,
          }}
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
            {header}

            {loading ? (
              <View style={styles.center}>
                <ActivityIndicator color={tc(colors.sage)} />
                <Text style={styles.muted}>Opening your diary…</Text>
              </View>
            ) : loadError || !stats ? (
              <View
                style={[
                  styles.card,
                  { marginTop: 22, alignItems: "center", gap: 12 },
                ]}
              >
                <Text style={styles.h2}>Your diary didn&apos;t load</Text>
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
            ) : (
              <View style={{ marginTop: 22, gap: 20 }}>
                <StreakHero
                  stats={stats}
                  onLog={() => openLog()}
                  onChangeGoal={() => setGoalOpen(true)}
                />
                {wide ? (
                  <View
                    style={{
                      flexDirection: "row",
                      gap: 20,
                      alignItems: "flex-start",
                    }}
                  >
                    <View style={{ flex: 1, minWidth: 0 }}>{activity}</View>
                    <View style={{ width: 380 }}>{sideColumn}</View>
                  </View>
                ) : (
                  <>
                    {sideColumn}
                    {activity}
                  </>
                )}
              </View>
            )}
          </View>
        </ScrollView>

        {/* Sticky log button on phones */}
        {showStickyLog && (
          <View
            pointerEvents="box-none"
            style={[
              styles.sticky,
              { paddingBottom: Math.max(insets.bottom, 12) },
            ]}
          >
            <Pressable
              onPress={() => openLog()}
              style={({ pressed }) => [
                styles.stickyBtn,
                pressed && { opacity: 0.9 },
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.stickyText} maxFontSizeMultiplier={1.2}>
                ✎ Log reading
              </Text>
            </Pressable>
          </View>
        )}
      </SafeAreaView>

      {userId && (
        <LogSessionSheet
          open={logOpen}
          onClose={() => setLogOpen(false)}
          userId={userId}
          books={books}
          today={today}
          initial={editing}
          draft={draft}
          defaultBookId={logBookId}
          onSaved={handleSaved}
        />
      )}
      {userId && stats && (
        <GoalPicker
          open={goalOpen}
          onClose={() => setGoalOpen(false)}
          userId={userId}
          current={stats.goal_minutes}
          onSaved={(m) => {
            setGoalOpen(false);
            setStats((s) => (s ? { ...s, goal_minutes: m } : s));
            showToast("success", `Daily goal set to ${formatMinutes(m)}.`);
          }}
        />
      )}
      {stats && (
        <StreakCelebration
          open={!!celebrate}
          streak={celebrate?.streak ?? 0}
          goalMet={!!celebrate?.goalMet}
          days={stats.days}
          today={stats.today}
          onClose={() => setCelebrate(null)}
        />
      )}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </View>
  );
}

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
  inner: {
    width: "100%",
    maxWidth: MAX_WIDTH,
    alignSelf: "center",
    paddingHorizontal: SIDE,
  },
  center: { paddingVertical: 60, alignItems: "center", gap: 10 },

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
    fontSize: 24,
    lineHeight: 30,
    color: colors.navy,
  },
  muted: { fontSize: 14, lineHeight: 20, color: colors.slate500 },
  link: { fontSize: 14, fontWeight: "600", color: colors.sageDark },
  card: {
    borderRadius: 24,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
    padding: 20,
  },

  activityHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  dayHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 4,
    marginTop: 6,
  },
  dayTitle: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 1.6,
    textTransform: "uppercase",
    color: colors.slate500,
    flexShrink: 1,
  },
  dayMinutes: { fontSize: 12.5, color: colors.slate400 },

  empty: {
    borderRadius: 24,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(15,23,42,0.15)",
    backgroundColor: colors.card,
    padding: 28,
    alignItems: "center",
    gap: 10,
  },
  emptyTitle: {
    fontFamily: fonts.serif,
    fontSize: 22,
    color: colors.navy,
    marginTop: 6,
  },
  emptyText: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.slate500,
    textAlign: "center",
    maxWidth: 340,
  },

  btnSage: {
    marginTop: 6,
    minHeight: 48,
    paddingHorizontal: 22,
    borderRadius: 24,
    backgroundColor: colors.sage,
    alignItems: "center",
    justifyContent: "center",
  },
  btnSageText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  btnOutline: {
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.field,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 6,
  },
  btnOutlineText: { fontSize: 14.5, fontWeight: "600", color: colors.navy },

  sticky: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: "rgba(253,250,243,0.96)",
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.06)",
  },
  stickyBtn: {
    minHeight: 54,
    borderRadius: 27,
    backgroundColor: colors.sage,
    alignItems: "center",
    justifyContent: "center",
  },
  stickyText: { color: "#fff", fontSize: 16, fontWeight: "700" },
}));
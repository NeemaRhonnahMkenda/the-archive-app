// src/components/library/PickNextSheet.tsx
// "What should I read next?": covers from your Want to read shelf shuffle past
// like a slot machine and land on one, filtered by mood, length and format.

import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
    ActivityIndicator,
    Platform,
    Pressable,
    ScrollView,
    Text,
    View,
} from "react-native";
import Animated, {
    FadeIn,
    ZoomIn,
    useAnimatedStyle,
    useSharedValue,
    withSequence,
    withSpring,
    withTiming,
} from "react-native-reanimated";

import Archie from "@/components/archie/Archie";
import Sheet from "@/components/book/Sheet";
import BookCover from "@/components/library/BookCover";
import { colors, fonts, themedStyles } from "@/constants/archive";
import { formatMeta } from "@/lib/bookFormat";
import { showAlert } from "@/lib/dialog";
import {
    FORMAT_FILTERS,
    LENGTHS,
    filterPicks,
    pickOne,
    startReading,
    waitingLabel,
    type PickFilters,
    type ShelfPick,
} from "@/lib/discover";
import { coverSources } from "@/lib/library";
import { MOODS, moodMeta } from "@/lib/moods";

const SPIN_STEPS = 16;

function Chip({
  label,
  active,
  muted,
  onPress,
}: {
  label: string;
  active: boolean;
  muted?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.chip,
        active && styles.chipOn,
        muted && !active && { opacity: 0.45 },
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, active && styles.chipTextOn]}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function PickNextSheet({
  open,
  onClose,
  books,
  userId,
}: {
  open: boolean;
  onClose: () => void;
  books: ShelfPick[];
  userId: string | null;
}) {
  const [filters, setFilters] = useState<PickFilters>({
    mood: null,
    length: "any",
    format: "any",
  });
  const [shown, setShown] = useState<ShelfPick | null>(null); // the cover on the stage
  const [picked, setPicked] = useState<ShelfPick | null>(null); // where it landed
  const [spinning, setSpinning] = useState(false);
  const [starting, setStarting] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const matches = useMemo(() => filterPicks(books, filters), [books, filters]);
  const moodsOnShelf = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const b of books) for (const m of b.moods) counts[m] = (counts[m] ?? 0) + 1;
    return counts;
  }, [books]);

  // Flip effect each time the cover changes
  const flip = useSharedValue(1);
  const flipStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: flip.value }],
  }));

  // Reset when the sheet opens or the filters change
  useEffect(() => {
    if (!open) return;
    setPicked(null);
    setShown(null);
  }, [open, filters]);

  // Stop spinning if the sheet closes mid-spin
  useEffect(() => {
    if (!open && timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
      setSpinning(false);
    }
  }, [open]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function spin() {
    if (spinning || !matches.length) return;
    const winner = pickOne(matches, picked?.id);
    if (!winner) return;
    setPicked(null);
    setSpinning(true);

    // Covers shown on the way: random others, then the winner
    const pool = matches.length > 1 ? matches.filter((b) => b.id !== winner.id) : matches;
    let step = 0;
    const tick = () => {
      step += 1;
      const last = step >= SPIN_STEPS || matches.length === 1;
      const book = last ? winner : pool[Math.floor(Math.random() * pool.length)];
      flip.value = withSequence(
        withTiming(0.2, { duration: 45 }),
        withTiming(1, { duration: 70 }),
      );
      setShown(book);
      if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
      if (last) {
        timer.current = null;
        flip.value = withSequence(
          withTiming(0.2, { duration: 60 }),
          withSpring(1, { damping: 6, stiffness: 180 }),
        );
        setSpinning(false);
        setPicked(winner);
        if (Platform.OS !== "web")
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
            () => {},
          );
        return;
      }
      // Slows down like a wheel: 60 ms, then longer gaps towards the end
      timer.current = setTimeout(tick, 60 + Math.pow(step / SPIN_STEPS, 2.4) * 320);
    };
    tick();
  }

  async function start() {
    if (!picked || !userId || starting) return;
    setStarting(true);
    try {
      await startReading(picked.id, userId);
      const id = picked.id;
      onClose();
      router.push({ pathname: "/book/[id]", params: { id } });
    } catch (err) {
      showAlert("Couldn't start it", (err as Error).message);
    } finally {
      setStarting(false);
    }
  }

  function openBook() {
    if (!picked) return;
    const id = picked.id;
    onClose();
    router.push({ pathname: "/book/[id]", params: { id } });
  }

  const reasons = picked
    ? [
        waitingLabel(picked.created_at),
        picked.pages ? `${picked.pages.toLocaleString()} pages` : null,
        formatMeta(picked.format)?.short ?? null,
        ...picked.moods.slice(0, 2).map((m) => {
          const meta = moodMeta(m);
          return meta ? `${meta.emoji} ${meta.label}` : null;
        }),
      ].filter((r): r is string => !!r)
    : [];

  const set = (patch: Partial<PickFilters>) =>
    setFilters((f) => ({ ...f, ...patch }));

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="What should I read next?"
      subtitle="Archie picks from your Want to read shelf. Set the mood, then spin."
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 4 }}
      >
        {/* Filters */}
        <Text style={styles.label}>Mood</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          <Chip
            label="Any mood"
            active={!filters.mood}
            onPress={() => set({ mood: null })}
          />
          {MOODS.map((m) => (
            <Chip
              key={m.value}
              label={`${m.emoji} ${m.label}`}
              active={filters.mood === m.value}
              muted={!moodsOnShelf[m.value]}
              onPress={() =>
                set({ mood: filters.mood === m.value ? null : m.value })
              }
            />
          ))}
        </ScrollView>

        <Text style={styles.label}>Length</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {LENGTHS.map((l) => (
            <Chip
              key={l.value}
              label={l.hint ? `${l.label} · ${l.hint.toLowerCase()}` : l.label}
              active={filters.length === l.value}
              onPress={() => set({ length: l.value })}
            />
          ))}
        </ScrollView>

        <Text style={styles.label}>Format</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {FORMAT_FILTERS.map((f) => (
            <Chip
              key={f.value}
              label={f.label}
              active={filters.format === f.value}
              onPress={() => set({ format: f.value })}
            />
          ))}
        </ScrollView>

        {/* Stage */}
        <View style={styles.stage}>
          {!books.length ? (
            <View style={styles.emptyStage}>
              <Archie mood="sleepy" size={72} />
              <Text style={styles.emptyTitle}>Your Want to read shelf is empty</Text>
              <Text style={styles.emptyText}>
                Add books you&apos;d like to read and I&apos;ll pick one for you.
              </Text>
            </View>
          ) : !matches.length ? (
            <View style={styles.emptyStage}>
              <Archie mood="worried" size={72} />
              <Text style={styles.emptyTitle}>Nothing matches</Text>
              <Text style={styles.emptyText}>
                {filters.mood && !moodsOnShelf[filters.mood]
                  ? "No books have that mood yet. Tag moods on a book's page."
                  : "Try fewer filters."}
              </Text>
              <Pressable
                onPress={() => setFilters({ mood: null, length: "any", format: "any" })}
                style={styles.linkBtn}
              >
                <Text style={styles.linkText}>Clear filters</Text>
              </Pressable>
            </View>
          ) : !shown ? (
            <View style={styles.emptyStage}>
              <Archie mood="happy" size={72} />
              <Text style={styles.emptyTitle}>
                {matches.length === 1
                  ? "1 book to choose from"
                  : `${matches.length.toLocaleString()} books to choose from`}
              </Text>
              <Text style={styles.emptyText}>
                Books that have waited longer get a slightly better chance.
              </Text>
            </View>
          ) : (
            <View style={styles.result}>
              <Animated.View style={[styles.coverWrap, flipStyle]}>
                <View style={styles.cover}>
                  <BookCover
                    sources={coverSources(shown)}
                    title={shown.title}
                    author={shown.author}
                    compact
                  />
                </View>
              </Animated.View>
              {picked ? (
                <Animated.View entering={FadeIn.duration(250)} style={styles.resultText}>
                  <View style={styles.landedRow}>
                    <Archie mood="celebrate" size={40} still />
                    <Text style={styles.landed}>Archie picked…</Text>
                  </View>
                  <Text style={styles.pickTitle} numberOfLines={3}>
                    {picked.title}
                  </Text>
                  {!!picked.author && (
                    <Text style={styles.pickAuthor} numberOfLines={1}>
                      {picked.author}
                    </Text>
                  )}
                  <View style={styles.reasons}>
                    {reasons.map((r) => (
                      <Animated.View
                        key={r}
                        entering={ZoomIn.duration(220)}
                        style={styles.reason}
                      >
                        <Text style={styles.reasonText}>{r}</Text>
                      </Animated.View>
                    ))}
                  </View>
                </Animated.View>
              ) : (
                <View style={styles.resultText}>
                  <Text style={styles.landed}>Shuffling…</Text>
                  <Text style={[styles.pickTitle, { opacity: 0.5 }]} numberOfLines={2}>
                    {shown.title}
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Actions */}
        {matches.length > 0 && (
          <View style={styles.actions}>
            {picked ? (
              <>
                <Pressable
                  onPress={start}
                  disabled={starting}
                  style={({ pressed }) => [
                    styles.btn,
                    styles.btnSage,
                    pressed && { opacity: 0.85 },
                  ]}
                  accessibilityRole="button"
                >
                  {starting ? (
                    <ActivityIndicator color="#fff" size="small" />
                  ) : (
                    <Text style={styles.btnSageText}>Start reading</Text>
                  )}
                </Pressable>
                <View style={styles.actionRow}>
                  <Pressable
                    onPress={spin}
                    style={({ pressed }) => [
                      styles.btn,
                      styles.btnOutline,
                      { flex: 1 },
                      pressed && { opacity: 0.8 },
                    ]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.btnOutlineText}>↻ Spin again</Text>
                  </Pressable>
                  <Pressable
                    onPress={openBook}
                    style={({ pressed }) => [
                      styles.btn,
                      styles.btnOutline,
                      { flex: 1 },
                      pressed && { opacity: 0.8 },
                    ]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.btnOutlineText}>Open book</Text>
                  </Pressable>
                </View>
              </>
            ) : (
              <Pressable
                onPress={spin}
                disabled={spinning}
                style={({ pressed }) => [
                  styles.btn,
                  styles.btnGold,
                  (pressed || spinning) && { opacity: 0.85 },
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.btnGoldText}>
                  {spinning ? "Shuffling…" : "🎲  Spin the shelf"}
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  label: {
    marginTop: 4,
    marginBottom: 6,
    fontSize: 11.5,
    letterSpacing: 1.5,
    fontWeight: "700",
    color: colors.slate500,
    textTransform: "uppercase",
  },
  chips: { gap: 8, paddingBottom: 10 },
  chip: {
    height: 34,
    paddingHorizontal: 13,
    borderRadius: 999,
    justifyContent: "center",
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 13, fontWeight: "500", color: colors.slate600 },
  chipTextOn: { color: colors.cream, fontWeight: "600" },

  stage: {
    marginTop: 6,
    minHeight: 190,
    borderRadius: 22,
    padding: 16,
    backgroundColor: "#f6efdc",
    borderWidth: 1,
    borderColor: "rgba(198,154,61,0.28)",
    justifyContent: "center",
  },
  emptyStage: { alignItems: "center", gap: 6, paddingVertical: 6 },
  emptyTitle: {
    fontFamily: fonts.serif,
    fontSize: 18,
    color: colors.navy,
    textAlign: "center",
  },
  emptyText: {
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.slate600,
    textAlign: "center",
    maxWidth: 280,
  },
  linkBtn: { marginTop: 4, padding: 6 },
  linkText: { fontSize: 14, fontWeight: "600", color: colors.sageDark },

  result: { flexDirection: "row", gap: 16, alignItems: "center" },
  coverWrap: {
    width: 104,
    borderRadius: 8,
    backgroundColor: "#fff",
    shadowColor: colors.navy,
    shadowOpacity: 0.2,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  cover: {
    aspectRatio: 2 / 3,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#e9e4d9",
  },
  resultText: { flex: 1, minWidth: 0 },
  landedRow: { flexDirection: "row", alignItems: "center", gap: 4, marginLeft: -6 },
  landed: {
    fontSize: 12,
    letterSpacing: 1.5,
    fontWeight: "700",
    color: colors.gold,
    textTransform: "uppercase",
  },
  pickTitle: {
    marginTop: 4,
    fontFamily: fonts.serif,
    fontSize: 19,
    lineHeight: 24,
    color: colors.navy,
  },
  pickAuthor: { marginTop: 2, fontSize: 13.5, color: colors.slate500 },
  reasons: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  reason: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.8)",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
  },
  reasonText: { fontSize: 11.5, fontWeight: "600", color: colors.slate600 },

  actions: { marginTop: 14, gap: 10 },
  actionRow: { flexDirection: "row", gap: 10 },
  btn: {
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 14,
  },
  btnGold: { backgroundColor: colors.gold },
  btnGoldText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  btnSage: { backgroundColor: colors.sage },
  btnSageText: { color: "#fff", fontSize: 15.5, fontWeight: "700" },
  btnOutline: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
  },
  btnOutlineText: { color: colors.navy, fontSize: 14.5, fontWeight: "600" },
}));
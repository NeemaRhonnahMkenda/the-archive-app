// src/components/book/BookExtras.tsx
// On a book's page, under the main card:
//   - Mood tags you choose (cosy, dark, funny, page-turner...), used by the Library filter and picker
//   - Genres, looked up once from Google Books
//   - "Similar on your shelf": your other books by the same author, genre or mood

import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

import Archie from "@/components/archie/Archie";
import BookCover from "@/components/library/BookCover";
import { colors, fonts, themedStyles } from "@/constants/archive";
import { coverSources } from "@/lib/library";
import {
    backfillGenres,
    findSimilar,
    loadBookTags,
    lookUpGenres,
    MAX_MOODS,
    MOODS,
    saveMoods,
    type BookTags,
    type MoodTag,
    type SimilarBook,
} from "@/lib/moods";

export default function BookExtras({
  bookId,
  userId,
  title,
  author,
  showToast,
}: {
  bookId: string;
  userId: string;
  title: string;
  author: string | null;
  showToast: (type: "success" | "error", message: string) => void;
}) {
  const [tags, setTags] = useState<BookTags | null>(null);
  const [available, setAvailable] = useState(true);
  const [similar, setSimilar] = useState<SimilarBook[] | null>(null);
  const [saving, setSaving] = useState(false);

  // Tags, then genres (looked up the first time), then similar books
  useEffect(() => {
    let alive = true;
    (async () => {
      const loaded = await loadBookTags(bookId, userId);
      if (!alive) return;
      if (!loaded) {
        setAvailable(false);
        // Without book-moods.sql, "similar" can still match on author
        const same = await findSimilar(
          { id: bookId, author },
          { moods: [], genres: [] },
          userId,
        ).catch(() => []);
        if (alive) setSimilar(same);
        return;
      }
      setTags(loaded);
      let genres = loaded.genres;
      if (genres === null) {
        genres = await lookUpGenres({ id: bookId, title, author }, userId);
        if (!alive) return;
        if (genres) setTags((t) => (t ? { ...t, genres } : t));
      }
      const list = await findSimilar(
        { id: bookId, author },
        { moods: loaded.moods, genres: genres ?? [] },
        userId,
      );
      if (alive) setSimilar(list);
      backfillGenres(userId); // quietly fills in a few other books, once per session
    })();
    return () => {
      alive = false;
    };
  }, [bookId, userId, title, author]);

  async function toggle(mood: MoodTag) {
    if (!tags || saving) return;
    const has = tags.moods.includes(mood);
    if (!has && tags.moods.length >= MAX_MOODS) {
      showToast("error", `Pick up to ${MAX_MOODS} moods.`);
      return;
    }
    const previous = tags.moods;
    const next = has ? previous.filter((m) => m !== mood) : [...previous, mood];
    setTags({ ...tags, moods: next });
    setSaving(true);
    try {
      await saveMoods(bookId, userId, next);
    } catch (err) {
      setTags((t) => (t ? { ...t, moods: previous } : t));
      showToast("error", (err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Animated.View entering={FadeInDown.delay(120).duration(420)}>
      {/* Moods */}
      {available && (
        <View style={styles.card}>
          <View style={styles.headRow}>
            <Text style={styles.heading}>How does it feel?</Text>
            {!!tags?.moods.length && (
              <Text style={styles.count}>
                {tags.moods.length} of {MAX_MOODS}
              </Text>
            )}
          </View>
          <Text style={styles.sub}>
            Tag its mood to filter your library and help Archie pick your next read.
          </Text>
          <View style={styles.moods}>
            {MOODS.map((m) => {
              const on = !!tags?.moods.includes(m.value);
              return (
                <Pressable
                  key={m.value}
                  onPress={() => toggle(m.value)}
                  disabled={!tags}
                  style={({ pressed }) => [
                    styles.mood,
                    on && styles.moodOn,
                    pressed && { transform: [{ scale: 0.95 }] },
                    !tags && { opacity: 0.5 },
                  ]}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={m.label}
                >
                  <Text style={styles.moodEmoji}>{m.emoji}</Text>
                  <Text style={[styles.moodText, on && styles.moodTextOn]}>
                    {m.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {!!tags?.genres?.length && (
            <Animated.View entering={FadeIn} style={styles.genres}>
              <Text style={styles.genreLabel}>Genre</Text>
              {tags.genres.map((g) => (
                <View key={g} style={styles.genre}>
                  <Text style={styles.genreText}>{g}</Text>
                </View>
              ))}
            </Animated.View>
          )}
        </View>
      )}

      {/* Similar on your shelf */}
      {similar && similar.length > 0 && (
        <Animated.View entering={FadeIn.duration(300)} style={styles.similarWrap}>
          <View style={styles.similarHead}>
            <Archie mood="happy" size={34} still />
            <View style={{ flex: 1 }}>
              <Text style={styles.heading}>Similar on your shelf</Text>
              <Text style={styles.sub}>
                {similar.some((s) => s.reason === "Same author")
                  ? "More from this author, and books with the same feel."
                  : "Books you own with the same genre or mood."}
              </Text>
            </View>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.strip}
            style={{ marginHorizontal: -16 }}
          >
            {similar.map((b) => (
              <Pressable
                key={b.id}
                onPress={() =>
                  router.push({ pathname: "/book/[id]", params: { id: b.id } })
                }
                style={({ pressed }) => [
                  styles.item,
                  pressed && { transform: [{ scale: 0.96 }] },
                ]}
                accessibilityRole="button"
                accessibilityLabel={`${b.title}${b.author ? ` by ${b.author}` : ""}. ${b.reason}`}
              >
                <View style={styles.itemShadow}>
                  <View style={styles.itemCover}>
                    <BookCover
                      sources={coverSources(b)}
                      title={b.title}
                      author={b.author}
                      compact
                    />
                  </View>
                </View>
                <Text style={styles.itemTitle} numberOfLines={2}>
                  {b.title}
                </Text>
                <View style={styles.reason}>
                  <Text style={styles.reasonText} numberOfLines={1}>
                    {b.reason}
                  </Text>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  card: {
    marginTop: 16,
    padding: 18,
    borderRadius: 24,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
  },
  headRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" },
  heading: { fontFamily: fonts.serif, fontSize: 19, color: colors.navy },
  count: { fontSize: 12, fontWeight: "600", color: colors.slate400 },
  sub: { marginTop: 3, fontSize: 13, lineHeight: 18, color: colors.slate500 },
  moods: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  mood: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 38,
    paddingHorizontal: 13,
    borderRadius: 999,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
  },
  moodOn: { backgroundColor: colors.sageSoft, borderColor: colors.sage, borderWidth: 1.5 },
  moodEmoji: { fontSize: 15 },
  moodText: { fontSize: 13.5, fontWeight: "500", color: colors.slate600 },
  moodTextOn: { color: colors.sageDark, fontWeight: "700" },
  genres: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.07)",
  },
  genreLabel: {
    fontSize: 11,
    letterSpacing: 1.5,
    fontWeight: "700",
    color: colors.slate400,
    textTransform: "uppercase",
    marginRight: 4,
  },
  genre: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors.lilacSoft,
    borderWidth: 1,
    borderColor: colors.lilacMist,
  },
  genreText: { fontSize: 12, fontWeight: "600", color: "#5f4f7a" },

  similarWrap: { marginTop: 22 },
  similarHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  strip: { gap: 14, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6 },
  item: { width: 104 },
  itemShadow: {
    borderRadius: 8,
    backgroundColor: "#fff",
    shadowColor: colors.navy,
    shadowOpacity: 0.14,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  itemCover: {
    aspectRatio: 2 / 3,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#e9e4d9",
  },
  itemTitle: {
    marginTop: 8,
    fontFamily: fonts.serif,
    fontSize: 13,
    lineHeight: 16.5,
    color: colors.navy,
    minHeight: 33,
  },
  reason: {
    alignSelf: "flex-start",
    marginTop: 5,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.sageSoft,
    maxWidth: "100%",
  },
  reasonText: { fontSize: 10.5, fontWeight: "700", color: colors.sageDark },
}));
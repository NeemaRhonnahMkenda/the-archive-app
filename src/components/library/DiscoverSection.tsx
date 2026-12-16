// src/components/library/DiscoverSection.tsx
// On the Library page, above your books:
//   - "Can't decide?": opens the What should I read next? picker
//   - "Waiting the longest": books you've owned for months without starting,
//     with a gentle "Give it 10 pages?" (moves it to Reading) or "Not now" (hides it for 2 months)

import { router } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";

import Archie from "@/components/archie/Archie";
import BookCover from "@/components/library/BookCover";
import PickNextSheet from "@/components/library/PickNextSheet";
import { colors, fonts, themedStyles } from "@/constants/archive";
import { confirmDialog, showAlert } from "@/lib/dialog";
import {
    forgottenBooks,
    loadWantToRead,
    snoozeForgotten,
    startReading,
    waitingLabel,
    type ShelfPick,
} from "@/lib/discover";
import { coverSources, onBookChange, onLibraryChange } from "@/lib/library";

const SIDE = 20;

export default function DiscoverSection({ userId }: { userId: string | null }) {
  const [shelf, setShelf] = useState<ShelfPick[] | null>(null);
  const [forgotten, setForgotten] = useState<ShelfPick[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!userId) return;
    try {
      const books = await loadWantToRead(userId);
      setShelf(books);
      setForgotten(forgottenBooks(books));
    } catch (err) {
      console.warn("Want to read shelf failed:", (err as Error).message);
      setShelf([]);
    }
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => onLibraryChange(load), [load]);
  useEffect(
    () =>
      onBookChange((patch) => {
        if (patch.status || patch.moods) load();
      }),
    [load],
  );

  async function giveItTen(book: ShelfPick) {
    if (!userId || busy) return;
    const ok = await confirmDialog({
      title: "Give it 10 pages?",
      message: `"${book.title}" moves to Reading. Read ten pages and see how it feels. You can always put it back.`,
      confirmText: "Start reading",
      cancelText: "Not yet",
      icon: "info",
    });
    if (!ok) return;
    setBusy(book.id);
    try {
      await startReading(book.id, userId);
      router.push({ pathname: "/book/[id]", params: { id: book.id } });
    } catch (err) {
      showAlert("Couldn't start it", (err as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function notNow(book: ShelfPick) {
    snoozeForgotten(book.id);
    setForgotten((list) => list.filter((b) => b.id !== book.id));
  }

  if (!shelf || !shelf.length) return null;

  const fan = shelf.slice(-3); // the newest few, for the little fan of covers

  return (
    <View style={{ marginTop: 14 }}>
      {/* What should I read next? */}
      <Animated.View entering={FadeInDown.delay(200).duration(450)}>
        <Pressable
          onPress={() => setPickerOpen(true)}
          style={({ pressed }) => [
            styles.pickCard,
            pressed && { transform: [{ scale: 0.985 }] },
          ]}
          accessibilityRole="button"
          accessibilityHint="Opens a picker that chooses a book from your Want to read shelf"
        >
          <View style={styles.fan}>
            {fan.map((b, i) => (
              <View
                key={b.id}
                style={[
                  styles.fanCover,
                  {
                    left: i * 18,
                    transform: [{ rotate: `${(i - (fan.length - 1) / 2) * 9}deg` }],
                    zIndex: i,
                  },
                ]}
              >
                <BookCover
                  sources={coverSources(b)}
                  title={b.title}
                  author={b.author}
                  tiny
                />
              </View>
            ))}
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={styles.pickEyebrow}>CAN&apos;T DECIDE?</Text>
            <Text style={styles.pickTitle}>What should I read next?</Text>
            <Text style={styles.pickText}>
              Spin your {shelf.length.toLocaleString()} want-to-read{" "}
              {shelf.length === 1 ? "book" : "books"} by mood, length or format.
            </Text>
          </View>
          <View style={styles.dice}>
            <Text style={styles.diceText}>🎲</Text>
          </View>
        </Pressable>
      </Animated.View>

      {/* Waiting the longest */}
      {forgotten.length > 0 && (
        <Animated.View entering={FadeInDown.delay(260).duration(450)} style={{ marginTop: 18 }}>
          <View style={styles.sectionHead}>
            <Archie mood="sleepy" size={34} still />
            <View style={{ flex: 1 }}>
              <Text style={styles.sectionTitle}>Waiting the longest</Text>
              <Text style={styles.sectionSub}>
                These have been on your shelf a while. One of them might surprise you.
              </Text>
            </View>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.strip}
            style={{ marginHorizontal: -SIDE }}
          >
            {forgotten.map((b) => (
              <Animated.View
                key={b.id}
                exiting={FadeOut.duration(180)}
                layout={LinearTransition.duration(220)}
                style={styles.forgot}
              >
                <Pressable
                  onPress={() =>
                    router.push({ pathname: "/book/[id]", params: { id: b.id } })
                  }
                  style={styles.forgotTop}
                  accessibilityRole="button"
                  accessibilityLabel={`${b.title}. ${waitingLabel(b.created_at)}`}
                >
                  <View style={styles.forgotCover}>
                    <BookCover
                      sources={coverSources(b)}
                      title={b.title}
                      author={b.author}
                      tiny
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.forgotTitle} numberOfLines={2}>
                      {b.title}
                    </Text>
                    {!!b.author && (
                      <Text style={styles.forgotAuthor} numberOfLines={1}>
                        {b.author}
                      </Text>
                    )}
                    <View style={styles.waitPill}>
                      <Text style={styles.waitText}>⏳ {waitingLabel(b.created_at)}</Text>
                    </View>
                  </View>
                </Pressable>
                <View style={styles.forgotActions}>
                  <Pressable
                    onPress={() => giveItTen(b)}
                    disabled={!!busy}
                    style={({ pressed }) => [
                      styles.tenBtn,
                      (pressed || busy === b.id) && { opacity: 0.8 },
                    ]}
                    accessibilityRole="button"
                  >
                    <Text style={styles.tenText} numberOfLines={1}>
                      {busy === b.id ? "Starting…" : "Give it 10 pages?"}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => notNow(b)}
                    hitSlop={8}
                    style={styles.notNow}
                    accessibilityRole="button"
                    accessibilityHint="Hides this book from this list for two months"
                  >
                    <Text style={styles.notNowText}>Not now</Text>
                  </Pressable>
                </View>
              </Animated.View>
            ))}
          </ScrollView>
        </Animated.View>
      )}

      <PickNextSheet
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        books={shelf}
        userId={userId}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  pickCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 16,
    borderRadius: 22,
    backgroundColor: "#f6efdc",
    borderWidth: 1,
    borderColor: "rgba(198,154,61,0.35)",
  },
  fan: { width: 78, height: 76 },
  fanCover: {
    position: "absolute",
    top: 4,
    width: 42,
    aspectRatio: 2 / 3,
    borderRadius: 5,
    overflow: "hidden",
    backgroundColor: "#e9e4d9",
    borderWidth: 1.5,
    borderColor: "#fff",
  },
  pickEyebrow: {
    fontSize: 11,
    letterSpacing: 2,
    fontWeight: "700",
    color: colors.gold,
  },
  pickTitle: {
    marginTop: 2,
    fontFamily: fonts.serif,
    fontSize: 18,
    lineHeight: 23,
    color: colors.navy,
  },
  pickText: { marginTop: 3, fontSize: 13, lineHeight: 18, color: colors.slate600 },
  dice: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.gold,
  },
  diceText: { fontSize: 20 },

  sectionHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  sectionTitle: { fontFamily: fonts.serif, fontSize: 19, color: colors.navy },
  sectionSub: { marginTop: 1, fontSize: 12.5, lineHeight: 17, color: colors.slate500 },
  strip: { gap: 12, paddingHorizontal: SIDE, paddingTop: 12, paddingBottom: 4 },
  forgot: {
    width: 264,
    padding: 12,
    borderRadius: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
  },
  forgotTop: { flexDirection: "row", gap: 12 },
  forgotCover: {
    width: 58,
    aspectRatio: 2 / 3,
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#e9e4d9",
  },
  forgotTitle: {
    fontFamily: fonts.serif,
    fontSize: 15,
    lineHeight: 19,
    color: colors.navy,
  },
  forgotAuthor: { marginTop: 2, fontSize: 12.5, color: colors.slate500 },
  waitPill: {
    alignSelf: "flex-start",
    marginTop: 7,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: "#f1edf6",
  },
  waitText: { fontSize: 11, fontWeight: "600", color: "#5f4f7a" },
  forgotActions: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 12 },
  tenBtn: {
    flex: 1,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.sage,
  },
  tenText: { color: "#fff", fontSize: 13.5, fontWeight: "700" },
  notNow: { paddingHorizontal: 6, paddingVertical: 8 },
  notNowText: { fontSize: 13, fontWeight: "600", color: colors.slate500 },
}));
// src/components/family/FamilyBookCard.tsx
// A book on the shared shelves, with whose it is in the corner.

import BookCover from "@/components/library/BookCover";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import type { FamilyBook, MemberMeta } from "@/lib/family";
import { coverSources, normaliseStatus, STATUS_META } from "@/lib/library";
import { memo } from "react";
import { Pressable, Text, View } from "react-native";
import Avatar from "./Avatar";

function FamilyBookCard({
  book,
  owner,
  width,
  mark,
  onPress,
}: {
  book: FamilyBook;
  owner: MemberMeta;
  width: number;
  mark?: "own" | "wish" | null;
  onPress: (b: FamilyBook) => void;
}) {
  const status = STATUS_META[normaliseStatus(book.status)];
  return (
    <Pressable
      onPress={() => onPress(book)}
      style={({ pressed }) => [
        { width },
        pressed && { transform: [{ scale: 0.97 }], opacity: 0.9 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${book.title}${book.author ? ` by ${book.author}` : ""}, ${owner.isMe ? "your book" : `owned by ${owner.name}`}, ${status.label}`}
    >
      <View style={styles.coverShadow}>
        <View style={styles.cover}>
          <BookCover
            sources={coverSources(book)}
            title={book.title}
            author={book.author}
            compact
          />
          <View style={styles.owner}>
            <Avatar
              name={owner.name}
              color={tc(owner.color)}
              imageUrl={owner.avatarUrl}
              size="sm"
            />
            <Text
              style={styles.ownerText}
              numberOfLines={1}
              maxFontSizeMultiplier={1.2}
            >
              {owner.label}
            </Text>
          </View>
          {!owner.isMe && mark && (
            <View
              style={[
                styles.mark,
                mark === "own"
                  ? { backgroundColor: bg(colors.sage) }
                  : { backgroundColor: bg(colors.lilac) },
              ]}
            >
              <Text style={styles.markText} maxFontSizeMultiplier={1}>
                {mark === "own" ? "✓" : "♥"}
              </Text>
            </View>
          )}
        </View>
      </View>
      <Text style={styles.title} numberOfLines={2}>
        {book.title}
      </Text>
      <Text style={styles.author} numberOfLines={1}>
        {book.author ?? " "}
      </Text>
      <View style={[styles.pill, { backgroundColor: bg(status.bg) }]}>
        <View style={[styles.dot, { backgroundColor: bg(status.dot) }]} />
        <Text
          style={[styles.pillText, { color: tc(status.ink) }]}
          numberOfLines={1}
        >
          {status.short}
        </Text>
      </View>
    </Pressable>
  );
}

export default memo(FamilyBookCard);

const styles = themedStyles(() => ({
  coverShadow: {
    borderRadius: 12,
    backgroundColor: "#e9e4d9",
    shadowColor: "#0f172a",
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  cover: { aspectRatio: 2 / 3, borderRadius: 12, overflow: "hidden" },
  owner: {
    position: "absolute",
    left: 6,
    bottom: 6,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingLeft: 2,
    paddingRight: 9,
    paddingVertical: 2,
    borderRadius: 14,
    backgroundColor: "rgba(253,250,243,0.96)",
    maxWidth: "88%",
  },
  ownerText: {
    flexShrink: 1,
    fontSize: 11,
    fontWeight: "600",
    color: colors.navy,
  },
  mark: {
    position: "absolute",
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#fff",
  },
  markText: { color: "#fff", fontSize: 11, fontWeight: "800" },
  title: {
    marginTop: 12,
    fontFamily: fonts.serif,
    fontSize: 16,
    lineHeight: 21,
    minHeight: 42,
    color: colors.navy,
  },
  author: { marginTop: 2, fontSize: 13, color: colors.slate500 },
  pill: {
    marginTop: 8,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    maxWidth: "100%",
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: "600", flexShrink: 1 },
}));
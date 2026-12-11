// src/components/library/BookCard.tsx
// One book in the grid. Title and author get fixed heights, so the status tags
// line up along the bottom of every row, like on the website.

import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  coverSources,
  normaliseStatus,
  STATUS_META,
  type Book,
} from "@/lib/library";
import { memo } from "react";
import { Pressable, Text, View } from "react-native";
import BookCover from "./BookCover";

function BookCard({
  book,
  width,
  onPress,
}: {
  book: Book;
  width: number;
  onPress: (book: Book) => void;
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
      accessibilityLabel={`${book.title}${book.author ? ` by ${book.author}` : ""}, ${status.label}`}
    >
      <View style={styles.coverShadow}>
        <View style={styles.cover}>
          <BookCover
            sources={coverSources(book)}
            title={book.title}
            author={book.author}
            compact
          />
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

export default memo(BookCard);

const styles = themedStyles(() => ({
  coverShadow: {
    borderRadius: 8,
    backgroundColor: "#fff",
    shadowColor: colors.navy,
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  cover: {
    aspectRatio: 2 / 3,
    borderRadius: 8,
    overflow: "hidden",
    backgroundColor: "#e9e4d9",
  },
  // Fixed two-line height keeps every card in a row the same height
  title: {
    marginTop: 9,
    minHeight: 34,
    fontFamily: fonts.serif,
    fontSize: 13.5,
    lineHeight: 17,
    color: colors.navy,
  },
  author: {
    marginTop: 2,
    fontSize: 12,
    lineHeight: 16,
    color: colors.slate500,
  },
  pill: {
    marginTop: 7,
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    maxWidth: "100%",
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 11, fontWeight: "600" },
}));
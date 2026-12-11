// src/components/reading/ShelfBookItem.tsx
// A book on a shelf, as a cover card (grid) or a row (list).
// Reading: how far you are. Finished: your rating and when. Want to read: the author.

import { Stars } from "@/components/book/Stars";
import BookCover from "@/components/library/BookCover";
import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import { formatFinished, type ShelfBook } from "@/lib/shelf";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";

export const openBook = (id: string) =>
  router.push({ pathname: "/book/[id]", params: { id } });

function Progress({ value }: { value: number }) {
  return (
    <View style={styles.track}>
      <View style={[styles.fill, { width: `${Math.max(3, value)}%` }]} />
    </View>
  );
}

function detail(book: ShelfBook) {
  if (book.status === "reading") {
    if (book.progress != null)
      return `${book.progress}% · page ${book.furthestPage}`;
    if (book.furthestPage != null) return `Up to page ${book.furthestPage}`;
    return "Just started";
  }
  if (book.status === "finished")
    return book.review
      ? formatFinished(book.review.finishedYear, book.review.finishedMonth) ||
          "Finished"
      : "Not reviewed yet";
  if (book.status === "did_not_finish")
    return book.furthestPage != null
      ? `Stopped at page ${book.furthestPage}`
      : "Put down";
  return book.pages ? `${book.pages.toLocaleString()} pages` : "";
}

export default function ShelfBookItem({
  book,
  view,
  width,
  featured,
}: {
  book: ShelfBook;
  view: "grid" | "list";
  width: number;
  featured?: boolean;
}) {
  const rating = book.review?.rating ?? 0;
  const info = detail(book);

  if (view === "list") {
    return (
      <Pressable
        onPress={() => openBook(book.id)}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}
        accessibilityRole="link"
        accessibilityLabel={`${book.title}${book.author ? ` by ${book.author}` : ""}`}
      >
        <View style={styles.rowCover}>
          <BookCover
            sources={book.covers}
            title={book.title}
            author={book.author}
            tiny
          />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <Text style={styles.rowTitle} numberOfLines={2}>
            {book.title}
          </Text>
          {!!book.author && (
            <Text style={styles.author} numberOfLines={1}>
              {book.author}
            </Text>
          )}
          <View style={styles.rowMeta}>
            {rating > 0 && <Stars value={rating} size={11} />}
            {!!info && (
              <Text style={styles.info} numberOfLines={1}>
                {info}
              </Text>
            )}
          </View>
          {book.status === "reading" && book.progress != null && (
            <Progress value={book.progress} />
          )}
        </View>
        <Text style={styles.chev}>›</Text>
      </Pressable>
    );
  }

  return (
    <Pressable
      onPress={() => openBook(book.id)}
      style={({ pressed }) => [
        { width },
        pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
      ]}
      accessibilityRole="link"
      accessibilityLabel={`${book.title}${book.author ? ` by ${book.author}` : ""}`}
    >
      <View style={[styles.cover, featured && styles.coverFeatured]}>
        <BookCover
          sources={book.covers}
          title={book.title}
          author={book.author}
          compact={!featured}
        />
      </View>
      <Text
        style={[styles.title, featured && { fontSize: 15, lineHeight: 20 }]}
        numberOfLines={2}
      >
        {book.title}
      </Text>
      {!!book.author && (
        <Text style={styles.author} numberOfLines={1}>
          {book.author}
        </Text>
      )}
      {book.status === "reading" ? (
        <View style={{ marginTop: 6, gap: 4 }}>
          {book.progress != null && <Progress value={book.progress} />}
          <Text style={styles.info} numberOfLines={1}>
            {info}
          </Text>
        </View>
      ) : rating > 0 ? (
        <View style={{ marginTop: 5 }}>
          <Stars value={rating} size={11} gap={1} />
        </View>
      ) : book.status === "finished" ? (
        <Text
          style={[styles.info, { marginTop: 4, color: tc(colors.lilac) }]}
          numberOfLines={1}
        >
          {info}
        </Text>
      ) : null}
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  cover: {
    width: "100%",
    aspectRatio: 2 / 3,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
  },
  coverFeatured: { borderRadius: 14 },
  title: {
    marginTop: 8,
    fontFamily: fonts.serif,
    fontSize: 13.5,
    lineHeight: 18,
    color: colors.navy,
    minHeight: 36,
  },
  author: { fontSize: 12, lineHeight: 16, color: colors.slate500 },
  info: {
    fontSize: 11.5,
    lineHeight: 15,
    color: colors.slate500,
    flexShrink: 1,
  },
  track: {
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(15,23,42,0.07)",
    overflow: "hidden",
  },
  fill: { height: "100%", borderRadius: 3, backgroundColor: colors.sage },

  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 10,
    borderRadius: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
  rowCover: {
    width: 50,
    aspectRatio: 2 / 3,
    borderRadius: 7,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
  },
  rowTitle: {
    fontFamily: fonts.serif,
    fontSize: 16,
    lineHeight: 21,
    color: colors.navy,
  },
  rowMeta: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  chev: { fontSize: 22, color: colors.slate400, paddingRight: 4 },
}));
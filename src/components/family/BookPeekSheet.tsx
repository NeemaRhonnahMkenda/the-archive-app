// src/components/family/BookPeekSheet.tsx
// Tap a family member's book: who has it, where they are with it, and whether you
// have it too. Add it to your wishlist in one tap, ask to borrow it, or open your own copy.

import Sheet from "@/components/book/Sheet";
import BookCover from "@/components/library/BookCover";
import { bg, colors, tc, themedStyles } from "@/constants/archive";
import type { FamilyBook, MemberMeta } from "@/lib/family";
import { coverSources, normaliseStatus, STATUS_META } from "@/lib/library";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import Avatar from "./Avatar";

type Props = {
  book: FamilyBook | null;
  owner: MemberMeta;
  mark: "own" | "wish" | null;
  adding: boolean;
  onAddToWishlist: (b: FamilyBook) => void;
  onOpenMine: () => void;
  onClose: () => void;
  /** "Borrow from Mum": sends a borrow request (family-fun.sql) */
  onBorrow?: (b: FamilyBook) => void;
  borrowing?: boolean;
};

export default function BookPeekSheet({
  book,
  owner,
  mark,
  adding,
  onAddToWishlist,
  onOpenMine,
  onClose,
  onBorrow,
  borrowing = false,
}: Props) {
  if (!book)
    return (
      <Sheet open={false} title="" onClose={onClose}>
        {null}
      </Sheet>
    );
  const status = STATUS_META[normaliseStatus(book.status)];

  return (
    <Sheet
      open
      title={book.title}
      subtitle={book.author ?? undefined}
      onClose={onClose}
    >
      <View style={styles.row}>
        <View style={styles.cover}>
          <BookCover
            sources={coverSources(book)}
            title={book.title}
            author={book.author}
            tiny
          />
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
          <View style={styles.ownerRow}>
            <Avatar
              name={owner.name}
              color={tc(owner.color)}
              imageUrl={owner.avatarUrl}
              size="sm"
            />
            <Text style={styles.ownerText} numberOfLines={1}>
              On {owner.name}&apos;s shelf
            </Text>
          </View>
          <View style={[styles.pill, { backgroundColor: bg(status.bg) }]}>
            <View style={[styles.dot, { backgroundColor: bg(status.dot) }]} />
            <Text style={[styles.pillText, { color: tc(status.ink) }]}>
              {status.label}
            </Text>
          </View>
          {mark === "own" && (
            <Text style={styles.note}>
              ✓ You have this in your library too.
            </Text>
          )}
          {mark === "wish" && (
            <Text style={styles.note}>
              ♥ It&apos;s already on your wishlist.
            </Text>
          )}
        </View>
      </View>

      <View style={{ gap: 10, marginTop: 20 }}>
        {mark === "own" ? (
          <Pressable
            onPress={onOpenMine}
            style={({ pressed }) => [
              styles.btnSage,
              pressed && { opacity: 0.85 },
            ]}
            accessibilityRole="button"
          >
            <Text style={styles.btnSageText}>Open your copy</Text>
          </Pressable>
        ) : mark !== "wish" ? (
          <Pressable
            onPress={() => onAddToWishlist(book)}
            disabled={adding}
            style={({ pressed }) => [
              styles.btnSage,
              adding && { opacity: 0.6 },
              pressed && { opacity: 0.85 },
            ]}
            accessibilityRole="button"
          >
            {adding && <ActivityIndicator size="small" color={tc("#fff")} />}
            <Text style={styles.btnSageText}>
              {adding ? "Adding…" : "Add to my wishlist"}
            </Text>
          </Pressable>
        ) : null}
        {onBorrow && mark !== "own" && (
          <Pressable
            onPress={() => onBorrow(book)}
            disabled={borrowing}
            style={({ pressed }) => [
              styles.btnNavy,
              borrowing && { opacity: 0.6 },
              pressed && { opacity: 0.85 },
            ]}
            accessibilityRole="button"
            accessibilityHint={`Asks ${owner.name} if you can borrow it`}
          >
            {borrowing && <ActivityIndicator size="small" color={tc(colors.cream)} />}
            <Text style={styles.btnNavyText} numberOfLines={1}>
              {borrowing ? "Asking…" : `🤝 Borrow from ${owner.name.replace(/^@/, "")}`}
            </Text>
          </Pressable>
        )}
        <Pressable
          onPress={onClose}
          style={({ pressed }) => [
            styles.btnOutline,
            pressed && { opacity: 0.7 },
          ]}
        >
          <Text style={styles.btnOutlineText}>Close</Text>
        </Pressable>
      </View>
      <Text style={styles.small}>
        Only {owner.name} can change their books, journal and review.
      </Text>
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  row: { flexDirection: "row", gap: 16, alignItems: "flex-start" },
  cover: {
    width: 84,
    aspectRatio: 2 / 3,
    borderRadius: 10,
    overflow: "hidden",
    backgroundColor: "#e9e4d9",
  },
  ownerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  ownerText: { flex: 1, fontSize: 14, fontWeight: "600", color: colors.navy },
  pill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  pillText: { fontSize: 12, fontWeight: "600" },
  note: { fontSize: 13.5, lineHeight: 19, color: colors.sageDark },
  btnSage: {
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: colors.sage,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  btnSageText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  btnNavy: {
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: colors.navy,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  btnNavyText: { color: colors.cream, fontSize: 15, fontWeight: "700" },
  btnOutline: {
    minHeight: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.field,
    alignItems: "center",
    justifyContent: "center",
  },
  btnOutlineText: { fontSize: 15, fontWeight: "600", color: colors.navy },
  small: {
    marginTop: 14,
    textAlign: "center",
    fontSize: 12,
    color: colors.slate400,
  },
}));
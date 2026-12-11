// src/components/add/PendingBooksCard.tsx
// "Waiting to be added": books saved for later, on the library page.
// Shows when each will be retried, and lets you retry now, search by title, or remove one.

import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import { showAlert } from "@/lib/dialog";
import { STATUS_META, emitLibraryChange } from "@/lib/library";
import {
  processPending,
  removePending,
  retryLabel,
  usePendingBooks,
  type PendingBook,
} from "@/lib/pendingBooks";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { useAddBook } from "./AddBookSheet";

export default function PendingBooksCard({
  userId,
}: {
  userId: string | null;
}) {
  const pending = usePendingBooks();
  const addBook = useAddBook();
  const [busy, setBusy] = useState<string | null>(null);
  const [, tick] = useState(0);

  // Keep "Trying again in 3 min" current
  useEffect(() => {
    if (!pending.length) return;
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, [pending.length]);

  if (!userId || pending.length === 0) return null;

  async function retry(item: PendingBook | null) {
    if (!userId) return;
    setBusy(item?.id ?? "all");
    const { added } = await processPending(
      userId,
      item ? { onlyId: item.id } : { force: true },
    );
    setBusy(null);
    if (added.length) emitLibraryChange();
    else if (item) {
      showAlert(
        "Still not through",
        item.result
          ? "The book couldn't be saved yet. We'll keep trying."
          : "The catalogues still aren't answering. We'll keep trying every few minutes.",
      );
    }
  }

  function remove(item: PendingBook) {
    showAlert("Remove this book?", "It won't be added to your library.", [
      { text: "Keep it", style: "cancel" },
      {
        text: "Remove",
        style: "destructive",
        onPress: () => userId && removePending(userId, item.id),
      },
    ]);
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.clock}>
          <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
            <Circle
              cx={12}
              cy={12}
              r={8.5}
              stroke={tc("#8a6a22")}
              strokeWidth={1.8}
            />
            <Path
              d="M12 7.5V12l3 2"
              stroke={tc("#8a6a22")}
              strokeWidth={1.8}
              strokeLinecap="round"
            />
          </Svg>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Waiting to be added</Text>
          <Text style={styles.sub}>
            Saved on this phone while the catalogue or your connection was down.
          </Text>
        </View>
        {pending.some((p) => p.state === "waiting") && (
          <Pressable
            onPress={() => retry(null)}
            disabled={!!busy}
            hitSlop={8}
            accessibilityRole="button"
          >
            {busy === "all" ? (
              <ActivityIndicator size="small" color={tc("#8a6a22")} />
            ) : (
              <Text style={styles.retryAll}>Retry all</Text>
            )}
          </Pressable>
        )}
      </View>

      <View style={{ marginTop: 10 }}>
        {pending.map((item, i) => {
          const label =
            item.result?.title || (item.isbn ? `ISBN ${item.isbn}` : "A book");
          const notFound = item.state === "not_found";
          return (
            <View key={item.id} style={[styles.row, i > 0 && styles.rule]}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {label}
                </Text>
                <Text
                  style={[styles.meta, notFound && { color: tc("#a14e43") }]}
                  numberOfLines={2}
                >
                  {notFound
                    ? "Not in the catalogues. Search for it by title instead."
                    : `For ${STATUS_META[item.status].label} · ${retryLabel(item)}`}
                </Text>
              </View>
              {notFound ? (
                <Pressable
                  onPress={() => {
                    if (userId) removePending(userId, item.id);
                    addBook.open("title");
                  }}
                  style={({ pressed }) => [
                    styles.btn,
                    pressed && { opacity: 0.8 },
                  ]}
                  accessibilityRole="button"
                >
                  <Text style={styles.btnText}>Search</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => retry(item)}
                  disabled={!!busy}
                  style={({ pressed }) => [
                    styles.btn,
                    pressed && { opacity: 0.8 },
                  ]}
                  accessibilityRole="button"
                >
                  {busy === item.id ? (
                    <ActivityIndicator size="small" color={tc(colors.navy)} />
                  ) : (
                    <Text style={styles.btnText}>Retry</Text>
                  )}
                </Pressable>
              )}
              <Pressable
                onPress={() => remove(item)}
                hitSlop={10}
                style={styles.remove}
                accessibilityLabel={`Remove ${label}`}
              >
                <Text style={styles.removeText}>×</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: {
    marginTop: 18,
    borderRadius: 22,
    backgroundColor: "#fbf3df",
    borderWidth: 1,
    borderColor: "rgba(198,154,61,0.28)",
    padding: 14,
  },
  head: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  clock: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 18,
    lineHeight: 24,
    color: colors.navy,
  },
  sub: { marginTop: 2, fontSize: 12.5, lineHeight: 17, color: "#8a6a22" },
  retryAll: {
    fontSize: 13,
    fontWeight: "700",
    color: "#8a6a22",
    textDecorationLine: "underline",
    marginTop: 4,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 10,
  },
  rule: { borderTopWidth: 1, borderTopColor: "rgba(198,154,61,0.2)" },
  name: { fontSize: 14.5, fontWeight: "600", color: colors.navy },
  meta: { marginTop: 2, fontSize: 12, lineHeight: 16, color: colors.slate500 },
  btn: {
    minWidth: 70,
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  btnText: { fontSize: 13, fontWeight: "600", color: colors.navy },
  remove: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  removeText: { fontSize: 20, lineHeight: 22, color: colors.slate400 },
}));
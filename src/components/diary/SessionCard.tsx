// src/components/diary/SessionCard.tsx
// One reading session: book, time, where you started and stopped, pages, your thoughts.

import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import { showAlert } from "@/lib/dialog";
import {
  formatMinutes,
  locationLabel,
  pagesRead,
  type ReadingSession,
} from "@/lib/diary";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import BookThumb from "./BookThumb";

const PREVIEW_LINES = 3;

export default function SessionCard({
  session,
  onEdit,
  onDelete,
}: {
  session: ReadingSession;
  onEdit: (s: ReadingSession) => void;
  onDelete: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [long, setLong] = useState(false);
  const pages = pagesRead(session);
  const from = locationLabel(session.start_chapter, session.start_page);
  const to = locationLabel(session.end_chapter, session.end_page);
  const title = session.book?.title ?? "A book you've removed";

  function confirmDelete() {
    showAlert("Delete this session?", "Your streak and totals will update.", [
      { text: "Keep", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => onDelete(session.id),
      },
    ]);
  }

  const openBook = () =>
    session.book &&
    router.push({ pathname: "/book/[id]", params: { id: session.book.id } });

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Pressable
          onPress={openBook}
          disabled={!session.book}
          accessibilityRole="link"
          accessibilityLabel={`Open ${title}`}
        >
          <BookThumb
            title={title}
            coverUrl={session.book?.cover_url ?? null}
            customCoverPath={session.book?.custom_cover_path}
          />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.titleRow}>
            <Pressable
              onPress={openBook}
              disabled={!session.book}
              style={{ flex: 1, minWidth: 0 }}
            >
              <Text
                style={[
                  styles.title,
                  !session.book && { color: tc(colors.slate400) },
                ]}
                numberOfLines={2}
              >
                {title}
              </Text>
              {!!session.book?.author && (
                <Text style={styles.author} numberOfLines={1}>
                  {session.book.author}
                </Text>
              )}
            </Pressable>
            <View style={styles.time}>
              <Text style={styles.timeText} maxFontSizeMultiplier={1.2}>
                {formatMinutes(session.minutes_read)}
              </Text>
            </View>
          </View>

          {(!!from || !!to || (pages != null && pages > 0)) && (
            <View style={styles.posRow}>
              {(!!from || !!to) && (
                <Text style={styles.pos}>
                  {from || "Start not noted"}{" "}
                  <Text style={{ color: tc(colors.slate400) }}>to</Text>{" "}
                  {to || "end not noted"}
                </Text>
              )}
              {pages != null && pages > 0 && (
                <View style={styles.pages}>
                  <Text style={styles.pagesText}>
                    {pages} {pages === 1 ? "page" : "pages"}
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>
      </View>

      {!!session.thoughts && (
        <View style={{ marginTop: 14 }}>
          <Text
            style={styles.thoughts}
            numberOfLines={expanded ? undefined : PREVIEW_LINES}
            onTextLayout={(e) =>
              !long &&
              e.nativeEvent.lines.length > PREVIEW_LINES &&
              setLong(true)
            }
          >
            {session.thoughts}
          </Text>
          {(long || expanded) && (
            <Pressable
              onPress={() => setExpanded((v) => !v)}
              hitSlop={8}
              style={{ marginLeft: 14, marginTop: 4 }}
            >
              <Text style={styles.more}>
                {expanded ? "Show less" : "Read more"}
              </Text>
            </Pressable>
          )}
        </View>
      )}

      <View style={styles.actions}>
        <Pressable
          onPress={() => onEdit(session)}
          hitSlop={6}
          style={styles.action}
          accessibilityLabel={`Edit session for ${title}`}
        >
          <Text style={styles.actionText}>Edit</Text>
        </Pressable>
        <Pressable
          onPress={confirmDelete}
          hitSlop={6}
          style={styles.action}
          accessibilityLabel={`Delete session for ${title}`}
        >
          <Text style={[styles.actionText, { color: tc("#a14e43") }]}>
            Delete
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: {
    borderRadius: 22,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
    padding: 16,
  },
  row: { flexDirection: "row", gap: 14 },
  titleRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  title: {
    fontFamily: fonts.serif,
    fontSize: 18,
    lineHeight: 24,
    color: colors.navy,
  },
  author: { fontSize: 13, color: colors.slate500 },
  time: {
    borderRadius: 12,
    backgroundColor: colors.lilacSoft,
    borderWidth: 1,
    borderColor: "rgba(154,134,185,0.2)",
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  timeText: { fontSize: 12, fontWeight: "600", color: "#6c5c85" },
  posRow: {
    marginTop: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  pos: { fontSize: 13.5, lineHeight: 19, color: colors.slate600 },
  pages: {
    borderRadius: 10,
    backgroundColor: colors.sageSoft,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  pagesText: { fontSize: 12, fontWeight: "700", color: colors.sageDark },
  thoughts: {
    fontSize: 15,
    lineHeight: 25,
    color: "#334155",
    borderLeftWidth: 2,
    borderLeftColor: colors.lilacMist,
    paddingLeft: 14,
  },
  more: {
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.sageDark,
    textDecorationLine: "underline",
  },
  actions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 4,
    marginTop: 10,
  },
  action: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: 10,
    justifyContent: "center",
  },
  actionText: { fontSize: 13.5, fontWeight: "600", color: colors.slate500 },
}));
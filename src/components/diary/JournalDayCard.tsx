// src/components/diary/JournalDayCard.tsx
// A day you wrote journal notes but didn't log a session. It already counts towards
// your streak and pages; adding reading time turns it into a session.

import { colors, fonts, themedStyles } from "@/constants/archive";
import { locationLabel, type JournalDay } from "@/lib/diary";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import BookThumb from "./BookThumb";

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export default function JournalDayCard({
  day,
  onAddTime,
}: {
  day: JournalDay;
  onAddTime: (d: JournalDay) => void;
}) {
  const reached = locationLabel(day.last_chapter, day.end_page);
  const from =
    day.start_page != null &&
    day.end_page != null &&
    day.end_page > day.start_page
      ? `Page ${day.start_page}`
      : "";
  const openBook = () =>
    router.push({ pathname: "/book/[id]", params: { id: day.book_id } });

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <Pressable
          onPress={openBook}
          accessibilityRole="link"
          accessibilityLabel={`Open ${day.book_title}`}
        >
          <BookThumb
            title={day.book_title}
            coverUrl={day.cover_url}
            customCoverPath={day.custom_cover_path}
          />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={styles.titleRow}>
            <Pressable onPress={openBook} style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.title} numberOfLines={2}>
                {day.book_title}
              </Text>
              {!!day.book_author && (
                <Text style={styles.author} numberOfLines={1}>
                  {day.book_author}
                </Text>
              )}
            </Pressable>
            <View style={styles.notes}>
              <Text style={styles.notesText} maxFontSizeMultiplier={1.2}>
                ✎ {day.notes} {day.notes === 1 ? "note" : "notes"}
              </Text>
            </View>
          </View>
          <View style={styles.posRow}>
            {!!reached && (
              <Text style={styles.pos}>
                {from
                  ? `${from} to ${lower(reached)}`
                  : `Reached ${lower(reached)}`}
              </Text>
            )}
            {day.pages > 0 && (
              <View style={styles.pages}>
                <Text style={styles.pagesText}>
                  {day.pages} {day.pages === 1 ? "page" : "pages"}
                </Text>
              </View>
            )}
          </View>
        </View>
      </View>

      <Text style={styles.explain}>
        Counted from your journal. Add how long you read to include it in your
        daily goal.
      </Text>
      <View style={styles.actions}>
        <Pressable
          onPress={() => onAddTime(day)}
          style={({ pressed }) => [styles.addBtn, pressed && { opacity: 0.8 }]}
          accessibilityRole="button"
        >
          <Text style={styles.addText}>Add reading time</Text>
        </Pressable>
        <Pressable onPress={openBook} hitSlop={8}>
          <Text style={styles.link}>Open journal</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: {
    borderRadius: 22,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(154,134,185,0.4)",
    backgroundColor: colors.lilacSoft,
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
  notes: {
    borderRadius: 12,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(154,134,185,0.2)",
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  notesText: { fontSize: 12, fontWeight: "600", color: "#6c5c85" },
  posRow: {
    marginTop: 10,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
  },
  pos: { fontSize: 13.5, color: colors.slate600 },
  pages: {
    borderRadius: 10,
    backgroundColor: colors.sageSoft,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  pagesText: { fontSize: 12, fontWeight: "700", color: colors.sageDark },
  explain: {
    marginTop: 12,
    fontSize: 13,
    lineHeight: 19,
    color: colors.slate500,
  },
  actions: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 14,
  },
  addBtn: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.sage,
    backgroundColor: "#fff",
    justifyContent: "center",
  },
  addText: { fontSize: 13.5, fontWeight: "600", color: colors.sageDark },
  link: {
    fontSize: 13.5,
    fontWeight: "600",
    color: colors.sageDark,
    textDecorationLine: "underline",
  },
}));
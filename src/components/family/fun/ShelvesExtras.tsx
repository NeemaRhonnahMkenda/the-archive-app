// src/components/family/fun/ShelvesExtras.tsx
// Above the shared shelves: the family stats card (books owned, pages this year,
// most-read author, favourite mood, busiest reading day) and the overlap finder
// (copies more than one person owns, and books everyone has read).

import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import Avatar from "@/components/family/Avatar";
import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import type { FamilyBook, MemberMeta } from "@/lib/family";
import { familyStats, loadOverview, moodWord, overlaps, type Overview } from "@/lib/familyFun";
import { CardHead, Chip, Empty, FunCard, MiniCover } from "./ui";

export default function ShelvesExtras({
  books,
  memberIds,
  metaFor,
  onOpen,
  refreshKey,
}: {
  books: FamilyBook[];
  memberIds: string[];
  metaFor: (id: string) => MemberMeta;
  onOpen: (book: FamilyBook) => void;
  refreshKey: number;
}) {
  const [ov, setOv] = useState<Overview | null>(null);
  const [tab, setTab] = useState<"dupes" | "all">("dupes");

  useEffect(() => {
    loadOverview().then(setOv).catch(() => setOv(null));
  }, [refreshKey]);

  const stats = useMemo(() => familyStats(books, ov), [books, ov]);
  const { duplicates, everyoneRead } = useMemo(() => overlaps(books, memberIds), [books, memberIds]);
  const year = new Date().getFullYear();
  const list = tab === "dupes" ? duplicates : everyoneRead;

  const tiles: [string, string][] = [
    [stats.books.toLocaleString(), "books owned"],
    [stats.pagesYear.toLocaleString(), `pages read in ${year}`],
    [String(stats.finishedYear), `finished in ${year}`],
    [`${stats.hoursYear}`, `hours in ${year}`],
  ];

  return (
    <View style={{ marginBottom: 22 }}>
      <FunCard tone="navy">
        <CardHead icon="chart" title="Family stats" sub="Everyone's shelves added up" light />
        <View style={styles.tiles}>
          {tiles.map(([v, l]) => (
            <View key={l} style={styles.tile}>
              <Text style={styles.tileValue}>{v}</Text>
              <Text style={styles.tileLabel}>{l}</Text>
            </View>
          ))}
        </View>
        <View style={{ gap: 8, marginTop: 12 }}>
          <Fact label="Most-read author" value={stats.topAuthor ? `${stats.topAuthor.name} (${stats.topAuthor.count})` : "Finish a few books to see"} />
          <Fact label="Favourite mood" value={stats.topMood ? moodWord(stats.topMood.mood) : "Tag moods on your books"} />
          <Fact label="Busiest reading day" value={stats.busiestDay ?? "Log some reading to see"} />
        </View>
      </FunCard>

      <FunCard>
        <CardHead icon="layers" title="Overlap finder" sub="Spot double copies before anyone buys a third" />
        <View style={{ flexDirection: "row", gap: 8, marginTop: 12 }}>
          <Chip label={`Owned twice  ${duplicates.length}`} active={tab === "dupes"} onPress={() => setTab("dupes")} />
          <Chip label={`Everyone's read  ${everyoneRead.length}`} active={tab === "all"} onPress={() => setTab("all")} />
        </View>
        {list.length === 0 ? (
          <Empty
            text={
              tab === "dupes"
                ? "No double copies. Nicely shared!"
                : memberIds.length < 2
                  ? "Invite someone to see books you've all read."
                  : "No book has been finished by everyone yet. A book club could fix that!"
            }
          />
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingTop: 12 }}>
            {list.slice(0, 30).map((g) => (
              <Pressable key={g.key} onPress={() => onOpen(g.books[0])} style={styles.item} accessibilityRole="button">
                <MiniCover book={g.books[0]} width={84} />
                <Text style={styles.itemTitle} numberOfLines={2}>
                  {g.books[0].title}
                </Text>
                <View style={styles.owners}>
                  {g.owners.map((o, i) => (
                    <View key={o} style={{ marginLeft: i ? -6 : 0 }}>
                      <Avatar name={metaFor(o).name} color={tc(metaFor(o).color)} imageUrl={metaFor(o).avatarUrl} size="sm" ring />
                    </View>
                  ))}
                </View>
              </Pressable>
            ))}
          </ScrollView>
        )}
      </FunCard>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  tile: { width: "48%", flexGrow: 1, padding: 12, borderRadius: 16, backgroundColor: "rgba(255,255,255,0.08)" },
  tileValue: { fontFamily: fonts.serif, fontSize: 24, color: colors.cream },
  tileLabel: { marginTop: 2, fontSize: 12, color: "rgba(253,250,243,0.7)" },
  fact: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  factLabel: { fontSize: 13, color: "rgba(253,250,243,0.7)" },
  factValue: { flexShrink: 1, fontSize: 13.5, fontWeight: "700", color: colors.goldLight, textAlign: "right" },
  item: { width: 92 },
  itemTitle: { marginTop: 6, fontFamily: fonts.serif, fontSize: 13, lineHeight: 16, color: colors.navy, minHeight: 32 },
  owners: { flexDirection: "row", marginTop: 4 },
}));
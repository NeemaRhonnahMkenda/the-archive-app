// src/components/library/LibraryStatsCard.tsx
// The navy "at a glance" card: total books, how long you've been reading,
// a bar showing how your shelves split, and two small facts.

import { bg, colors, fonts, themedStyles } from "@/constants/archive";
import {
  STATUS_META,
  STATUS_ORDER,
  type BookStatus,
  type LibraryStats,
} from "@/lib/library";
import { Text, View } from "react-native";

const plural = (n: number, word: string) =>
  `${n.toLocaleString()} ${n === 1 ? word : `${word}s`}`;

export default function LibraryStatsCard({ stats }: { stats: LibraryStats }) {
  const year = new Date().getFullYear();
  const since = stats.readingSince;
  // Stacked spines at ~3 cm each, a friendly way to picture the pages
  const stackMetres = (stats.total * 0.03).toFixed(1);

  return (
    <View style={styles.card}>
      <View style={styles.glow} pointerEvents="none" />

      <View style={styles.topRow}>
        <View>
          <Text style={styles.big}>{stats.total.toLocaleString()}</Text>
          <Text style={styles.bigLabel}>
            {stats.total === 1
              ? "book in your library"
              : "books in your library"}
          </Text>
        </View>
        {since && (
          <View style={styles.since}>
            <Text style={styles.sinceLabel}>
              {since.basis === "finished"
                ? "Reading since"
                : "Collecting since"}
            </Text>
            <Text style={styles.sinceYear}>{since.year}</Text>
          </View>
        )}
      </View>

      {/* How the shelves split */}
      {stats.total > 0 && (
        <View style={styles.bar}>
          {STATUS_ORDER.filter((s) => stats.counts[s] > 0).map((s) => (
            <View
              key={s}
              style={{
                flex: stats.counts[s],
                backgroundColor: bg(
                  s === "finished" ? colors.cream : STATUS_META[s].dot,
                ),
              }}
            />
          ))}
        </View>
      )}

      {/* What the colours mean */}
      <View style={styles.legend}>
        {STATUS_ORDER.map((s: BookStatus) => (
          <View
            key={s}
            style={styles.legendItem}
            accessibilityLabel={`${STATUS_META[s].label}: ${stats.counts[s]}`}
          >
            <View
              style={[
                styles.legendDot,
                {
                  backgroundColor: bg(
                    s === "finished" ? colors.cream : STATUS_META[s].dot,
                  ),
                },
              ]}
            />
            <Text style={styles.legendText}>
              {STATUS_META[s].short}{" "}
              <Text style={styles.legendCount}>{stats.counts[s]}</Text>
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.facts}>
        <View style={styles.fact}>
          <Text style={styles.factValue}>{stats.finishedThisYear}</Text>
          <Text style={styles.factLabel}>finished in {year}</Text>
        </View>
        <View style={styles.factDivider} />
        <View style={styles.fact}>
          <Text style={styles.factValue} numberOfLines={1}>
            {stats.topAuthor ? stats.topAuthor.name : `${stackMetres} m`}
          </Text>
          <Text style={styles.factLabel}>
            {stats.topAuthor
              ? `most-collected author, ${plural(stats.topAuthor.count, "book")}`
              : "tall, if you stacked them"}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: {
    borderRadius: 26,
    backgroundColor: colors.navy,
    padding: 20,
    overflow: "hidden",
  },
  glow: {
    position: "absolute",
    right: -70,
    top: -70,
    width: 190,
    height: 190,
    borderRadius: 95,
    backgroundColor: "rgba(122,148,124,0.14)",
  },

  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  big: {
    fontFamily: fonts.serif,
    fontSize: 46,
    lineHeight: 50,
    color: colors.cream,
  },
  bigLabel: { fontSize: 13, color: "rgba(253,250,243,0.65)" },
  since: { alignItems: "flex-end" },
  sinceLabel: { fontSize: 11, color: "rgba(253,250,243,0.55)" },
  sinceYear: { fontFamily: fonts.serif, fontSize: 22, color: colors.goldLight },

  bar: {
    flexDirection: "row",
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    gap: 2,
    marginTop: 18,
  },

  legend: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 12 },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.07)",
  },
  legendDot: { width: 7, height: 7, borderRadius: 4 },
  legendText: { fontSize: 12, color: "rgba(253,250,243,0.8)" },
  legendCount: { fontWeight: "700", color: colors.cream },

  facts: {
    flexDirection: "row",
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(255,255,255,0.1)",
  },
  fact: { flex: 1 },
  factDivider: {
    width: 1,
    backgroundColor: "rgba(255,255,255,0.1)",
    marginHorizontal: 14,
  },
  factValue: { fontFamily: fonts.serif, fontSize: 18, color: colors.cream },
  factLabel: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 15,
    color: "rgba(253,250,243,0.55)",
  },
}));
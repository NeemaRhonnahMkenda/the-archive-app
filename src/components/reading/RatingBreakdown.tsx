// src/components/reading/RatingBreakdown.tsx
// Your average rating as a headline score, how your ratings spread across
// 1 to 5 stars, and what that says about you as a reader.
// Quarter ratings count under their whole star (4.25, 4.5 and 4.75 sit in the 4★ row).

import { Stars } from "@/components/book/Stars";
import {
  colors,
  fonts,
  tc,
  bg as themeBg,
  themedStyles,
} from "@/constants/archive";
import { Text, View } from "react-native";
import GrowBar from "./GrowBar";
import { ui } from "./ui";

const LABELS = [
  "It wasn't for me",
  "It was okay",
  "I liked it",
  "I really liked it",
  "A new favourite",
];

function raterType(avg: number) {
  if (avg >= 4.25)
    return {
      title: "Generous reader",
      line: "You love most of what you pick up.",
    };
  if (avg >= 3.6)
    return {
      title: "Warm but fair",
      line: "Most books win you over, a few don't.",
    };
  if (avg >= 2.75)
    return {
      title: "Tough crowd",
      line: "A book has to earn its stars with you.",
    };
  return { title: "Hard to impress", line: "Only the best get through." };
}

export default function RatingBreakdown({
  dist,
  avg,
}: {
  dist: number[];
  avg: number | null;
}) {
  const total = dist.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...dist);
  const topStar = dist.indexOf(Math.max(...dist)) + 1;
  const fourPlus = total ? Math.round(((dist[3] + dist[4]) / total) * 100) : 0;
  const favourites = dist[4];
  const hasRatings = total > 0 && avg != null;
  const type = hasRatings ? raterType(avg) : null;

  return (
    <View style={ui.card}>
      <View style={styles.head}>
        <View>
          <Text style={ui.eyebrow}>Ratings</Text>
          <Text style={ui.cardTitle}>How you rate</Text>
        </View>
        {hasRatings && (
          <Text style={ui.small}>
            From {total} rated {total === 1 ? "book" : "books"}
          </Text>
        )}
      </View>

      {!hasRatings ? (
        <View style={[ui.dashed, { marginTop: 16 }]}>
          <Stars value={0} size={22} />
          <Text style={styles.emptyTitle}>No ratings yet</Text>
          <Text style={[ui.muted, { textAlign: "center", marginTop: 4 }]}>
            Rate a book when you finish it and you&apos;ll see how your ratings
            stack up here.
          </Text>
        </View>
      ) : (
        <>
          {/* Headline score */}
          <View style={styles.score}>
            <View>
              <View
                style={{ flexDirection: "row", alignItems: "baseline", gap: 4 }}
              >
                <Text style={styles.avg} maxFontSizeMultiplier={1.2}>
                  {String(Number(avg!.toFixed(2)))}
                </Text>
                <Text style={styles.outOf}>/5</Text>
              </View>
              <View style={{ marginTop: 6 }}>
                <Stars value={Math.round(avg! * 4) / 4} size={15} />
              </View>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.typeTitle}>{type!.title}</Text>
              <Text style={styles.typeLine}>{type!.line}</Text>
            </View>
          </View>

          {/* Distribution */}
          <View style={{ marginTop: 16, gap: 12 }}>
            {[5, 4, 3, 2, 1].map((star) => {
              const count = dist[star - 1];
              const pct = Math.round((count / total) * 100);
              const width = count ? Math.max(4, (count / max) * 100) : 0;
              const isTop = star === topStar && count > 0;
              return (
                <View
                  key={star}
                  style={styles.distRow}
                  accessible
                  accessibilityLabel={`${star} stars, ${LABELS[star - 1]}: ${count} ${count === 1 ? "book" : "books"}`}
                >
                  <Text style={styles.star}>
                    {star}
                    <Text style={{ color: tc("#c5a24a") }}>★</Text>
                  </Text>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.distLabel} numberOfLines={1}>
                      {LABELS[star - 1]}
                    </Text>
                    <GrowBar
                      percent={width}
                      color={tc(isTop ? colors.gold : "rgba(198,154,61,0.4)")}
                      height={9}
                    />
                  </View>
                  <View style={styles.countCol}>
                    <Text
                      style={[
                        styles.count,
                        !count && { color: tc("#cbd5e1"), fontWeight: "400" },
                      ]}
                    >
                      {count}
                    </Text>
                    <Text style={styles.pct}>{pct}%</Text>
                  </View>
                </View>
              );
            })}
          </View>

          {/* Takeaways */}
          <View style={styles.takeaways}>
            <Takeaway
              bg="rgba(15,23,42,0.035)"
              ink={colors.navy}
              label="You most often give"
              value={`${topStar}★ · ${LABELS[topStar - 1]}`}
            />
            <Takeaway
              bg={colors.sageSoft}
              ink={colors.sageDark}
              label="Books you enjoyed"
              value={`${fourPlus}% rated 4★ or more`}
            />
            <Takeaway
              bg={colors.lilacSoft}
              ink="#6c5c85"
              label="New favourites"
              value={
                favourites
                  ? `${favourites} ${favourites === 1 ? "book" : "books"} got 5★`
                  : "None at 5★ yet"
              }
            />
          </View>
          <Text style={[ui.small, { marginTop: 10 }]}>
            Half and quarter stars count under their whole star, so a 4.5 sits
            in the 4★ row.
          </Text>
        </>
      )}
    </View>
  );
}

function Takeaway({
  bg,
  ink,
  label,
  value,
}: {
  bg: string;
  ink: string;
  label: string;
  value: string;
}) {
  return (
    <View style={[styles.takeaway, { backgroundColor: themeBg(bg) }]}>
      <Text style={[styles.takeLabel, { color: tc(ink), opacity: 0.75 }]}>
        {label}
      </Text>
      <Text style={[styles.takeValue, { color: tc(ink) }]}>{value}</Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  head: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-end",
    justifyContent: "space-between",
    columnGap: 12,
    rowGap: 4,
  },
  emptyTitle: {
    marginTop: 10,
    fontFamily: fonts.serif,
    fontSize: 18,
    color: colors.navy,
  },
  score: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    borderRadius: 18,
    padding: 16,
    backgroundColor: "#fbf3df",
    borderWidth: 1,
    borderColor: "rgba(198,154,61,0.2)",
  },
  avg: {
    fontFamily: fonts.serif,
    fontSize: 46,
    lineHeight: 52,
    color: colors.navy,
  },
  outOf: { fontSize: 15, color: colors.slate400 },
  typeTitle: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: "#a47a25",
  },
  typeLine: {
    marginTop: 3,
    fontSize: 14,
    lineHeight: 20,
    color: colors.slate600,
  },
  distRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  star: { width: 32, fontSize: 14, fontWeight: "700", color: colors.navy },
  distLabel: { fontSize: 11, color: colors.slate400, marginBottom: 4 },
  countCol: { width: 42, alignItems: "flex-end" },
  count: { fontSize: 13, fontWeight: "700", color: colors.navy },
  pct: { fontSize: 10, color: colors.slate400 },
  takeaways: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.06)",
    gap: 8,
  },
  takeaway: { borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  takeLabel: { fontSize: 11 },
  takeValue: { marginTop: 2, fontSize: 14, fontWeight: "600" },
}));
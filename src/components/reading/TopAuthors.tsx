// src/components/reading/TopAuthors.tsx
// Authors you've finished more than one book by: your most-read author up top,
// the rest ranked below, and a summary with how those books split between them.

import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import GrowBar from "./GrowBar";

function initials(name: string) {
  const parts = name
    .replace(/[^\p{L}\s'-]/gu, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return "?";
  return (
    parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")
  ).toUpperCase();
}

const SHARE = [
  colors.gold,
  colors.sage,
  colors.lilac,
  "rgba(169,191,170,0.7)",
  "rgba(232,200,115,0.6)",
];
const books = (n: number) => `${n} ${n === 1 ? "book" : "books"}`;
const CREAM_60 = "rgba(253,250,243,0.6)";

export default function TopAuthors({
  authors,
}: {
  authors: { author: string; count: number }[];
}) {
  const max = Math.max(1, ...authors.map((a) => a.count));
  const [top, ...rest] = authors;
  const tiedTop = authors.filter((a) => a.count === top?.count).length > 1;
  const totalBooks = authors.reduce((n, a) => n + a.count, 0);

  return (
    <View style={styles.card}>
      {/* Soft glow in the corner */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <RadialGradient id="ta-glow" cx="95%" cy="0%" r="55%">
              <Stop offset="0" stopColor={colors.sage} stopOpacity={0.35} />
              <Stop offset="1" stopColor={colors.sage} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx="95%" cy="0%" r="70%" fill="url(#ta-glow)" />
        </Svg>
      </View>

      <Text style={styles.eyebrow}>Favourites</Text>
      <Text style={styles.title}>Authors you return to</Text>

      {!top ? (
        <View style={styles.empty}>
          <View style={{ flexDirection: "row" }}>
            {[colors.gold, colors.sage, colors.lilac].map((c, i) => (
              <View
                key={c}
                style={[
                  styles.emptyDot,
                  { backgroundColor: bg(c), marginLeft: i ? -8 : 0 },
                ]}
              />
            ))}
          </View>
          <Text style={styles.emptyTitle}>No repeat authors yet</Text>
          <Text style={styles.emptyText}>
            Finish two books by the same author and they&apos;ll show up here.
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.topCard}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText} maxFontSizeMultiplier={1}>
                {initials(top.author)}
              </Text>
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={styles.topLabel}>
                {tiedTop ? "Tied for most read" : "Most read"}
              </Text>
              <Text style={styles.topName} numberOfLines={2}>
                {top.author}
              </Text>
              <Text style={styles.sub}>{books(top.count)} finished</Text>
            </View>
          </View>

          {rest.length > 0 ? (
            <View style={{ marginTop: 10 }}>
              {rest.map((a, i) => (
                <View
                  key={a.author}
                  style={[styles.row, i > 0 && styles.rowRule]}
                >
                  <View style={styles.rank}>
                    <Text style={styles.rankText}>{i + 2}</Text>
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                    <Text style={styles.name} numberOfLines={2}>
                      {a.author}
                    </Text>
                    <GrowBar
                      percent={(a.count / max) * 100}
                      color={tc(colors.sage)}
                      height={4}
                      track="rgba(255,255,255,0.1)"
                    />
                  </View>
                  <Text style={styles.count}>{books(a.count)}</Text>
                </View>
              ))}
            </View>
          ) : (
            <Text
              style={[
                styles.sub,
                { marginTop: 14, fontSize: 14, lineHeight: 21 },
              ]}
            >
              Finish two books by another author and they&apos;ll join the list.
            </Text>
          )}

          <View style={styles.summary}>
            <View
              style={{
                flexDirection: "row",
                alignItems: "baseline",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <Text style={[styles.sub, { flex: 1 }]}>
                {authors.length === 1
                  ? "Books by your repeat author"
                  : `Books by your ${authors.length} repeat authors`}
              </Text>
              <Text style={styles.total}>{totalBooks}</Text>
            </View>
            {authors.length > 1 && (
              <>
                <View style={styles.share}>
                  {authors.slice(0, SHARE.length).map((a, i) => (
                    <View
                      key={a.author}
                      style={{
                        flexGrow: a.count,
                        backgroundColor: bg(SHARE[i]),
                      }}
                    />
                  ))}
                  {authors.length > SHARE.length && (
                    <View
                      style={{
                        flexGrow: authors
                          .slice(SHARE.length)
                          .reduce((n, a) => n + a.count, 0),
                        backgroundColor: bg("rgba(255,255,255,0.2)"),
                      }}
                    />
                  )}
                </View>
                <Text style={[styles.sub, { marginTop: 8, fontSize: 11 }]}>
                  {top.author} makes up{" "}
                  {Math.round((top.count / totalBooks) * 100)}% of them.
                </Text>
              </>
            )}
          </View>
        </>
      )}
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
  eyebrow: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1.8,
    textTransform: "uppercase",
    color: "#a9bfaa",
  },
  title: {
    marginTop: 4,
    fontFamily: fonts.serif,
    fontSize: 22,
    lineHeight: 29,
    color: colors.cream,
  },
  empty: {
    marginTop: 16,
    alignItems: "center",
    borderRadius: 18,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(255,255,255,0.15)",
    paddingVertical: 24,
    paddingHorizontal: 18,
  },
  emptyDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: colors.navy,
    opacity: 0.8,
  },
  emptyTitle: {
    marginTop: 10,
    fontFamily: fonts.serif,
    fontSize: 18,
    color: colors.cream,
  },
  emptyText: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 21,
    color: CREAM_60,
    textAlign: "center",
  },
  topCard: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    borderRadius: 18,
    padding: 14,
    backgroundColor: "rgba(198,154,61,0.16)",
    borderWidth: 1,
    borderColor: "rgba(198,154,61,0.28)",
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.gold,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontFamily: fonts.serif, fontSize: 19, color: colors.navy },
  topLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors.goldLight,
  },
  topName: {
    marginTop: 2,
    fontFamily: fonts.serif,
    fontSize: 19,
    lineHeight: 25,
    color: colors.cream,
  },
  sub: { fontSize: 12, lineHeight: 17, color: CREAM_60 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 11,
  },
  rowRule: { borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.07)" },
  rank: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  rankText: {
    fontFamily: fonts.serif,
    fontSize: 12,
    color: "rgba(253,250,243,0.7)",
  },
  name: { fontSize: 15, lineHeight: 20, color: colors.cream },
  count: { fontSize: 12, color: "rgba(253,250,243,0.7)" },
  summary: {
    marginTop: 16,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.06)",
    padding: 14,
  },
  total: { fontFamily: fonts.serif, fontSize: 24, color: colors.cream },
  share: {
    marginTop: 12,
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    flexDirection: "row",
    gap: 2,
  },
}));
// src/components/reading/FinishedByYear.tsx
// One card for everything you've finished: a timeline of books per year
// (only years with books in them) and how many of those you've reviewed.
// Tap a year to filter the Finished shelf; tap it again to clear.

import BookCover from "@/components/library/BookCover";
import {
  colors,
  fonts,
  tc,
  bg as themeBg,
  themedStyles,
} from "@/constants/archive";
import type { ShelfBook, YearCount } from "@/lib/shelf";
import { useEffect, useRef } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle } from "react-native-svg";
import { openBook } from "./ShelfBookItem";
import { ui } from "./ui";

export type YearFilter = number | "unknown" | null;
export interface ReviewSummary {
  finished: number;
  reviewed: number;
  written: number;
  unreviewed: ShelfBook[];
}

const COVER_SLOTS = 6;
const books = (n: number) => `${n} ${n === 1 ? "book" : "books"}`;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

// ============================================================
// Reviews ring
// ============================================================

function Ring({ value, size = 104 }: { value: number; size?: number }) {
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(value / 100, { duration: 900 });
  }, [value, p]);
  const props = useAnimatedProps(() => ({
    strokeDashoffset: c * (1 - p.value),
  }));

  return (
    <Svg
      width={size}
      height={size}
      style={{ transform: [{ rotate: "-90deg" }] }}
    >
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={tc("rgba(15,23,42,0.07)")}
        strokeWidth={stroke}
      />
      <AnimatedCircle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={tc(colors.sage)}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${c} ${c}`}
        animatedProps={props}
      />
    </Svg>
  );
}

function Reviews({ finished, reviewed, written, unreviewed }: ReviewSummary) {
  const pct = finished ? Math.round((reviewed / finished) * 100) : 0;
  const waiting = Math.max(0, finished - reviewed);
  const shown = unreviewed.slice(
    0,
    waiting > COVER_SLOTS ? COVER_SLOTS - 1 : COVER_SLOTS,
  );

  return (
    <View>
      <Text style={ui.eyebrow}>Reviews</Text>
      <Text style={[ui.muted, { marginTop: 4 }]}>
        How many of those you&apos;ve shared your thoughts on.
      </Text>

      <View style={styles.ringRow}>
        <View>
          <Ring value={pct} />
          <View
            style={[
              StyleSheet.absoluteFill,
              { alignItems: "center", justifyContent: "center" },
            ]}
          >
            <Text style={styles.ringPct} maxFontSizeMultiplier={1.1}>
              {pct}%
            </Text>
            <Text style={styles.ringLabel} maxFontSizeMultiplier={1.1}>
              reviewed
            </Text>
          </View>
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 10 }}>
          {[
            { label: "Finished", value: finished, dot: "rgba(15,23,42,0.15)" },
            { label: "Reviewed", value: reviewed, dot: colors.sage },
            { label: "Written reviews", value: written, dot: colors.gold },
          ].map((row) => (
            <View key={row.label} style={styles.legendRow}>
              <View
                style={[
                  styles.legendDot,
                  { backgroundColor: themeBg(row.dot) },
                ]}
              />
              <Text style={styles.legendLabel} numberOfLines={1}>
                {row.label}
              </Text>
              <Text style={styles.legendValue}>{row.value}</Text>
            </View>
          ))}
        </View>
      </View>

      {waiting > 0 ? (
        <View style={styles.waiting}>
          <Text style={styles.waitingText}>
            <Text style={{ fontWeight: "700", color: tc("#6c5c85") }}>
              {waiting}
            </Text>{" "}
            {waiting === 1 ? "book is" : "books are"} waiting for your review
          </Text>
          <View style={styles.covers}>
            {shown.map((book) => (
              <Pressable
                key={book.id}
                onPress={() => openBook(book.id)}
                style={({ pressed }) => [
                  styles.mini,
                  pressed && { opacity: 0.7 },
                ]}
                accessibilityRole="link"
                accessibilityLabel={`Review ${book.title}`}
              >
                <BookCover
                  sources={book.covers}
                  title={book.title}
                  author={null}
                  tiny
                />
              </Pressable>
            ))}
            {waiting > COVER_SLOTS && (
              <View style={[styles.mini, styles.more]}>
                <Text style={styles.moreText}>
                  +{waiting - (COVER_SLOTS - 1)}
                </Text>
              </View>
            )}
            {/* Keep the six slots the same size when there are fewer books */}
            {Array.from(
              {
                length: Math.max(
                  0,
                  COVER_SLOTS - shown.length - (waiting > COVER_SLOTS ? 1 : 0),
                ),
              },
              (_, i) => (
                <View key={`pad-${i}`} style={[styles.mini, { opacity: 0 }]} />
              ),
            )}
          </View>
        </View>
      ) : (
        <View style={styles.caughtUp}>
          <View style={styles.check}>
            <Text style={{ color: tc("#fff"), fontSize: 15 }}>✓</Text>
          </View>
          <Text style={styles.caughtTitle}>All caught up</Text>
          <Text
            style={{
              fontSize: 13,
              color: tc(colors.sageDark),
              textAlign: "center",
            }}
          >
            Every book you&apos;ve finished has a review.
          </Text>
        </View>
      )}
    </View>
  );
}

// ============================================================
// One column of the timeline
// ============================================================

function Column({
  label,
  count,
  max,
  color,
  active,
  dimmed,
  strong,
  italic,
  onPress,
  a11y,
}: {
  label: string;
  count: number;
  max: number;
  color: string;
  active: boolean;
  dimmed: boolean;
  strong: boolean;
  italic: boolean;
  onPress: () => void;
  a11y: string;
}) {
  const h = useSharedValue(0);
  useEffect(() => {
    h.value = withTiming(Math.max(6, (count / max) * 100), { duration: 700 });
  }, [count, max, h]);
  const bar = useAnimatedStyle(() => ({ height: `${h.value}%` }));

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.col,
        active && { backgroundColor: themeBg(colors.sageSoft) },
      ]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={a11y}
    >
      <View style={styles.colBody}>
        <Text
          style={[styles.colCount, dimmed && { color: tc(colors.slate400) }]}
          maxFontSizeMultiplier={1.1}
        >
          {count}
        </Text>
        <View style={styles.barArea}>
          <Animated.View
            style={[styles.bar, { backgroundColor: themeBg(color) }, bar]}
          />
        </View>
      </View>
      <Text
        style={[
          styles.colLabel,
          strong && { fontWeight: "700", color: tc(colors.navy) },
          italic && { fontStyle: "italic", color: tc(colors.slate400) },
        ]}
        numberOfLines={1}
        maxFontSizeMultiplier={1.1}
      >
        {label}
      </Text>
    </Pressable>
  );
}

// ============================================================
// Card
// ============================================================

export default function FinishedByYear({
  data,
  selected,
  onSelect,
  currentYear,
  reviews,
}: {
  data: YearCount[];
  selected: YearFilter;
  onSelect: (y: YearFilter) => void;
  currentYear: number;
  reviews: ReviewSummary;
}) {
  const dated = data
    .filter(
      (d): d is { year: number; count: number } =>
        d.year !== null && d.count > 0,
    )
    .sort((a, b) => a.year - b.year);
  const undated = data.find((d) => d.year === null)?.count ?? 0;
  const columns = [
    ...dated.map((d) => ({
      key: d.year as YearFilter,
      label: String(d.year),
      count: d.count,
    })),
    ...(undated
      ? [{ key: "unknown" as YearFilter, label: "No date", count: undated }]
      : []),
  ];

  const max = Math.max(1, ...columns.map((c) => c.count));
  const best = dated.length
    ? dated.reduce((a, b) => (b.count > a.count ? b : a))
    : null;
  const thisYear = dated.find((d) => d.year === currentYear)?.count ?? 0;
  const totalDated = dated.reduce((n, d) => n + d.count, 0);
  const perYear = dated.length ? totalDated / dated.length : 0;
  const selectedLabel =
    selected === null
      ? null
      : selected === "unknown"
        ? "books with no finish date"
        : `books finished in ${selected}`;
  const nothingFinished = reviews.finished === 0 && columns.length === 0;

  // Start scrolled to the newest years
  const scroller = useRef<React.ComponentRef<typeof ScrollView>>(null);

  return (
    <View style={ui.card}>
      <View style={styles.head}>
        <View>
          <Text style={ui.eyebrow}>Year by year</Text>
          <Text style={ui.cardTitle}>Books finished</Text>
        </View>
        {reviews.finished > 0 && (
          <Text style={ui.small}>{books(reviews.finished)} in total</Text>
        )}
      </View>

      {nothingFinished ? (
        <View style={[ui.dashed, { marginTop: 16 }]}>
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-end",
              gap: 6,
              height: 40,
            }}
          >
            {[40, 70, 55, 100].map((h) => (
              <View
                key={h}
                style={{
                  width: 12,
                  height: `${h}%`,
                  borderTopLeftRadius: 4,
                  borderTopRightRadius: 4,
                  backgroundColor: themeBg("rgba(122,148,124,0.25)"),
                }}
              />
            ))}
          </View>
          <Text style={styles.emptyTitle}>Your timeline starts here</Text>
          <Text style={[ui.muted, { textAlign: "center", marginTop: 4 }]}>
            When you finish a book, add the month you finished it in its review.
            It&apos;ll appear on this timeline, and you&apos;ll see how many
            you&apos;ve reviewed.
          </Text>
        </View>
      ) : (
        <>
          {/* Three quick numbers */}
          <View style={styles.trio}>
            <Mini
              bg={colors.sageSoft}
              ink={colors.sageDark}
              label="This year"
              value={String(thisYear)}
              sub="so far"
            />
            <Mini
              bg="#fbf3df"
              ink="#8a6a22"
              label="Best year"
              value={best ? String(best.year) : "—"}
              sub={best ? books(best.count) : undefined}
            />
            <Mini
              bg={colors.lilacSoft}
              ink="#6c5c85"
              label="Per year"
              value={
                perYear
                  ? String(
                      perYear >= 10
                        ? Math.round(perYear)
                        : Math.round(perYear * 10) / 10,
                    )
                  : "—"
              }
              sub={perYear > 0 ? "books" : undefined}
            />
          </View>

          {columns.length === 0 ? (
            <View style={[ui.dashed, { marginTop: 16 }]}>
              <Text style={[ui.muted, { textAlign: "center" }]}>
                Add the month you finished each book in its review to build your
                timeline.
              </Text>
            </View>
          ) : (
            <ScrollView
              ref={scroller}
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ marginTop: 16, marginHorizontal: -4 }}
              contentContainerStyle={{
                flexGrow: 1,
                gap: 6,
                paddingHorizontal: 4,
              }}
              onContentSizeChange={() =>
                scroller.current?.scrollToEnd({ animated: false })
              }
            >
              {columns.map((col) => {
                const active = selected === col.key;
                const dimmed = selected !== null && !active;
                const isNow = col.key === currentYear;
                const isUnknown = col.key === "unknown";
                const isBest = best != null && col.key === best.year && !isNow;
                const color = isUnknown
                  ? colors.lilacMist
                  : active
                    ? colors.sageDark
                    : dimmed
                      ? "rgba(122,148,124,0.25)"
                      : isNow
                        ? colors.sage
                        : isBest
                          ? "rgba(198,154,61,0.8)"
                          : "rgba(122,148,124,0.45)";
                return (
                  <Column
                    key={String(col.key)}
                    label={
                      isUnknown
                        ? "No date"
                        : columns.length > 6
                          ? `’${col.label.slice(2)}`
                          : col.label
                    }
                    count={col.count}
                    max={max}
                    color={tc(color)}
                    active={active}
                    dimmed={dimmed}
                    strong={isNow || active}
                    italic={isUnknown}
                    onPress={() => onSelect(active ? null : col.key)}
                    a11y={`${col.label}: ${books(col.count)}${active ? ", showing on your shelf" : ""}`}
                  />
                );
              })}
            </ScrollView>
          )}

          {columns.length > 0 && (
            <View style={styles.legend}>
              {selectedLabel ? (
                <>
                  <Text
                    style={[
                      styles.legendText,
                      { color: tc(colors.sageDark), flex: 1 },
                    ]}
                  >
                    Showing{" "}
                    <Text style={{ fontWeight: "700" }}>{selectedLabel}</Text>{" "}
                    on your Finished shelf.
                  </Text>
                  <Pressable onPress={() => onSelect(null)} hitSlop={8}>
                    <Text
                      style={[
                        styles.legendText,
                        {
                          textDecorationLine: "underline",
                          color: tc(colors.slate500),
                        },
                      ]}
                    >
                      Show all years
                    </Text>
                  </Pressable>
                </>
              ) : (
                <>
                  <Text style={[styles.legendText, { flex: 1 }]}>
                    Tap a year to see those books on your Finished shelf.
                  </Text>
                  <View style={{ flexDirection: "row", gap: 10 }}>
                    {thisYear > 0 && (
                      <Key
                        color={tc(colors.sage)}
                        label={String(currentYear)}
                      />
                    )}
                    {best && best.year !== currentYear && (
                      <Key color={tc("rgba(198,154,61,0.8)")} label="Best" />
                    )}
                  </View>
                </>
              )}
            </View>
          )}

          <View style={styles.divider} />
          <Reviews {...reviews} />
        </>
      )}
    </View>
  );
}

function Mini({
  bg,
  ink,
  label,
  value,
  sub,
}: {
  bg: string;
  ink: string;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <View style={[styles.mini3, { backgroundColor: themeBg(bg) }]}>
      <Text
        style={{ fontSize: 11, color: tc(ink), opacity: 0.8 }}
        numberOfLines={1}
      >
        {label}
      </Text>
      <Text
        style={styles.miniValue}
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.2}
      >
        {value}
      </Text>
      {!!sub && (
        <Text
          style={{ fontSize: 11, color: tc(colors.slate500) }}
          numberOfLines={1}
        >
          {sub}
        </Text>
      )}
    </View>
  );
}

function Key({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
      <View
        style={{
          width: 9,
          height: 9,
          borderRadius: 2,
          backgroundColor: themeBg(color),
        }}
      />
      <Text style={styles.legendText}>{label}</Text>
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
  trio: { marginTop: 16, flexDirection: "row", gap: 8 },
  mini3: {
    flex: 1,
    minWidth: 0,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  miniValue: {
    marginTop: 2,
    fontFamily: fonts.serif,
    fontSize: 21,
    lineHeight: 27,
    color: colors.navy,
  },
  col: {
    flex: 1,
    minWidth: 46,
    borderRadius: 14,
    paddingTop: 4,
    paddingBottom: 6,
    alignItems: "center",
  },
  colBody: {
    height: 170,
    width: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
    paddingHorizontal: 6,
  },
  colCount: {
    fontSize: 12,
    fontWeight: "700",
    color: colors.navy,
    marginBottom: 4,
  },
  barArea: {
    height: 140,
    width: "100%",
    maxWidth: 48,
    justifyContent: "flex-end",
  },
  bar: {
    width: "100%",
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
  },
  colLabel: { marginTop: 8, fontSize: 11, color: colors.slate500 },
  legend: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.06)",
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    columnGap: 12,
    rowGap: 6,
  },
  legendText: { fontSize: 12, lineHeight: 17, color: colors.slate400 },
  divider: {
    height: 1,
    backgroundColor: "rgba(15,23,42,0.06)",
    marginVertical: 20,
  },
  ringRow: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
  },
  ringPct: {
    fontFamily: fonts.serif,
    fontSize: 26,
    lineHeight: 30,
    color: colors.navy,
  },
  ringLabel: { fontSize: 10.5, color: colors.slate400 },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { flex: 1, fontSize: 14, color: colors.slate600 },
  legendValue: { fontSize: 14, fontWeight: "700", color: colors.navy },
  waiting: {
    marginTop: 18,
    borderRadius: 18,
    backgroundColor: colors.lilacSoft,
    borderWidth: 1,
    borderColor: "rgba(154,134,185,0.15)",
    padding: 14,
  },
  waitingText: { fontSize: 14, lineHeight: 20, color: colors.slate600 },
  covers: { marginTop: 12, flexDirection: "row", gap: 7 },
  mini: {
    flex: 1,
    aspectRatio: 2 / 3,
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
  },
  more: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(154,134,185,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  moreText: { fontSize: 12, fontWeight: "700", color: "#6c5c85" },
  caughtUp: {
    marginTop: 18,
    borderRadius: 18,
    backgroundColor: colors.sageSoft,
    padding: 18,
    alignItems: "center",
  },
  check: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.sage,
    alignItems: "center",
    justifyContent: "center",
  },
  caughtTitle: {
    marginTop: 8,
    fontFamily: fonts.serif,
    fontSize: 18,
    color: colors.navy,
  },
}));
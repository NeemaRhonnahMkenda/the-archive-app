// src/components/reading/ReadingInsights.tsx
// "How you read": reading speed from your diary, how long books take you
// (quickest and slowest), and your reading habits. Same wording as the website.

import BookCover from "@/components/library/BookCover";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  formatDay,
  formatDuration,
  type BookPace,
  type ReadingInsights as Insights,
} from "@/lib/shelf";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Defs, RadialGradient, Stop } from "react-native-svg";
import GrowBar from "./GrowBar";
import { openBook } from "./ShelfBookItem";
import { plural, ui } from "./ui";

// ============================================================
// Friendly wording
// ============================================================

function half(n: number) {
  const r = Math.round(n * 2) / 2;
  const whole = Math.floor(r);
  return r % 1 ? `${whole || ""}½` : `${whole}`;
}

/** 3 -> "3 days", 16 -> "2 weeks", 105 -> "3½ months" */
function daysLabel(days: number) {
  const d = Math.max(1, Math.round(days));
  if (d < 14) return plural(d, "day");
  if (d < 60) return plural(Math.round(d / 7), "week");
  const months = d / 30.4;
  if (months < 18)
    return `${half(months)} ${months < 1.25 ? "month" : "months"}`;
  return `${half(d / 365)} years`;
}

function hoursLabel(hours: number) {
  if (hours < 1)
    return `About ${Math.max(5, Math.round((hours * 60) / 5) * 5)} minutes`;
  if (hours < 10)
    return `About ${half(hours)} ${hours < 1.25 ? "hour" : "hours"}`;
  return `About ${Math.round(hours)} hours`;
}

function pageEvery(pagesPerHour: number) {
  const minutes = 60 / pagesPerHour;
  if (minutes < 1)
    return `a page every ${Math.max(10, Math.round((minutes * 60) / 5) * 5)} seconds or so`;
  if (minutes < 1.25) return "about a page a minute";
  return `a page every ${half(minutes)} minutes or so`;
}

function fullDayLabel(books: number) {
  if (books >= 1.75) return `${half(books)} books`;
  if (books >= 0.95) return "A whole book";
  if (books >= 0.7) return "Most of a book";
  if (books >= 0.4) return "About half a book";
  if (books >= 0.2) return "About a quarter of a book";
  return "A few chapters";
}

function rhythmLabel(days: number) {
  if (days >= 25) return "Almost every day";
  if (days >= 15) return "Most days";
  if (days >= 8) return "A couple of times a week";
  if (days >= 1) return "Now and then";
  return "Nothing logged this month";
}

function Estimated() {
  return (
    <View style={styles.estimate}>
      <Text style={styles.estimateText} maxFontSizeMultiplier={1.1}>
        Estimate
      </Text>
    </View>
  );
}

// ============================================================
// Reading speed (navy card)
// ============================================================

function SpeedTile({
  label,
  value,
  sub,
  muted,
}: {
  label: string;
  value: string;
  sub: string;
  muted?: boolean;
}) {
  return (
    <View style={styles.speedTile}>
      <Text style={styles.speedTileLabel}>{label}</Text>
      <Text
        style={[
          styles.speedTileValue,
          muted && { color: tc("rgba(253,250,243,0.45)") },
        ]}
      >
        {value}
      </Text>
      <Text style={styles.speedTileSub}>{sub}</Text>
    </View>
  );
}

function NavyGlow() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="speed-glow" cx="0%" cy="0%" r="60%">
            <Stop offset="0" stopColor={colors.sage} stopOpacity={0.35} />
            <Stop offset="1" stopColor={colors.sage} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx="0%" cy="0%" r="80%" fill="url(#speed-glow)" />
      </Svg>
    </View>
  );
}

function SpeedCard({ insights }: { insights: Insights }) {
  const { speed } = insights;

  if (!speed) {
    return (
      <View style={styles.navy}>
        <NavyGlow />
        <Text style={styles.navyEyebrow}>Reading speed</Text>
        <Text style={styles.navyTitle}>How fast do you read?</Text>
        <Text style={styles.navyText}>
          Next time you log reading in your diary, add the page you started and
          stopped on. After a few sessions you&apos;ll see your speed here, and
          what it means for your reading.
        </Text>
        <View style={styles.tiles}>
          <SpeedTile
            muted
            label="One of your books"
            value="After a few sessions"
            sub="How many hours a typical book takes you"
          />
          <SpeedTile
            muted
            label="A free day to read"
            value="After a few sessions"
            sub="How far you'd get in 8 hours of reading"
          />
          <SpeedTile
            muted
            label="At your current pace"
            value="After a few sessions"
            sub="How often you'd finish a book"
          />
        </View>
      </View>
    );
  }

  const pph = Math.round(speed.pagesPerHour);
  const confidence = {
    low: "Early guess",
    medium: "Getting there",
    high: "Solid estimate",
  }[speed.confidence];
  const basis = `Based on ${plural(speed.sessions, "diary session")}${speed.recent ? " from the last 90 days" : ""}`;
  const daily = Math.round(insights.dailyMinutes);

  return (
    <View style={styles.navy}>
      <NavyGlow />
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
        }}
      >
        <Text style={styles.navyEyebrow}>Reading speed</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{confidence}</Text>
        </View>
      </View>
      <View
        style={{
          flexDirection: "row",
          alignItems: "baseline",
          gap: 10,
          marginTop: 10,
        }}
      >
        <Text style={styles.pph} maxFontSizeMultiplier={1.1}>
          {pph}
        </Text>
        <Text style={styles.pphUnit}>pages an hour</Text>
      </View>
      <Text style={[styles.navyText, { marginTop: 6 }]}>
        That&apos;s {pageEvery(speed.pagesPerHour)}.
      </Text>

      <View style={styles.tiles}>
        <SpeedTile
          label="One of your books"
          value={
            insights.hoursPerTypicalBook != null
              ? hoursLabel(insights.hoursPerTypicalBook)
              : "Not sure yet"
          }
          sub={`of reading for a typical ${insights.typicalPages}-page book`}
        />
        <SpeedTile
          label="A free day to read"
          value={
            insights.booksPerFullDay != null
              ? fullDayLabel(insights.booksPerFullDay)
              : "Not sure yet"
          }
          sub="if you read for 8 hours straight"
        />
        {insights.daysPerTypicalBook != null &&
        insights.booksPerYearAtPace != null ? (
          <SpeedTile
            label="At your current pace"
            value={`A book every ${daysLabel(insights.daysPerTypicalBook)}`}
            sub={`About ${plural(Math.max(1, Math.round(insights.booksPerYearAtPace)), "book")} a year, reading ${daily} min a day lately`}
          />
        ) : (
          <SpeedTile
            muted
            label="At your current pace"
            value="Not enough yet"
            sub="Log some reading this month to see how often you'd finish a book"
          />
        )}
      </View>
      <Text style={styles.basis}>
        {basis}. The more sessions you log with page numbers, the closer this
        gets.
      </Text>
    </View>
  );
}

// ============================================================
// How long books take
// ============================================================

function PaceBook({
  pace,
  label,
  tone,
}: {
  pace: BookPace;
  label: string;
  tone: "sage" | "clay";
}) {
  const sage = tone === "sage";
  return (
    <Pressable
      onPress={() => openBook(pace.book.id)}
      style={({ pressed }) => [
        styles.paceBook,
        { backgroundColor: bg(sage ? colors.sageSoft : "#f6ebe7") },
        pressed && { opacity: 0.8 },
      ]}
      accessibilityRole="link"
    >
      <View style={styles.paceCover}>
        <BookCover
          sources={pace.book.covers}
          title={pace.book.title}
          author={null}
          tiny
        />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text
          style={[
            styles.paceLabel,
            { color: tc(sage ? colors.sageDark : "#8a4c3e") },
          ]}
        >
          {label}
        </Text>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            flexWrap: "wrap",
            gap: 6,
            marginTop: 2,
          }}
        >
          <Text style={styles.paceDays}>{daysLabel(pace.days)}</Text>
          {pace.estimated && <Estimated />}
        </View>
        <Text style={styles.paceTitle} numberOfLines={1}>
          {pace.book.title}
        </Text>
        {pace.pagesPerDay != null && (
          <Text style={ui.small}>
            About {Math.max(1, Math.round(pace.pagesPerDay))} pages a day
          </Text>
        )}
      </View>
    </Pressable>
  );
}

function PaceCard({
  insights,
  onAddDates,
}: {
  insights: Insights;
  onAddDates: () => void;
}) {
  const { paces, fastest, slowest, medianDays, missingDates } = insights;
  const recent = paces.slice(0, 5);
  const longest = Math.max(1, ...recent.map((p) => p.days));
  const showSlowest = !!slowest && slowest.book.id !== fastest?.book.id;

  return (
    <View style={ui.card}>
      <Text style={ui.eyebrow}>Pace</Text>
      <Text style={ui.cardTitle}>How long books take you</Text>

      {paces.length === 0 ? (
        <Text style={[ui.muted, { marginTop: 8 }]}>
          Add the days you started and finished your books and you&apos;ll see
          how long each one took you, plus your quickest and slowest reads.
        </Text>
      ) : (
        <>
          {medianDays != null && (
            <Text
              style={[ui.muted, { marginTop: 8, color: tc(colors.slate600) }]}
            >
              {paces.length === 1
                ? "Your one dated book took "
                : "Most books take you about "}
              <Text style={{ fontWeight: "700", color: tc(colors.navy) }}>
                {daysLabel(medianDays)}
              </Text>
              {paces.length > 1
                ? `, going by the ${paces.length} you've finished.`
                : "."}
            </Text>
          )}

          <View style={{ marginTop: 14, gap: 10 }}>
            {fastest && (
              <PaceBook
                pace={fastest}
                label={showSlowest ? "Quickest read" : "Time to finish"}
                tone="sage"
              />
            )}
            {showSlowest && (
              <PaceBook pace={slowest!} label="Slow burn" tone="clay" />
            )}
          </View>

          {recent.length > 1 && (
            <View style={{ marginTop: 18 }}>
              <Text style={styles.subhead}>Your last few books</Text>
              <View style={{ gap: 12 }}>
                {recent.map((p) => (
                  <Pressable
                    key={p.book.id}
                    onPress={() => openBook(p.book.id)}
                    style={({ pressed }) => pressed && { opacity: 0.7 }}
                    accessibilityRole="link"
                  >
                    <View
                      style={{
                        flexDirection: "row",
                        justifyContent: "space-between",
                        gap: 10,
                        marginBottom: 5,
                      }}
                    >
                      <Text style={styles.recentTitle} numberOfLines={1}>
                        {p.book.title}
                      </Text>
                      <Text style={styles.recentDays}>
                        {p.estimated && (
                          <Text style={{ color: tc("#a47a25") }}>~</Text>
                        )}
                        {daysLabel(p.days)}
                      </Text>
                    </View>
                    <GrowBar
                      percent={Math.max(4, (p.days / longest) * 100)}
                      color={tc(
                        p.estimated ? "rgba(198,154,61,0.6)" : colors.sage,
                      )}
                      height={6}
                    />
                  </Pressable>
                ))}
              </View>
              {recent.some((p) => p.estimated) && (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                    marginTop: 10,
                  }}
                >
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: bg("rgba(198,154,61,0.6)"),
                    }}
                  />
                  <Text style={ui.small}>
                    Gold means we guessed the dates from your diary.
                  </Text>
                </View>
              )}
            </View>
          )}
        </>
      )}

      {missingDates.length > 0 && (
        <View style={styles.missing}>
          <Text style={styles.missingText}>
            {missingDates.length === 1
              ? "1 finished book has no dates yet, so it isn't counted here."
              : `${missingDates.length} finished books have no dates yet, so they aren't counted here.`}
          </Text>
          <Pressable
            onPress={onAddDates}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={ui.link}>Add dates</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

// ============================================================
// Habits
// ============================================================

function HabitsCard({ insights }: { insights: Insights }) {
  const items: { label: string; value: string; sub?: string }[] = [];
  const hasDiary = insights.totalSessions > 0;

  if (hasDiary) {
    items.push({
      label: "Total time reading",
      value: formatDuration(insights.totalMinutes),
      sub: `across ${plural(insights.totalSessions, "session")}`,
    });
    items.push({
      label: "Last 30 days",
      value: insights.readingDays30
        ? `${plural(insights.readingDays30, "day")} of reading`
        : "No reading yet",
      sub: rhythmLabel(insights.readingDays30),
    });
    if (insights.longestSession)
      items.push({
        label: "Longest sitting",
        value: formatDuration(insights.longestSession.minutes),
        sub: `${insights.longestSession.book ? `${insights.longestSession.book.title}, ` : ""}${formatDay(insights.longestSession.date)}`,
      });
    if (insights.favouriteWeekday)
      items.push({
        label: "Favourite day to read",
        value: `${insights.favouriteWeekday.day}s`,
        sub: "when most of your reading happens",
      });
  }
  if (insights.fastestPerPage?.pagesPerDay)
    items.push({
      label: "Couldn't put it down",
      value: insights.fastestPerPage.book.title,
      sub: `about ${Math.round(insights.fastestPerPage.pagesPerDay)} pages a day`,
    });

  return (
    <View style={ui.card}>
      <Text style={ui.eyebrow}>Habits</Text>
      <Text style={ui.cardTitle}>Your reading rhythm</Text>

      {items.length > 0 && (
        <View style={{ marginTop: 10 }}>
          {items.map((i, idx) => (
            <View
              key={i.label}
              style={[styles.habit, idx > 0 && styles.habitRule]}
            >
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.habitLabel}>{i.label}</Text>
                {!!i.sub && (
                  <Text style={ui.small} numberOfLines={1}>
                    {i.sub}
                  </Text>
                )}
              </View>
              <Text style={styles.habitValue} numberOfLines={2}>
                {i.value}
              </Text>
            </View>
          ))}
        </View>
      )}

      {!hasDiary && (
        <View style={[ui.dashed, { marginTop: 14 }]}>
          <Text
            style={{
              fontFamily: fonts.serif,
              fontSize: 18,
              color: tc(colors.navy),
            }}
          >
            Your rhythm shows up here
          </Text>
          <Text style={[ui.muted, { textAlign: "center", marginTop: 6 }]}>
            Log your reading in the diary to see how much you read, your longest
            sittings and your favourite day to read.
          </Text>
        </View>
      )}
    </View>
  );
}

// ============================================================
// Section
// ============================================================

export default function ReadingInsights({
  insights,
  onAddDates,
}: {
  insights: Insights;
  onAddDates: () => void;
}) {
  return (
    <View style={{ gap: 14 }}>
      <SpeedCard insights={insights} />
      <PaceCard insights={insights} onAddDates={onAddDates} />
      <HabitsCard insights={insights} />
    </View>
  );
}

const CREAM = (a: number) => `rgba(253,250,243,${a})`;

const styles = themedStyles(() => ({
  estimate: {
    borderRadius: 5,
    backgroundColor: "#fbf3df",
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  estimateText: {
    fontSize: 9.5,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: "#a47a25",
  },

  navy: {
    borderRadius: 26,
    backgroundColor: colors.navy,
    padding: 20,
    overflow: "hidden",
  },
  navyEyebrow: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1.8,
    textTransform: "uppercase",
    color: "#a9bfaa",
  },
  navyTitle: {
    marginTop: 4,
    fontFamily: fonts.serif,
    fontSize: 26,
    lineHeight: 33,
    color: colors.cream,
  },
  navyText: { marginTop: 10, fontSize: 14, lineHeight: 21, color: CREAM(0.7) },
  badge: {
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.1)",
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 11, color: CREAM(0.75) },
  pph: {
    fontFamily: fonts.serif,
    fontSize: 64,
    lineHeight: 72,
    color: colors.cream,
  },
  pphUnit: { fontSize: 15, color: CREAM(0.75) },
  tiles: { marginTop: 18, gap: 8 },
  speedTile: {
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.07)",
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  speedTileLabel: { fontSize: 12, color: CREAM(0.6) },
  speedTileValue: {
    marginTop: 6,
    fontFamily: fonts.serif,
    fontSize: 20,
    lineHeight: 26,
    color: colors.cream,
  },
  speedTileSub: {
    marginTop: 2,
    fontSize: 11.5,
    lineHeight: 16,
    color: CREAM(0.5),
  },
  basis: { marginTop: 14, fontSize: 11.5, lineHeight: 17, color: CREAM(0.45) },

  paceBook: { flexDirection: "row", gap: 12, borderRadius: 18, padding: 12 },
  paceCover: {
    width: 46,
    aspectRatio: 2 / 3,
    borderRadius: 6,
    overflow: "hidden",
    backgroundColor: "#e2e8f0",
  },
  paceLabel: {
    fontSize: 10.5,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  paceDays: {
    fontFamily: fonts.serif,
    fontSize: 22,
    lineHeight: 28,
    color: colors.navy,
  },
  paceTitle: { marginTop: 2, fontSize: 14, color: colors.slate600 },
  subhead: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.slate500,
    marginBottom: 10,
  },
  recentTitle: { flex: 1, fontSize: 14, color: "#334155" },
  recentDays: { fontSize: 12, color: colors.slate500 },
  missing: {
    marginTop: 18,
    borderRadius: 18,
    backgroundColor: colors.lilacSoft,
    borderWidth: 1,
    borderColor: "rgba(154,134,185,0.2)",
    padding: 14,
    gap: 8,
  },
  missingText: { fontSize: 14, lineHeight: 20, color: "#6c5c85" },

  habit: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 12,
    minHeight: 58,
  },
  habitRule: { borderTopWidth: 1, borderTopColor: "rgba(15,23,42,0.06)" },
  habitLabel: { fontSize: 12.5, color: colors.slate500 },
  habitValue: {
    maxWidth: "55%",
    textAlign: "right",
    fontFamily: fonts.serif,
    fontSize: 17,
    lineHeight: 22,
    color: colors.navy,
  },
}));
// src/components/goals/CatchUpCard.tsx
// Shown when you're behind or in a reading slump: what happened, and simple ways to catch up.
//   - spread the gap over the rest of the year
//   - a four-week sprint
//   - short books already on your shelf
//   - or a new target you can reach
// Plus a gentle nudge when you haven't read for a few days.

import { colors, fonts, themedStyles } from "@/constants/archive";
import {
    HEAVY_MINUTES,
    SLUMP_TIPS,
    catchUpPlans,
    formatDuration,
    formatShortDate,
    roundNice,
    type GoalProgress,
    type ShelfBook,
    type YearGoal,
} from "@/lib/goals";
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";

export default function CatchUpCard({
  goal,
  g,
  shortShelf,
  onNewTarget,
}: {
  goal: YearGoal;
  g: GoalProgress;
  shortShelf: ShelfBook[];
  onNewTarget: (n: number) => void;
}) {
  const [moreTips, setMoreTips] = useState(false);
  const plans = catchUpPlans(goal, g);
  const slump = g.slumps.ongoing;

  if (g.timing.phase !== "current") return null;

  // Just a nudge: a few quiet days, not yet a slump
  if (!plans && !slump) {
    if (!g.slumps.cooling) return null;
    return (
      <View style={[styles.card, styles.nudge]}>
        <Text style={styles.nudgeTitle}>It&apos;s been {g.slumps.daysSinceLast} days since you last read</Text>
        <Text style={styles.body}>A short session today keeps your rhythm going. Even 10 minutes counts.</Text>
        <LogButton label="Log a session" />
      </View>
    );
  }

  const tips = moreTips ? SLUMP_TIPS : SLUMP_TIPS.slice(0, 3);
  const books = plans ? shortShelf.slice(0, Math.min(3, Math.max(plans.behind, 1))) : shortShelf.slice(0, 2);

  return (
    <View style={[styles.card, styles.warn]}>
      <View style={styles.headRow}>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>!</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>
            {slump
              ? `Reading slump: ${slump.days} days without reading`
              : `You're ${plans!.behind} ${plans!.behind === 1 ? "book" : "books"} behind`}
          </Text>
          <Text style={styles.body}>
            {slump
              ? `Since ${formatShortDate(slump.from)}. It happens to every reader. Here's how to get back on track.`
              : `By now you'd have finished about ${Math.floor(g.expected)}. Pick whichever catch-up suits you.`}
          </Text>
        </View>
      </View>

      {/* Ways to catch up */}
      {plans && (
        <View style={{ marginTop: 14, gap: 10 }}>
          <Option
            n="1"
            title="Spread it out"
            text={`Read about ${formatDuration(plans.spread.minutes)} on each reading day until the end of the year${
              plans.spread.extra ? ` (${formatDuration(plans.spread.extra)} more than now)` : ""
            }.`}
            heavy={plans.spread.minutes > HEAVY_MINUTES}
          />
          {plans.sprint && (
            <Option
              n="2"
              title="Four-week sprint"
              text={`Read ${formatDuration(plans.sprint.minutes)} a day for ${plans.sprint.days} days to close the gap, then back to your normal plan.`}
              heavy={plans.sprint.minutes > HEAVY_MINUTES}
            />
          )}
          {books.length > 0 && (
            <View style={styles.option}>
              <Text style={styles.optionTitle}>
                <Text style={styles.optionN}>{plans.sprint ? "3" : "2"} </Text>Quick wins from your shelf
              </Text>
              <Text style={styles.body}>Short books you already own. Each one closes the gap faster.</Text>
              {books.map((b) => (
                <Pressable
                  key={b.id}
                  onPress={() => router.push({ pathname: "/book/[id]", params: { id: b.id } })}
                  style={({ pressed }) => [styles.bookRow, pressed && { opacity: 0.7 }]}
                  accessibilityRole="button"
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.bookTitle} numberOfLines={1}>{b.title}</Text>
                    <Text style={styles.small} numberOfLines={1}>
                      {[b.author, b.pages ? `${b.pages} pages, about ${roundNice(b.pages / g.speed.pagesPerHour)} h` : null].filter(Boolean).join(" · ")}
                    </Text>
                  </View>
                  <Text style={styles.chev}>›</Text>
                </Pressable>
              ))}
            </View>
          )}
          {plans.realistic > g.booksDone && plans.realistic < (goal.books_target ?? 0) && (
            <View style={styles.option}>
              <Text style={styles.optionTitle}>Or set a target you can reach</Text>
              <Text style={styles.body}>
                At your current pace you&apos;d reach about {plans.realistic} books. Changing the goal is fine. Reading should feel good.
              </Text>
              <Pressable onPress={() => onNewTarget(plans.realistic)} style={({ pressed }) => [styles.btnOutline, pressed && { opacity: 0.7 }]}>
                <Text style={styles.btnOutlineText}>Change my goal to {plans.realistic} books</Text>
              </Pressable>
            </View>
          )}
        </View>
      )}

      {/* Getting out of a slump */}
      {slump && (
        <View style={{ marginTop: 14 }}>
          <Text style={styles.tipsHead}>Ideas to get going again</Text>
          {tips.map((t) => (
            <View key={t.title} style={styles.tip}>
              <Text style={styles.tipTitle}>{t.title}</Text>
              <Text style={styles.body}>{t.body}</Text>
            </View>
          ))}
          <Pressable onPress={() => setMoreTips((v) => !v)} style={{ marginTop: 6, minHeight: 32, justifyContent: "center" }}>
            <Text style={styles.link}>{moreTips ? "Fewer ideas" : "More ideas"}</Text>
          </Pressable>
        </View>
      )}

      <LogButton label={slump ? "Read 10 minutes now" : "Log a session"} />
    </View>
  );
}

function Option({ n, title, text, heavy }: { n: string; title: string; text: string; heavy?: boolean }) {
  return (
    <View style={styles.option}>
      <Text style={styles.optionTitle}>
        <Text style={styles.optionN}>{n} </Text>
        {title}
      </Text>
      <Text style={styles.body}>{text}</Text>
      {heavy && <Text style={styles.heavy}>That&apos;s a lot each day, so a new target may suit you better.</Text>}
    </View>
  );
}

function LogButton({ label }: { label: string }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: "/diary", params: { log: "new" } })}
      style={({ pressed }) => [styles.btnDark, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
    >
      <Text style={styles.btnDarkText}>{label}</Text>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  card: { borderRadius: 24, padding: 18, borderWidth: 1 },
  warn: { backgroundColor: "#fbf3e2", borderColor: "rgba(198,154,61,0.35)" },
  nudge: { backgroundColor: colors.lilacSoft, borderColor: "rgba(154,134,185,0.3)", gap: 6 },
  nudgeTitle: { fontFamily: fonts.serif, fontSize: 18, lineHeight: 24, color: colors.navy },
  headRow: { flexDirection: "row", gap: 12 },
  badge: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.gold, alignItems: "center", justifyContent: "center" },
  badgeText: { color: "#fff", fontWeight: "800", fontSize: 16 },
  title: { fontFamily: fonts.serif, fontSize: 20, lineHeight: 26, color: colors.navy },
  body: { marginTop: 3, fontSize: 13.5, lineHeight: 19.5, color: colors.slate600 },
  small: { fontSize: 12, color: colors.slate500 },
  option: { borderRadius: 16, padding: 14, backgroundColor: colors.field, borderWidth: 1, borderColor: "rgba(15,23,42,0.06)" },
  optionTitle: { fontSize: 15, fontWeight: "700", color: colors.navy },
  optionN: { color: colors.gold },
  heavy: { marginTop: 6, fontSize: 12.5, color: "#8a6a22" },
  bookRow: { marginTop: 10, flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  bookTitle: { fontSize: 14.5, fontWeight: "600", color: colors.navy },
  chev: { fontSize: 22, color: colors.slate400 },
  tipsHead: { fontSize: 12, fontWeight: "700", letterSpacing: 1.2, textTransform: "uppercase", color: "#8a6a22" },
  tip: { marginTop: 10 },
  tipTitle: { fontSize: 14.5, fontWeight: "700", color: colors.navy },
  link: { fontSize: 13.5, color: colors.sageDark, textDecorationLine: "underline" },
  btnDark: { marginTop: 14, minHeight: 48, borderRadius: 24, backgroundColor: colors.navy, alignItems: "center", justifyContent: "center" },
  btnDarkText: { color: colors.cream, fontSize: 15, fontWeight: "600" },
  btnOutline: { marginTop: 10, minHeight: 42, paddingHorizontal: 16, borderRadius: 21, borderWidth: 1, borderColor: colors.sage, alignSelf: "flex-start", justifyContent: "center" },
  btnOutlineText: { fontSize: 13.5, fontWeight: "600", color: colors.sageDark },
}));
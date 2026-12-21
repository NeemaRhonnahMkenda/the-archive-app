// src/components/family/fun/TogetherTab.tsx
// The Family page's "Together" tab: Archie's family greeting, cheers, the evening check-in,
// who's reading now, the activity feed, challenge, book club, read-along nights,
// this week's titles, badges and the monthly wrap. Refreshes every minute while open.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

import Archie from "@/components/archie/Archie";
import Avatar from "@/components/family/Avatar";
import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import type { Family, FamilyBook, MemberMeta } from "@/lib/family";
import {
  awardBadge,
  BADGES,
  badgesDue,
  cheer,
  familyGreeting,
  loadFeed,
  loadOverview,
  markCheersSeen,
  onFamilyChange,
  streakOf,
  type FeedItem,
  type Overview,
} from "@/lib/familyFun";
import { onBookChange, onLibraryChange } from "@/lib/library";
import Badges from "./Badges";
import ChallengeCard from "./ChallengeCard";
import ClubCard from "./ClubCard";
import Feed from "./Feed";
import { FocusSection } from "./focus";
import { FamIcon } from "./icons";
import Leaderboard from "./Leaderboard";
import ReadAlongCard from "./ReadAlongCard";
import ReadingNow from "./ReadingNow";
import { CardHead, FunButton, FunCard } from "./ui";
import WrapSheet from "./WrapSheet";

type Toast = (type: "success" | "error", message: string) => void;

export default function TogetherTab({
  family,
  userId,
  metaFor,
  books,
  showToast,
  refreshKey,
}: {
  family: Family;
  userId: string;
  metaFor: (id: string) => MemberMeta;
  books: FamilyBook[];
  showToast: Toast;
  refreshKey: number; // bumps on pull-to-refresh
}) {
  const [ov, setOv] = useState<Overview | null>(null);
  const [feed, setFeed] = useState<FeedItem[] | null>(null);
  const [error, setError] = useState("");
  const [line, setLine] = useState(0);
  const [wrapOpen, setWrapOpen] = useState(false);
  const [cheering, setCheering] = useState<string | null>(null);
  const awarding = useRef(false);

  const load = useCallback(async () => {
    try {
      const [o, f] = await Promise.all([loadOverview(), loadFeed()]);
      setOv(o);
      setFeed(f);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load, refreshKey]);
  useEffect(() => onFamilyChange(load), [load]);
  useEffect(() => onLibraryChange(load), [load]);
  useEffect(() => onBookChange((p) => p.status && load()), [load]);

  // "Live": refresh every minute while the page is open and the app is in front
  useEffect(() => {
    const t = setInterval(() => {
      if (AppState.currentState === "active") load();
    }, 60_000);
    return () => clearInterval(t);
  }, [load]);

  // Cheers you've received: mark them seen once you've had a look
  useEffect(() => {
    if (ov?.cheers_in.some((c) => !c.seen)) {
      const t = setTimeout(markCheersSeen, 4000);
      return () => clearTimeout(t);
    }
  }, [ov]);

  // Award any badges the family has just earned
  useEffect(() => {
    if (!ov || awarding.current) return;
    const due = badgesDue(ov, books.length);
    if (!due.length) return;
    awarding.current = true;
    (async () => {
      let any = false;
      for (const b of due) {
        try {
          if (await awardBadge(b)) {
            any = true;
            const meta = BADGES.find((x) => x.id === b)!;
            showToast("success", `New family badge: ${meta.title}`);
          }
        } catch {
          // not set up yet: skip quietly
        }
      }
      awarding.current = false;
      if (any) load();
    })();
  }, [ov, books.length, load, showToast]);

  const greeting = useMemo(
    () => (ov ? familyGreeting(family.name, ov, metaFor, userId) : null),
    [ov, family.name, metaFor, userId],
  );
  // Start from the headline again when it changes
  const headline = greeting?.headline;
  useEffect(() => {
    setLine(0);
  }, [headline]);

  async function sendCheer(to: string, kind: "clap" | "keep_going") {
    setCheering(to);
    try {
      await cheer(to, kind);
      showToast(
        "success",
        `Cheer sent to ${metaFor(to).name.replace(/^@/, "")}!`,
      );
    } catch (e) {
      showToast("error", (e as Error).message);
    } finally {
      setCheering(null);
    }
  }

  if (error && !ov) {
    return (
      <FunCard>
        <View style={{ alignItems: "center", gap: 8 }}>
          <Archie mood="dire" size={70} />
          <Text style={styles.errTitle}>
            Archie can&apos;t reach the family
          </Text>
          <Text style={styles.errText}>{error}</Text>
          <FunButton label="Try again" onPress={load} small />
        </View>
      </FunCard>
    );
  }
  if (!ov || !greeting) {
    return (
      <View style={{ gap: 14, marginTop: 16 }}>
        {[120, 170, 220].map((h) => (
          <View key={h} style={[styles.skeleton, { height: h }]} />
        ))}
      </View>
    );
  }

  const hour = new Date().getHours();
  const others = ov.members.filter((m) => m.user_id !== userId);
  const notYet = others.filter((m) => !streakOf(m, ov.today).readToday);
  const sent = new Set(ov.cheers_sent_today);
  const freshCheers = ov.cheers_in.filter((c) => !c.seen);
  // One message at a time: the headline first, then each fact, each with its own face
  const messages = [
    { text: greeting.headline, mood: greeting.mood },
    ...greeting.lines,
  ];
  const index = line % messages.length;
  const current = messages[index];

  return (
    <View>
      {/* Archie's family greeting */}
      <Animated.View
        entering={FadeInDown.duration(400)}
        style={styles.greetRow}
      >
        <Archie
          mood={current.mood}
          size={74}
          onPress={() => setLine((n) => n + 1)}
        />
        <Pressable
          onPress={() => setLine((n) => n + 1)}
          style={styles.bubble}
          accessibilityRole="button"
          accessibilityLabel={current.text}
          accessibilityHint="Tap for Archie's next message"
        >
          <View style={styles.tail} />
          <Animated.Text
            key={`${index}-${current.text}`}
            entering={FadeIn.duration(240)}
            style={[styles.message, index === 0 && styles.messageFirst]}
          >
            {current.text}
          </Animated.Text>
          <View style={styles.dots}>
            {messages.map((_, i) => (
              <View key={i} style={[styles.dot, index === i && styles.dotOn]} />
            ))}
            <Text style={styles.tap}>
              {index === messages.length - 1
                ? "Tap to start again"
                : "Tap for more"}
            </Text>
          </View>
        </Pressable>
      </Animated.View>

      {/* Cheers you got, and the evening check-in (a cheer notification jumps here) */}
      <FocusSection id="cheers">
        {freshCheers.length > 0 && (
          <FunCard tone="gold">
            {freshCheers.slice(0, 3).map((c) => {
              const meta = metaFor(c.from_user);
              const canCheerBack = !sent.has(c.from_user);
              return (
                <View key={c.id} style={styles.cheerRow}>
                  <Avatar
                    name={meta.name}
                    color={tc(meta.color)}
                    imageUrl={meta.avatarUrl}
                    size="md"
                  />
                  <Text style={styles.cheerText}>
                    <Text style={{ fontWeight: "800" }}>
                      {meta.name.replace(/^@/, "")}
                    </Text>
                    {c.kind === "clap"
                      ? " cheered you on"
                      : " says keep going!"}
                  </Text>
                  {canCheerBack && (
                    <FunButton
                      label="Cheer back"
                      kind="gold"
                      small
                      busy={cheering === c.from_user}
                      onPress={() => sendCheer(c.from_user, "clap")}
                    />
                  )}
                </View>
              );
            })}
          </FunCard>
        )}

        {/* Evening check-in */}
        {hour >= 17 && others.length > 0 && (
          <FunCard tone={notYet.length ? "plain" : "sage"} delay={30}>
            <CardHead
              icon={notYet.length ? "sun" : "sparkles"}
              title="Read today?"
              sub={
                notYet.length
                  ? `Archie says: ${notYet.length === 1 ? "one person hasn't" : `${notYet.length} people haven't`} read yet. A cheer might help!`
                  : "Everyone in the family has read today. Wonderful!"
              }
            />
            <View style={{ marginTop: 10, gap: 8 }}>
              {ov.members.map((m) => {
                const meta = metaFor(m.user_id);
                const s = streakOf(m, ov.today);
                const mine = m.user_id === userId;
                return (
                  <View key={m.user_id} style={styles.checkRow}>
                    <Avatar
                      name={meta.name}
                      color={tc(meta.color)}
                      imageUrl={meta.avatarUrl}
                      size="sm"
                    />
                    <Text style={styles.checkName} numberOfLines={1}>
                      {meta.label}
                    </Text>
                    {s.readToday ? (
                      <View style={styles.doneRow}>
                        <FamIcon
                          name="check"
                          size={14}
                          color={colors.sageDark}
                          strokeWidth={2.2}
                        />
                        <Text style={styles.done}>
                          {s.minutesToday ? `${s.minutesToday} min` : "Read"}
                        </Text>
                      </View>
                    ) : mine ? (
                      <Text style={styles.notYet}>Not yet: your turn!</Text>
                    ) : sent.has(m.user_id) ? (
                      <Text style={styles.notYet}>Cheered</Text>
                    ) : (
                      <FunButton
                        label="Cheer"
                        kind="outline"
                        small
                        busy={cheering === m.user_id}
                        onPress={() => sendCheer(m.user_id, "keep_going")}
                      />
                    )}
                  </View>
                );
              })}
            </View>
          </FunCard>
        )}
      </FocusSection>

      <ReadingNow
        ov={ov}
        userId={userId}
        metaFor={metaFor}
        showToast={showToast}
      />
      <Feed
        items={feed}
        userId={userId}
        metaFor={metaFor}
        today={ov.today}
        onChange={setFeed}
      />
      <ChallengeCard
        ov={ov}
        userId={userId}
        metaFor={metaFor}
        showToast={showToast}
      />
      <FocusSection id="club">
        <ClubCard
          ov={ov}
          userId={userId}
          metaFor={metaFor}
          books={books}
          showToast={showToast}
        />
      </FocusSection>
      <FocusSection id="readalong">
        <ReadAlongCard
          ov={ov}
          userId={userId}
          metaFor={metaFor}
          showToast={showToast}
        />
      </FocusSection>
      <Leaderboard ov={ov} metaFor={metaFor} />
      <FocusSection id="badges">
        <Badges ov={ov} />
      </FocusSection>

      {/* Monthly wrap */}
      <FunCard delay={240}>
        <Pressable
          onPress={() => setWrapOpen(true)}
          style={styles.wrapRow}
          accessibilityRole="button"
        >
          <View style={styles.wrapIcon}>
            <FamIcon name="gift" size={24} color={colors.gold} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.wrapTitle}>Your family wrap</Text>
            <Text style={styles.wrapSub}>
              Top reader, most-loved book and total hours, ready to share.
            </Text>
          </View>
          <Text style={styles.chev}>›</Text>
        </Pressable>
      </FunCard>
      <WrapSheet
        open={wrapOpen}
        onClose={() => setWrapOpen(false)}
        familyName={family.name}
        metaFor={metaFor}
        showToast={showToast}
      />
    </View>
  );
}

const styles = themedStyles(() => ({
  skeleton: { borderRadius: 24, backgroundColor: "rgba(15,23,42,0.06)" },
  errTitle: { fontFamily: fonts.serif, fontSize: 19, color: colors.navy },
  errText: {
    fontSize: 13.5,
    lineHeight: 19,
    color: colors.slate500,
    textAlign: "center",
  },
  greetRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 14,
  },
  bubble: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
    paddingHorizontal: 15,
    paddingVertical: 12,
    shadowColor: colors.navy,
    shadowOpacity: 0.07,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  tail: {
    position: "absolute",
    left: -7,
    top: "50%",
    marginTop: -7,
    width: 14,
    height: 14,
    backgroundColor: colors.card,
    borderLeftWidth: 1,
    borderBottomWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
    transform: [{ rotate: "45deg" }],
  },
  message: {
    fontFamily: fonts.serif,
    fontSize: 16,
    lineHeight: 22,
    color: colors.navy,
    minHeight: 44,
  },
  messageFirst: { fontSize: 17 },
  dots: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 4,
    marginTop: 8,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: "rgba(15,23,42,0.12)",
  },
  dotOn: { width: 14, backgroundColor: colors.gold },
  tap: {
    marginLeft: "auto",
    fontSize: 11,
    fontWeight: "600",
    color: colors.sage,
  },
  cheerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 4,
  },
  cheerText: { flex: 1, fontSize: 14, lineHeight: 19, color: colors.navy },
  checkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 36,
  },
  checkName: { flex: 1, fontSize: 14, fontWeight: "600", color: colors.navy },
  doneRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  done: { fontSize: 13, fontWeight: "700", color: colors.sageDark },
  notYet: { fontSize: 13, color: colors.slate500 },
  wrapRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  wrapIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f6efdc",
  },
  wrapTitle: { fontFamily: fonts.serif, fontSize: 18, color: colors.navy },
  wrapSub: {
    marginTop: 2,
    fontSize: 13,
    lineHeight: 18,
    color: colors.slate500,
  },
  chev: { fontSize: 26, color: colors.slate400 },
}));
// src/components/family/fun/ReadingNow.tsx
// "Who's reading now": each member's avatar with a ring showing how far through their
// current book they are, a streak flame, and the cover. Tap someone to see more and cheer them on.

import { router } from "expo-router";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import Sheet from "@/components/book/Sheet";
import { colors, fonts, themedStyles } from "@/constants/archive";
import type { MemberMeta } from "@/lib/family";
import {
    cheer,
    currentProgress,
    hoursLabel,
    streakOf,
    type Overview,
} from "@/lib/familyFun";
import { CardHead, FunButton, FunCard, MemberRing, MiniCover } from "./ui";

export default function ReadingNow({
  ov,
  userId,
  metaFor,
  showToast,
}: {
  ov: Overview;
  userId: string;
  metaFor: (id: string) => MemberMeta;
  showToast: (type: "success" | "error", message: string) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);

  // You first, then whoever is reading, then everyone else
  const members = [...ov.members].sort(
    (a, b) =>
      Number(b.user_id === userId) - Number(a.user_id === userId) ||
      Number(!!b.current) - Number(!!a.current) ||
      b.minutes_week - a.minutes_week,
  );
  const selected = ov.members.find((m) => m.user_id === open) ?? null;
  const sentToday = new Set(ov.cheers_sent_today);

  async function send(to: string, kind: "clap" | "keep_going") {
    setSending(kind);
    try {
      await cheer(to, kind);
      showToast("success", `Cheer sent to ${metaFor(to).name.replace(/^@/, "")}!`);
      setOpen(null);
    } catch (e) {
      showToast("error", (e as Error).message);
    } finally {
      setSending(null);
    }
  }

  return (
    <FunCard delay={60}>
      <CardHead emoji="📖" title="Who's reading now" sub="Rings show how far through their book everyone is" />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
        style={{ marginHorizontal: -16 }}
      >
        {members.map((m) => {
          const meta = metaFor(m.user_id);
          const p = streakOf(m, ov.today);
          const progress = currentProgress(m);
          return (
            <Pressable
              key={m.user_id}
              onPress={() => setOpen(m.user_id)}
              style={({ pressed }) => [styles.person, pressed && { transform: [{ scale: 0.96 }] }]}
              accessibilityRole="button"
              accessibilityLabel={`${meta.label}${m.current ? `, reading ${m.current.title}` : ""}${p.streak ? `, ${p.streak}-day streak` : ""}`}
            >
              <View style={styles.ringWrap}>
                <MemberRing meta={meta} progress={progress} streak={p.streak} readToday={p.readToday} />
                {m.current && (
                  <View style={styles.coverBadge}>
                    <MiniCover book={m.current} width={26} radius={3} />
                  </View>
                )}
              </View>
              <Text style={styles.name} numberOfLines={1}>
                {meta.label}
              </Text>
              <Text style={styles.book} numberOfLines={2}>
                {m.current ? m.current.title : "Between books"}
              </Text>
              {progress != null && <Text style={styles.pct}>{Math.round(progress * 100)}%</Text>}
            </Pressable>
          );
        })}
      </ScrollView>

      {/* One member */}
      <Sheet
        open={!!selected}
        onClose={() => setOpen(null)}
        title={selected ? metaFor(selected.user_id).label : ""}
        subtitle={
          selected
            ? (() => {
                const p = streakOf(selected, ov.today);
                return p.streak
                  ? `${p.streak}-day streak${p.readToday ? " · read today ✓" : " · not yet today"}`
                  : p.readToday
                    ? "Read today ✓"
                    : "No streak going right now";
              })()
            : ""
        }
      >
        {selected && (
          <View style={{ gap: 14 }}>
            {selected.current ? (
              <Pressable
                onPress={() => {
                  if (selected.user_id !== userId || !selected.current?.id) return;
                  setOpen(null);
                  router.push({ pathname: "/book/[id]", params: { id: selected.current.id } });
                }}
                style={styles.nowCard}
              >
                <MiniCover book={selected.current} width={58} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.nowLabel}>READING NOW</Text>
                  <Text style={styles.nowTitle} numberOfLines={2}>
                    {selected.current.title}
                  </Text>
                  {!!selected.current.author && <Text style={styles.nowAuthor}>{selected.current.author}</Text>}
                  {selected.current.page && selected.current.pages ? (
                    <Text style={styles.nowPage}>
                      Page {selected.current.page} of {selected.current.pages}
                    </Text>
                  ) : null}
                </View>
              </Pressable>
            ) : null}

            <View style={styles.statRow}>
              <Stat label="This week" value={hoursLabel(selected.minutes_week)} />
              <Stat label="Pages" value={selected.pages_week.toLocaleString()} />
              <Stat label={`Books in ${ov.today.slice(0, 4)}`} value={String(selected.finished_year)} />
            </View>

            {selected.user_id !== userId &&
              (sentToday.has(selected.user_id) ? (
                <Text style={styles.sent}>You&apos;ve cheered them on today. Try again tomorrow!</Text>
              ) : (
                <View style={{ flexDirection: "row", gap: 10 }}>
                  <FunButton
                    label="👏 Cheer"
                    kind="gold"
                    style={{ flex: 1 }}
                    busy={sending === "clap"}
                    onPress={() => send(selected.user_id, "clap")}
                  />
                  <FunButton
                    label="💪 Keep going!"
                    kind="outline"
                    style={{ flex: 1 }}
                    busy={sending === "keep_going"}
                    onPress={() => send(selected.user_id, "keep_going")}
                  />
                </View>
              ))}
          </View>
        )}
      </Sheet>
    </FunCard>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  row: { gap: 6, paddingHorizontal: 12, paddingTop: 14, paddingBottom: 2 },
  person: { width: 92, alignItems: "center" },
  ringWrap: { width: 64, height: 64, alignItems: "center", justifyContent: "center" },
  coverBadge: {
    position: "absolute",
    top: -6,
    right: -8,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: "#fff",
    transform: [{ rotate: "8deg" }],
  },
  name: { marginTop: 8, fontSize: 13, fontWeight: "700", color: colors.navy, maxWidth: 88 },
  book: { marginTop: 1, fontSize: 11.5, lineHeight: 15, color: colors.slate500, textAlign: "center" },
  pct: { marginTop: 3, fontSize: 11, fontWeight: "800", color: colors.sageDark },
  nowCard: {
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
    padding: 12,
    borderRadius: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
  },
  nowLabel: { fontSize: 11, letterSpacing: 1.5, fontWeight: "700", color: colors.sage },
  nowTitle: { marginTop: 2, fontFamily: fonts.serif, fontSize: 18, lineHeight: 23, color: colors.navy },
  nowAuthor: { fontSize: 13, color: colors.slate500 },
  nowPage: { marginTop: 4, fontSize: 12.5, fontWeight: "600", color: colors.sageDark },
  statRow: { flexDirection: "row", gap: 10 },
  stat: {
    flex: 1,
    padding: 12,
    borderRadius: 16,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
  },
  statValue: { fontFamily: fonts.serif, fontSize: 20, color: colors.navy },
  statLabel: { marginTop: 2, fontSize: 11.5, color: colors.slate500 },
  sent: { fontSize: 13.5, color: colors.slate500, textAlign: "center" },
}));
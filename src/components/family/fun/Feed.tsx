// src/components/family/fun/Feed.tsx
// The family activity feed: "Mum finished Circe ★★★★½", "Hez started Piranesi",
// "Dad added 3 books"... with four reactions on each (well done, want to read, on fire, love it).

import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import Animated, { FadeIn, ZoomIn } from "react-native-reanimated";

import Archie from "@/components/archie/Archie";
import Avatar from "@/components/family/Avatar";
import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import type { MemberMeta } from "@/lib/family";
import {
  BADGES,
  react,
  REACTION_META,
  REACTIONS,
  relativeDay,
  stars,
  type FeedItem,
} from "@/lib/familyFun";
import { FamIcon } from "./icons";
import { CardHead, FunCard, MiniCover } from "./ui";

const PAGE = 8;

function describe(item: FeedItem, who: string) {
  const title = item.book?.title ? `“${item.book.title}”` : "";
  const extra = (item.extra ?? {}) as Record<string, unknown>;
  switch (item.kind) {
    case "finished":
      return { text: `${who} finished ${title}`, tail: item.rating ? stars(item.rating) : "" };
    case "started":
      return { text: `${who} started ${title}`, tail: "" };
    case "added": {
      const n = item.count ?? 1;
      return { text: n === 1 ? `${who} added ${title}` : `${who} added ${n} books`, tail: "" };
    }
    case "club_started":
      return { text: `${who} started a book club: ${title}`, tail: "" };
    case "club_finished":
      return { text: `The family finished ${title}`, tail: item.rating ? `Group rating ${stars(item.rating)}` : "" };
    case "readalong":
      return {
        text: `${who} planned a read-along: “${String(extra.title ?? "")}”`,
        tail: extra.starts_at
          ? new Date(String(extra.starts_at)).toLocaleString("en-GB", { weekday: "short", hour: "numeric", minute: "2-digit" })
          : "",
      };
    case "challenge":
      return { text: `${who} set a family challenge: “${String(extra.title ?? "")}”`, tail: "" };
    case "badge": {
      const b = BADGES.find((x) => x.id === extra.badge);
      return { text: `The family earned a badge: ${b?.title ?? "New badge"}`, tail: "" };
    }
  }
}

export default function Feed({
  items,
  userId,
  metaFor,
  today,
  onChange,
}: {
  items: FeedItem[] | null;
  userId: string;
  metaFor: (id: string) => MemberMeta;
  today: string;
  onChange: (items: FeedItem[]) => void;
}) {
  const [shown, setShown] = useState(PAGE);

  async function toggle(item: FeedItem, emoji: string) {
    if (!items) return;
    if (Platform.OS !== "web") Haptics.selectionAsync().catch(() => {});
    const has = item.reactions.some((r) => r.emoji === emoji && r.users.includes(userId));
    const patch = (list: FeedItem[], add: boolean) =>
      list.map((i) => {
        if (i.key !== item.key) return i;
        const others = i.reactions.filter((r) => r.emoji !== emoji);
        const current = i.reactions.find((r) => r.emoji === emoji)?.users ?? [];
        const users = add ? [...current, userId] : current.filter((u) => u !== userId);
        return { ...i, reactions: users.length ? [...others, { emoji, users }] : others };
      });
    onChange(patch(items, !has)); // optimistic
    try {
      await react(item.key, emoji);
    } catch {
      onChange(patch(patch(items, !has), has)); // undo
    }
  }

  return (
    <FunCard delay={120}>
      <CardHead icon="users" title="Family feed" sub="What everyone's been up to. Tap to react." />
      {items === null ? (
        <View style={{ gap: 10, marginTop: 14 }}>
          {[0, 1, 2].map((i) => (
            <View key={i} style={styles.skeleton} />
          ))}
        </View>
      ) : items.length === 0 ? (
        <View style={styles.empty}>
          <Archie mood="sleepy" size={60} still />
          <Text style={styles.emptyText}>
            Quiet month! Start a book, finish one or add to your shelf, and it&apos;ll show up here.
          </Text>
        </View>
      ) : (
        <View style={{ marginTop: 8 }}>
          {items.slice(0, shown).map((item, idx) => {
            const meta = item.user_id ? metaFor(item.user_id) : null;
            const who = meta ? (meta.isMe ? "You" : meta.name.replace(/^@/, "")) : "";
            const { text, tail } = describe(item, who);
            const showDay = idx === 0 || items[idx - 1].day !== item.day;
            return (
              <Animated.View key={item.key} entering={FadeIn.duration(220)}>
                {showDay && <Text style={styles.day}>{relativeDay(item.day, today)}</Text>}
                <View style={styles.item}>
                  <View style={styles.avatarCol}>
                    {meta ? (
                      <Avatar name={meta.name} color={tc(meta.color)} imageUrl={meta.avatarUrl} size="md" />
                    ) : (
                      <View style={styles.familyDot}>
                        <FamIcon name="home" size={19} color={colors.gold} />
                      </View>
                    )}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.text}>
                      {text}
                      {!!tail && <Text style={styles.tail}>{`  ${tail}`}</Text>}
                    </Text>
                    {item.kind === "added" && Array.isArray(item.extra) && (item.count ?? 0) > 1 && (
                      <Text style={styles.titles} numberOfLines={1}>
                        {(item.extra as string[]).join(" · ")}
                      </Text>
                    )}
                    <View style={styles.reactions}>
                      {REACTIONS.map((emoji) => {
                        const r = item.reactions.find((x) => x.emoji === emoji);
                        const mine = !!r?.users.includes(userId);
                        const count = r?.users.length ?? 0;
                        return (
                          <Pressable
                            key={emoji}
                            onPress={() => toggle(item, emoji)}
                            hitSlop={4}
                            style={[styles.react, mine && styles.reactOn, !count && styles.reactIdle]}
                            accessibilityRole="button"
                            accessibilityState={{ selected: mine }}
                            accessibilityLabel={`${REACTION_META[emoji].label} ${count}${r ? ` from ${r.users.map((u) => metaFor(u).label).join(", ")}` : ""}`}
                          >
                            <FamIcon name={REACTION_META[emoji].icon} size={15} color={REACTION_META[emoji].color} strokeWidth={mine ? 2.2 : 1.6} />
                            {count > 0 && (
                              <Animated.Text key={count} entering={ZoomIn.duration(160)} style={[styles.reactCount, mine && { color: tc(colors.sageDark) }]}>
                                {count}
                              </Animated.Text>
                            )}
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                  {item.book && <MiniCover book={item.book} width={40} />}
                </View>
              </Animated.View>
            );
          })}
          {items.length > shown && (
            <Pressable onPress={() => setShown((n) => n + PAGE)} style={styles.more} accessibilityRole="button">
              <Text style={styles.moreText}>Show more</Text>
            </Pressable>
          )}
        </View>
      )}
    </FunCard>
  );
}

const styles = themedStyles(() => ({
  skeleton: { height: 64, borderRadius: 14, backgroundColor: "rgba(15,23,42,0.06)" },
  empty: { alignItems: "center", gap: 6, paddingVertical: 12 },
  emptyText: { fontSize: 13.5, lineHeight: 19, color: colors.slate500, textAlign: "center", maxWidth: 280 },
  day: {
    marginTop: 14,
    marginBottom: 2,
    fontSize: 11.5,
    letterSpacing: 1.5,
    fontWeight: "700",
    color: colors.slate400,
    textTransform: "uppercase",
  },
  item: {
    flexDirection: "row",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(15,23,42,0.06)",
  },
  avatarCol: { paddingTop: 2 },
  familyDot: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f6efdc",
  },
  text: { fontSize: 14.5, lineHeight: 20, color: colors.navy },
  tail: { color: colors.gold, fontWeight: "700" },
  titles: { marginTop: 2, fontSize: 12.5, color: colors.slate500, fontFamily: fonts.serifItalic },
  reactions: { flexDirection: "row", gap: 6, marginTop: 8, flexWrap: "wrap" },
  react: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 28,
    paddingHorizontal: 8,
    borderRadius: 14,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
  },
  reactIdle: { opacity: 0.55 },
  reactOn: { backgroundColor: colors.sageSoft, borderColor: colors.sage, opacity: 1 },
  reactCount: { fontSize: 12, fontWeight: "700", color: colors.slate600 },
  more: { alignSelf: "center", marginTop: 12, paddingHorizontal: 16, paddingVertical: 8 },
  moreText: { fontSize: 14, fontWeight: "600", color: colors.sageDark },
}));
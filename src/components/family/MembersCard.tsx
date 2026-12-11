// src/components/family/MembersCard.tsx
// Everyone in the family. Tap someone to see only their books; tap again for everyone.

import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
  FALLBACK_META,
  formatDate,
  type Member,
  type MemberMeta,
} from "@/lib/family";
import { Pressable, Text, View } from "react-native";
import Avatar from "./Avatar";

export default function MembersCard({
  members,
  meta,
  founderId,
  counts,
  selected,
  onSelect,
}: {
  members: Member[];
  meta: Record<string, MemberMeta>;
  founderId: string;
  counts: Record<string, number>;
  selected: string;
  onSelect: (id: string) => void;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.h2} accessibilityRole="header">
        Members
      </Text>
      <View style={{ gap: 2, marginTop: 12 }}>
        {members.map((member) => {
          const m = meta[member.user_id] ?? FALLBACK_META;
          const count = counts[member.user_id] ?? 0;
          const active = selected === member.user_id;
          return (
            <Pressable
              key={member.user_id}
              onPress={() => onSelect(active ? "all" : member.user_id)}
              style={({ pressed }) => [
                styles.row,
                (active || pressed) && { backgroundColor: bg(colors.cream) },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`${m.name}${m.isMe ? ", you" : ""}, ${count} ${count === 1 ? "book" : "books"}. ${active ? "Showing only their books. Tap to show everyone." : "Tap to show only their books."}`}
            >
              <Avatar
                name={m.name}
                color={tc(m.color)}
                imageUrl={m.avatarUrl}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <View style={styles.nameRow}>
                  <Text style={styles.name} numberOfLines={1}>
                    {m.name}
                  </Text>
                  {m.isMe && (
                    <View style={styles.you}>
                      <Text style={styles.youText}>You</Text>
                    </View>
                  )}
                  {member.user_id === founderId && (
                    <Text style={styles.founder}>Founder</Text>
                  )}
                </View>
                <Text style={styles.joined}>
                  Joined {formatDate(member.joined_at)}
                </Text>
              </View>
              <Text style={styles.count}>
                {count} {count === 1 ? "book" : "books"}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: {
    borderRadius: 26,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
    padding: 18,
  },
  h2: {
    fontFamily: fonts.serif,
    fontSize: 24,
    lineHeight: 30,
    color: colors.navy,
  },
  row: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 10,
    borderRadius: 18,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  name: { flexShrink: 1, fontSize: 15, fontWeight: "600", color: colors.navy },
  you: {
    borderRadius: 8,
    backgroundColor: "rgba(216,208,227,0.6)",
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  youText: { fontSize: 10, color: colors.navy },
  founder: { fontSize: 11, color: colors.sage },
  joined: { fontSize: 12, color: colors.slate400, marginTop: 1 },
  count: { fontSize: 12, color: colors.slate500 },
}));
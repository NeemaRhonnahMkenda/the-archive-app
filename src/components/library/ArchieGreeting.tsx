// src/components/library/ArchieGreeting.tsx
// Archie at the top of the Library: his mood follows your day (read today, streak at risk,
// sleepy morning...), and tapping him or his speech bubble cycles through facts and tips.

import { useEffect, useMemo, useState } from "react";
import { AppState, Pressable, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";

import Archie from "@/components/archie/Archie";
import { colors, fonts, themedStyles } from "@/constants/archive";
import {
  buildGreeting,
  loadReadingPulse,
  type ReadingPulse,
} from "@/lib/discover";
import { onBookChange, type LibraryStats } from "@/lib/library";
import { supabase } from "@/lib/supabase";

export default function ArchieGreeting({
  userId,
  stats,
}: {
  userId: string | null;
  stats: LibraryStats | null;
}) {
  const [pulse, setPulse] = useState<ReadingPulse | null>(null);
  const [firstName, setFirstName] = useState<string | null>(null);
  const [line, setLine] = useState(0);
  const [clock, setClock] = useState(() => new Date());

  // Your first name, if your account has one
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const meta = data.user?.user_metadata as
        | { full_name?: string; name?: string }
        | undefined;
      const full = (meta?.full_name || meta?.name || "").trim();
      setFirstName(full ? full.split(/\s+/)[0].slice(0, 20) : null);
    });
  }, []);

  // Today's reading; refreshed when you come back to the app or a book changes
  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const refresh = () => {
      setClock(new Date());
      loadReadingPulse(userId).then((p) => alive && setPulse(p));
    };
    refresh();
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") refresh();
    });
    const off = onBookChange(refresh);
    return () => {
      alive = false;
      sub.remove();
      off();
    };
  }, [userId]);

  const greeting = useMemo(
    () => buildGreeting(stats, pulse, firstName, clock),
    [stats, pulse, firstName, clock],
  );

  // One message at a time: the headline first, then each fact. Archie's face matches
  // whichever message he's saying, so good news and bad news never share a bubble.
  const messages = useMemo(
    () => [{ text: greeting.headline, mood: greeting.mood }, ...greeting.lines],
    [greeting],
  );
  const index = line % messages.length;
  const current = messages[index];
  const next = () => setLine((n) => n + 1);

  // Start from the headline again when it changes (e.g. you just read and saved your streak)
  useEffect(() => {
    setLine(0);
  }, [greeting.headline]);

  return (
    <Animated.View entering={FadeInDown.duration(450)} style={styles.row}>
      <Archie mood={current.mood} size={74} onPress={next} />
      <Pressable
        onPress={next}
        style={({ pressed }) => [
          styles.bubble,
          pressed && { transform: [{ scale: 0.985 }] },
        ]}
        accessibilityRole="button"
        accessibilityLabel={current.text}
        accessibilityHint="Tap for Archie's next message"
      >
        {/* The bubble's tail, pointing at Archie */}
        <View style={styles.tail} />
        <Animated.Text
          key={`${index}-${current.text}`}
          entering={FadeIn.duration(260)}
          style={[styles.message, index === 0 && styles.messageFirst]}
          maxFontSizeMultiplier={1.3}
        >
          {current.text}
        </Animated.Text>
        <View style={styles.dots}>
          {messages.map((_, i) => (
            <View key={i} style={[styles.dot, index === i && styles.dotOn]} />
          ))}
          <Text style={styles.tapHint}>
            {index === messages.length - 1 ? "Tap to start again" : "Tap for more"}
          </Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 16,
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
  // Same size for every message, with room for three lines so the bubble doesn't jump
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
  tapHint: {
    marginLeft: "auto",
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.5,
    color: colors.sage,
  },
}));
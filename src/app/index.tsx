// src/app/index.tsx
// Landing page: what The Archive is, and the way in.

import { router } from "expo-router";
import { Pressable, ScrollView, Text, View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import Glow from "@/components/Glow";
import { ArrowRight, BookIcon, ClockIcon, PenIcon } from "@/components/Icons";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";

const FEATURES = [
  {
    title: "Catalog your collection",
    body: "Digitise your physical shelves. Sort books by what you own, what you've finished and what's waiting on your wishlist.",
    Icon: BookIcon,
    tint: colors.sageSoft,
    ink: colors.sage,
  },
  {
    title: "Log your sessions",
    body: "Measure your reading life in pages and hours, not streaks. See your pace and habits over time, without the pressure.",
    Icon: ClockIcon,
    tint: colors.lilacSoft,
    ink: colors.lilac,
  },
  {
    title: "Journal & reflect",
    body: "Leave thoughtful ratings, keep favourite quotes and write reviews that remind you exactly how a book moved you.",
    Icon: PenIcon,
    tint: "#f1f5f9",
    ink: colors.navy,
  },
];

// A small stack of covers, so the hero isn't just text
function CoverStack() {
  const covers = [
    {
      bg: colors.lilac,
      rotate: "-9deg",
      left: 0,
      top: 14,
      title: "Letters\nHome",
    },
    {
      bg: colors.sage,
      rotate: "7deg",
      left: 92,
      top: 10,
      title: "The Quiet\nYear",
    },
    {
      bg: colors.navy,
      rotate: "0deg",
      left: 46,
      top: 0,
      title: "The\nArchive",
    },
  ];
  return (
    <View
      style={styles.coverStack}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      {covers.map((c) => (
        <View
          key={c.title}
          style={[
            styles.cover,
            {
              backgroundColor: bg(c.bg),
              left: c.left,
              top: c.top,
              transform: [{ rotate: c.rotate }],
            },
          ]}
        >
          <Text style={styles.coverEyebrow}>THE ARCHIVE</Text>
          <Text style={styles.coverTitle}>{c.title}</Text>
          <View style={styles.coverRule} />
        </View>
      ))}
    </View>
  );
}

function PrimaryButton({
  label,
  onPress,
}: {
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.primary,
        pressed && styles.primaryPressed,
      ]}
      android_ripple={{
        color: tc("rgba(255,255,255,0.15)"),
        borderless: false,
      }}
    >
      <Text style={styles.primaryText}>{label}</Text>
      <ArrowRight size={20} color={tc(colors.cream)} />
    </Pressable>
  );
}

export default function Landing() {
  const goToLogin = () => router.push("/login");

  return (
    <View style={styles.screen}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        {/* Top bar */}
        <View style={styles.topBar}>
          <Text style={styles.wordmark}>The Archive</Text>
          <Pressable
            onPress={goToLogin}
            hitSlop={12}
            accessibilityRole="link"
            style={({ pressed }) => [
              styles.signIn,
              pressed && { opacity: 0.6 },
            ]}
          >
            <Text style={styles.signInText}>Sign in</Text>
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
        >
          {/* Hero */}
          <Animated.View
            entering={FadeInDown.duration(600)}
            style={styles.hero}
          >
            <CoverStack />

            <Text style={styles.eyebrow}>YOUR READING LIFE</Text>
            <Text style={styles.title} accessibilityRole="header">
              A quiet space for your{" "}
              <Text style={styles.titleAccent}>literary life.</Text>
            </Text>
            <Text style={styles.lead}>
              Curate your collection, log your reading hours and journal your
              thoughts. A beautifully crafted archive for the intentional
              reader.
            </Text>

            <PrimaryButton label="Open your Archive" onPress={goToLogin} />
            <Text style={styles.subtle}>
              Free to use. Your notes stay private.
            </Text>
          </Animated.View>

          {/* Features */}
          <View style={styles.features}>
            {FEATURES.map(({ title, body, Icon, tint, ink }, i) => (
              <Animated.View
                key={title}
                entering={FadeInDown.delay(150 + i * 100).duration(550)}
                style={styles.card}
              >
                <View style={[styles.iconTile, { backgroundColor: bg(tint) }]}>
                  <Icon size={22} color={tc(ink)} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>{title}</Text>
                  <Text style={styles.cardBody}>{body}</Text>
                </View>
              </Animated.View>
            ))}
          </View>

          {/* Closing */}
          <Animated.View
            entering={FadeInDown.delay(500).duration(550)}
            style={styles.closing}
          >
            <Text style={styles.quote}>
              &ldquo;A reader lives a thousand lives before he dies.&rdquo;
            </Text>
            <Text style={styles.quoteBy}>George R. R. Martin</Text>
            <PrimaryButton label="Start your archive" onPress={goToLogin} />
          </Animated.View>
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: colors.cream },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 24,
    paddingVertical: 12,
  },
  wordmark: { fontFamily: fonts.serif, fontSize: 20, color: colors.navy },
  signIn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: "rgba(255,255,255,0.7)",
  },
  signInText: { fontSize: 14, fontWeight: "500", color: colors.navy },

  content: { paddingHorizontal: 24, paddingBottom: 48 },

  hero: { alignItems: "center", paddingTop: 24, paddingBottom: 40 },
  coverStack: { width: 176, height: 150, marginBottom: 28 },
  cover: {
    position: "absolute",
    width: 84,
    height: 126,
    borderRadius: 6,
    padding: 9,
    justifyContent: "space-between",
    shadowColor: colors.navy,
    shadowOpacity: 0.22,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  coverEyebrow: {
    fontSize: 6,
    letterSpacing: 1.2,
    color: "rgba(253,250,243,0.6)",
  },
  coverTitle: {
    fontFamily: fonts.serif,
    fontSize: 13,
    lineHeight: 16,
    color: colors.cream,
  },
  coverRule: {
    height: 2,
    width: 22,
    borderRadius: 2,
    backgroundColor: colors.goldLight,
    opacity: 0.8,
  },

  eyebrow: {
    fontSize: 12,
    letterSpacing: 3,
    fontWeight: "600",
    color: colors.sage,
    marginBottom: 12,
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 40,
    lineHeight: 46,
    color: colors.navy,
    textAlign: "center",
  },
  titleAccent: { fontFamily: fonts.serifItalic, color: colors.sage },
  lead: {
    marginTop: 18,
    marginBottom: 30,
    fontSize: 17,
    lineHeight: 27,
    color: colors.slate600,
    textAlign: "center",
    maxWidth: 520,
  },

  primary: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    height: 56,
    paddingHorizontal: 32,
    borderRadius: 999,
    backgroundColor: colors.sage,
    alignSelf: "stretch",
    overflow: "hidden",
    shadowColor: colors.sage,
    shadowOpacity: 0.35,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  primaryPressed: { backgroundColor: "#6b826c", transform: [{ scale: 0.98 }] },
  primaryText: { fontSize: 17, fontWeight: "600", color: colors.cream },
  subtle: { marginTop: 12, fontSize: 13, color: colors.slate400 },

  features: {
    gap: 14,
    paddingTop: 32,
    borderTopWidth: 1,
    borderTopColor: colors.hairline,
  },
  card: {
    flexDirection: "row",
    gap: 16,
    padding: 18,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.75)",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
  },
  iconTile: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  cardTitle: {
    fontFamily: fonts.serif,
    fontSize: 20,
    color: colors.navy,
    marginBottom: 6,
  },
  cardBody: { fontSize: 15, lineHeight: 23, color: colors.slate600 },

  closing: { alignItems: "center", paddingTop: 44 },
  quote: {
    fontFamily: fonts.serifItalic,
    fontSize: 22,
    lineHeight: 30,
    color: colors.navy,
    textAlign: "center",
    paddingHorizontal: 8,
  },
  quoteBy: {
    marginTop: 10,
    marginBottom: 26,
    fontSize: 13,
    letterSpacing: 1,
    color: colors.slate500,
  },
}));
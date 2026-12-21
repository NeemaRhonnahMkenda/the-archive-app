// src/components/family/fun/ui.tsx
// Small shared pieces for the Family page's Together and Share tabs:
// cards, headings, buttons, chips, a member avatar with progress ring and streak flame, and mini covers.

import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, Text, View, type StyleProp, type ViewStyle } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";

import Avatar from "@/components/family/Avatar";
import BookCover from "@/components/library/BookCover";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import type { MemberMeta } from "@/lib/family";
import { isMilestone, type MiniBook } from "@/lib/familyFun";
import { coverSources } from "@/lib/library";
import { FamIcon, type FamIconName } from "./icons";

// ------------------------------------------------------------
// Card + heading
// ------------------------------------------------------------

export function FunCard({
  children,
  tone = "plain",
  delay = 0,
  style,
}: {
  children: ReactNode;
  tone?: "plain" | "gold" | "sage" | "lilac" | "navy";
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Animated.View
      entering={FadeInDown.delay(delay).duration(380)}
      style={[styles.card, tone !== "plain" && styles[tone], style]}
    >
      {children}
    </Animated.View>
  );
}

export function CardHead({
  icon,
  title,
  sub,
  right,
  light,
}: {
  icon?: FamIconName;
  title: string;
  sub?: string;
  right?: ReactNode;
  light?: boolean;
}) {
  return (
    <View style={styles.head}>
      {!!icon && (
        <View style={[styles.headIcon, light && { backgroundColor: bg("rgba(255,255,255,0.1)") }]}>
          <FamIcon name={icon} size={19} color={light ? colors.goldLight : colors.sageDark} />
        </View>
      )}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.title, light && { color: tc(colors.cream) }]} accessibilityRole="header">
          {title}
        </Text>
        {!!sub && <Text style={[styles.sub, light && { color: tc("rgba(253,250,243,0.7)") }]}>{sub}</Text>}
      </View>
      {right}
    </View>
  );
}

// ------------------------------------------------------------
// Buttons and chips
// ------------------------------------------------------------

export function FunButton({
  label,
  onPress,
  kind = "sage",
  small,
  busy,
  disabled,
  style,
  hint,
}: {
  label: string;
  onPress: () => void;
  kind?: "sage" | "navy" | "gold" | "outline" | "ghost";
  small?: boolean;
  busy?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  hint?: string;
}) {
  const dark = kind === "sage" || kind === "navy" || kind === "gold";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.btn,
        small && styles.btnSmall,
        styles[`btn_${kind}`],
        (pressed || busy) && { opacity: 0.8 },
        disabled && { opacity: 0.45 },
        style,
      ]}
      accessibilityRole="button"
      accessibilityHint={hint}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
    >
      {busy ? (
        <ActivityIndicator size="small" color={tc(dark ? "#fff" : colors.navy)} />
      ) : (
        <Text
          style={[styles.btnText, small && { fontSize: 13 }, { color: tc(dark ? (kind === "navy" ? colors.cream : "#fff") : colors.navy) }]}
          numberOfLines={1}
          maxFontSizeMultiplier={1.2}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Chip({
  label,
  active,
  onPress,
  muted,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
  muted?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipOn, muted && !active && { opacity: 0.5 }]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <Text style={[styles.chipText, active && styles.chipTextOn]} maxFontSizeMultiplier={1.2}>
        {label}
      </Text>
    </Pressable>
  );
}

// ------------------------------------------------------------
// Member avatar: progress ring (current book) + streak flame
// ------------------------------------------------------------

export function Flame({ size = 14, gold }: { size?: number; gold?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M12 2c1 3.5 5 5.6 5 10.6A5 5 0 0 1 12 22a5 5 0 0 1-5-5.2c0-2.6 1.6-4 2.6-5.3.3 1.7 1 2.6 2 3 .1-3.5-1.2-6 .4-12.5z"
        fill={gold ? "#e8c873" : "#f08a3c"}
        stroke={tc(colors.navy)}
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function MemberRing({
  meta,
  avatarSize = "lg",
  progress,
  streak = 0,
  readToday,
  dim,
}: {
  meta: MemberMeta;
  avatarSize?: "md" | "lg";
  progress?: number | null; // 0..1 of their current book
  streak?: number;
  readToday?: boolean;
  dim?: boolean;
}) {
  const stroke = 4;
  const gap = 2;
  const inner = avatarSize === "lg" ? 48 : 40;
  const size = inner + (stroke + gap) * 2;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const gold = isMilestone(streak);
  return (
    <View style={{ width: size, height: size, opacity: dim ? 0.6 : 1 }}>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={tc("rgba(15,23,42,0.1)")} strokeWidth={stroke} fill="none" />
        {progress != null && progress > 0 && (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            stroke={tc(meta.color)}
            strokeWidth={stroke}
            fill="none"
            strokeDasharray={`${c * progress} ${c}`}
            strokeLinecap="round"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      <View style={{ position: "absolute", left: stroke + gap, top: stroke + gap }}>
        <Avatar name={meta.name} color={tc(meta.color)} imageUrl={meta.avatarUrl} size={avatarSize} />
      </View>
      {streak > 0 && (
        <View
          style={[styles.flame, gold && styles.flameGold, { right: -6, bottom: -4 }]}
          accessibilityLabel={`${streak}-day streak`}
        >
          <Flame size={12} gold={gold} />
          <Text style={[styles.flameText, gold && { color: tc(colors.navy) }]}>{streak}</Text>
        </View>
      )}
      {readToday && (
        <View style={styles.todayDot} accessibilityLabel="Read today">
          <FamIcon name="check" size={11} color="#ffffff" strokeWidth={3} />
        </View>
      )}
    </View>
  );
}

// ------------------------------------------------------------
// Covers
// ------------------------------------------------------------

export function MiniCover({ book, width = 44, radius = 5 }: { book: MiniBook; width?: number; radius?: number }) {
  return (
    <View style={[styles.cover, { width, borderRadius: radius }]}>
      <BookCover
        sources={coverSources({ cover_url: book.cover_url, custom_cover_path: book.custom_cover_path ?? null })}
        title={book.title}
        author={book.author}
        tiny
      />
    </View>
  );
}

// ------------------------------------------------------------
// Edit / delete row for plans you made (challenges, clubs, read-alongs)
// ------------------------------------------------------------

export type OwnerAction = { label: string; icon: FamIconName; onPress: () => void; danger?: boolean };

export function OwnerActions({
  actions,
  light,
  center,
}: {
  actions: OwnerAction[];
  light?: boolean;
  center?: boolean;
}) {
  return (
    <View style={[styles.ownerRow, center && { justifyContent: "center" }]}>
      {actions.map((a) => {
        const color = a.danger
          ? light
            ? "#f0a99b"
            : "#b0563f"
          : light
            ? "rgba(253,250,243,0.8)"
            : colors.slate600;
        return (
          <Pressable
            key={a.label}
            onPress={a.onPress}
            hitSlop={6}
            style={({ pressed }) => [
              styles.ownerBtn,
              light && styles.ownerBtnLight,
              pressed && { opacity: 0.6 },
            ]}
            accessibilityRole="button"
            accessibilityLabel={a.label}
          >
            <FamIcon name={a.icon} size={14} color={color} strokeWidth={1.8} />
            <Text style={[styles.ownerText, { color: tc(color) }]} maxFontSizeMultiplier={1.2}>
              {a.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return <Text style={styles.empty}>{text}</Text>;
}

const styles = themedStyles(() => ({
  ownerRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  ownerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 32,
    paddingHorizontal: 11,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: "rgba(255,255,255,0.6)",
  },
  ownerBtnLight: { borderColor: "rgba(253,250,243,0.2)", backgroundColor: "rgba(255,255,255,0.06)" },
  ownerText: { fontSize: 12.5, fontWeight: "600" },
  card: {
    marginTop: 16,
    padding: 16,
    borderRadius: 24,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
  },
  gold: { backgroundColor: "#f6efdc", borderColor: "rgba(198,154,61,0.35)" },
  sage: { backgroundColor: "#eef3ee", borderColor: "rgba(122,148,124,0.35)" },
  lilac: { backgroundColor: "#f4f0f8", borderColor: "rgba(154,134,185,0.35)" },
  navy: { backgroundColor: colors.navy, borderColor: colors.navy },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  headIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(122,148,124,0.14)",
  },
  title: { fontFamily: fonts.serif, fontSize: 19, lineHeight: 24, color: colors.navy },
  sub: { marginTop: 1, fontSize: 12.5, lineHeight: 17, color: colors.slate500 },
  btn: {
    height: 46,
    borderRadius: 23,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  btnSmall: { height: 36, borderRadius: 18, paddingHorizontal: 13 },
  btn_sage: { backgroundColor: colors.sage },
  btn_navy: { backgroundColor: colors.navy },
  btn_gold: { backgroundColor: colors.gold },
  btn_outline: { backgroundColor: colors.field, borderWidth: 1, borderColor: "rgba(15,23,42,0.12)" },
  btn_ghost: { backgroundColor: "rgba(15,23,42,0.05)" },
  btnText: { fontSize: 14.5, fontWeight: "700" },
  chip: {
    height: 34,
    paddingHorizontal: 13,
    borderRadius: 999,
    justifyContent: "center",
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
  },
  chipOn: { backgroundColor: colors.navy, borderColor: colors.navy },
  chipText: { fontSize: 13, fontWeight: "500", color: colors.slate600 },
  chipTextOn: { color: colors.cream, fontWeight: "600" },
  flame: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 1,
    paddingLeft: 3,
    paddingRight: 5,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.navy,
    borderWidth: 1.5,
    borderColor: colors.cream,
  },
  flameGold: { backgroundColor: colors.goldLight },
  flameText: { fontSize: 11, fontWeight: "800", color: "#fff" },
  todayDot: {
    position: "absolute",
    left: -3,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.sage,
    borderWidth: 1.5,
    borderColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
  },
  cover: { aspectRatio: 2 / 3, overflow: "hidden", backgroundColor: "#e9e4d9" },
  empty: { marginTop: 12, fontSize: 13.5, lineHeight: 19, color: colors.slate500 },
}));
// src/components/reading/ShelfSection.tsx
// One shelf: coloured dot, title, count and a line underneath; can start folded away.

import { bg, colors, fonts, themedStyles } from "@/constants/archive";
import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";

type Props = {
  title: string;
  count: number;
  dot: string;
  subtitle?: ReactNode;
  toolbar?: ReactNode;
  defaultOpen?: boolean;
  onLayout?: (y: number) => void;
  children: ReactNode;
};

export default function ShelfSection({
  title,
  count,
  dot,
  subtitle,
  toolbar,
  defaultOpen = true,
  onLayout,
  children,
}: Props) {
  const [open, setOpen] = useState(defaultOpen);
  const foldable = !defaultOpen;

  const heading = (
    <View style={styles.head}>
      <View style={styles.titleRow}>
        <View style={[styles.dot, { backgroundColor: bg(dot) }]} />
        <Text style={styles.title} maxFontSizeMultiplier={1.3}>
          {title}
        </Text>
        <View style={styles.count}>
          <Text style={styles.countText} maxFontSizeMultiplier={1.2}>
            {count}
          </Text>
        </View>
        {foldable && <Text style={styles.chev}>{open ? "–" : "+"}</Text>}
      </View>
      {!!subtitle &&
        (typeof subtitle === "string" ? (
          <Text style={styles.subtitle}>{subtitle}</Text>
        ) : (
          subtitle
        ))}
    </View>
  );

  return (
    <View onLayout={(e) => onLayout?.(e.nativeEvent.layout.y)}>
      {foldable ? (
        <Pressable
          onPress={() => setOpen((o) => !o)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          style={({ pressed }) => pressed && { opacity: 0.7 }}
        >
          {heading}
        </Pressable>
      ) : (
        heading
      )}
      {open && (
        <>
          {toolbar && <View style={{ marginTop: 12 }}>{toolbar}</View>}
          <View style={{ marginTop: 16 }}>{children}</View>
        </>
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  head: { gap: 4 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  dot: { width: 9, height: 9, borderRadius: 5 },
  title: {
    flexShrink: 1,
    fontFamily: fonts.serif,
    fontSize: 24,
    lineHeight: 31,
    color: colors.navy,
  },
  count: {
    minWidth: 26,
    minHeight: 22,
    paddingHorizontal: 8,
    borderRadius: 11,
    backgroundColor: "rgba(15,23,42,0.06)",
    alignItems: "center",
    justifyContent: "center",
  },
  countText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.slate600,
    includeFontPadding: false,
  },
  chev: {
    marginLeft: "auto",
    fontSize: 22,
    color: colors.slate400,
    width: 24,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.slate500,
    marginLeft: 19,
  },
}));
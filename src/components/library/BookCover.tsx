// src/components/library/BookCover.tsx
// A book cover that tries each image in turn, then falls back to a navy "The Archive" cover.

import { colors, fonts, themedStyles } from "@/constants/archive";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

export default function BookCover({
  sources,
  title,
  author,
  compact = false,
  tiny = false,
}: {
  sources: string[];
  title: string;
  author: string | null;
  compact?: boolean;
  tiny?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const key = sources.join("|");
  useEffect(() => setIndex(0), [key]);

  const src = sources[index];
  if (src) {
    return (
      <Image
        source={src}
        style={StyleSheet.absoluteFill}
        contentFit="cover"
        transition={200}
        cachePolicy="memory-disk"
        recyclingKey={src}
        onError={() => setIndex((i) => i + 1)}
        accessibilityLabel={`Cover of ${title}`}
      />
    );
  }

  // Very small covers (thumbnails): no text, just the navy cover and its gold rule
  if (tiny) {
    return (
      <View
        style={[
          StyleSheet.absoluteFill,
          styles.placeholder,
          { padding: 5, justifyContent: "flex-end" },
        ]}
        accessibilityLabel={`Cover of ${title}`}
      >
        <View style={[styles.rule, { width: 10 }]} />
      </View>
    );
  }

  return (
    <View
      style={[
        StyleSheet.absoluteFill,
        styles.placeholder,
        compact && { padding: 8 },
      ]}
    >
      <Text style={styles.brand}>THE ARCHIVE</Text>
      <View>
        <Text
          style={[styles.title, compact && { fontSize: 12, lineHeight: 15 }]}
          numberOfLines={4}
        >
          {title}
        </Text>
        {!!author && !compact && (
          <Text style={styles.author} numberOfLines={2}>
            {author}
          </Text>
        )}
      </View>
      <View style={styles.rule} />
    </View>
  );
}

const styles = themedStyles(() => ({
  placeholder: {
    backgroundColor: colors.navy,
    padding: 10,
    justifyContent: "space-between",
  },
  brand: { fontSize: 6, letterSpacing: 1.4, color: "rgba(253,250,243,0.5)" },
  title: {
    fontFamily: fonts.serif,
    fontSize: 14,
    lineHeight: 17,
    color: colors.cream,
  },
  author: { marginTop: 4, fontSize: 10, color: "rgba(253,250,243,0.6)" },
  rule: {
    height: 2,
    width: 18,
    borderRadius: 2,
    backgroundColor: colors.goldLight,
    opacity: 0.8,
  },
}));
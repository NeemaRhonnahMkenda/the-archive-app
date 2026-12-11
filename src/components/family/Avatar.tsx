// src/components/family/Avatar.tsx
// A member's picture, or their initials on their colour if there's no picture.

import { bg, colors, tc, themedStyles } from "@/constants/archive";
import { initials } from "@/lib/family";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { Text, View } from "react-native";

const SIZES = { sm: 24, md: 40, lg: 48 } as const;

export default function Avatar({
  name,
  color,
  imageUrl,
  size = "md",
  ring = false,
}: {
  name: string;
  color: string;
  imageUrl?: string | null;
  size?: keyof typeof SIZES;
  ring?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [imageUrl]);
  const d = SIZES[size];
  const box = [
    { width: d, height: d, borderRadius: d / 2 },
    ring && styles.ring,
  ];
  const src =
    imageUrl && !failed ? imageUrl.replace(/^http:\/\//i, "https://") : null;

  if (src)
    return (
      <Image
        source={{ uri: src }}
        style={[box, { backgroundColor: bg("#e2e8f0") }]}
        contentFit="cover"
        onError={() => setFailed(true)}
        accessibilityIgnoresInvertColors
        accessible={false}
      />
    );

  return (
    <View
      style={[
        box,
        {
          backgroundColor: bg(color),
          alignItems: "center",
          justifyContent: "center",
        },
      ]}
      accessible={false}
    >
      <Text
        style={{
          color: tc("#fff"),
          fontWeight: "700",
          fontSize: d * 0.36,
          includeFontPadding: false,
        }}
        maxFontSizeMultiplier={1}
      >
        {initials(name)}
      </Text>
    </View>
  );
}

const styles = themedStyles(() => ({
  ring: { borderWidth: 2, borderColor: colors.cream },
}));
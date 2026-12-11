// src/components/profile/UserAvatar.tsx
// Your picture, or your initials on navy when there isn't one (or it fails to load).

import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import { safeAvatarUrl } from "@/lib/profile";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View } from "react-native";

export function initialsFor(nameOrEmail: string) {
  return (
    nameOrEmail
      .replace(/[^a-zA-Z0-9]/g, "")
      .slice(0, 2)
      .toUpperCase() || "?"
  );
}

export default function UserAvatar({
  url,
  label,
  size,
  busy = false,
  ring = false,
  background = colors.navy,
}: {
  url: string | null;
  label: string;
  size: number;
  busy?: boolean;
  ring?: boolean;
  background?: string;
}) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [url]);
  const src = !failed ? safeAvatarUrl(url) : null;

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: bg(background),
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
        },
        ring && styles.ring,
      ]}
    >
      {src ? (
        <Image
          source={{ uri: src }}
          style={{ width: "100%", height: "100%" }}
          contentFit="cover"
          transition={150}
          onError={() => setFailed(true)}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <Text
          style={{
            fontFamily: fonts.serif,
            fontSize: size * 0.36,
            color: tc(colors.cream),
            includeFontPadding: false,
          }}
          maxFontSizeMultiplier={1}
        >
          {initialsFor(label)}
        </Text>
      )}
      {busy && (
        <View style={styles.busy}>
          <ActivityIndicator color={tc("#fff")} />
        </View>
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  ring: { borderWidth: 4, borderColor: "#fff" },
  busy: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15,23,42,0.5)",
    alignItems: "center",
    justifyContent: "center",
  },
}));
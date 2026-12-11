// src/components/profile/AvatarSheet.tsx
// Take a photo, choose one, or remove your picture. Photos are cropped square.

import Sheet from "@/components/book/Sheet";
import { bg, colors, tc, themedStyles } from "@/constants/archive";
import { showAlert } from "@/lib/dialog";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";

// "Compatible" makes iPhones hand over HEIC photos as JPEG, which every browser can show
const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  allowsEditing: true,
  aspect: [1, 1],
  quality: 0.8,
  preferredAssetRepresentationMode:
    ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
};

type Props = {
  open: boolean;
  hasPicture: boolean;
  onClose: () => void;
  onPicked: (file: { uri: string; fileSize?: number | null }) => Promise<void>;
  onRemove: () => void;
};

export default function AvatarSheet({
  open,
  hasPicture,
  onClose,
  onPicked,
  onRemove,
}: Props) {
  const [busy, setBusy] = useState<"camera" | "library" | null>(null);

  async function pick(source: "camera" | "library") {
    const perm =
      source === "camera"
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      showAlert(
        source === "camera" ? "Camera access is off" : "Photo access is off",
        "You can turn it on for The Archive in your phone's settings.",
      );
      return;
    }
    const result =
      source === "camera"
        ? await ImagePicker.launchCameraAsync({
            ...OPTIONS,
            cameraType: ImagePicker.CameraType.front,
          })
        : await ImagePicker.launchImageLibraryAsync(OPTIONS);
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    // Big photos are fine: they're shrunk to a small JPEG before upload
    setBusy(source);
    try {
      onClose();
      await onPicked({ uri: asset.uri, fileSize: asset.fileSize });
    } finally {
      setBusy(null);
    }
  }

  const rows = [
    {
      key: "camera" as const,
      title: "Take a photo",
      hint: "Use your front camera",
      icon: "◉",
    },
    {
      key: "library" as const,
      title: "Choose from your photos",
      hint: "Any photo: it's resized for you",
      icon: "▦",
    },
  ];

  return (
    <Sheet
      open={open}
      title={hasPicture ? "Change your picture" : "Add a picture"}
      subtitle="Your family sees it next to your books. You can crop it square."
      onClose={busy ? () => {} : onClose}
    >
      <View style={{ gap: 8 }}>
        {rows.map((r) => (
          <Pressable
            key={r.key}
            onPress={() => pick(r.key)}
            disabled={!!busy}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}
            accessibilityRole="button"
          >
            <View style={styles.icon}>
              {busy === r.key ? (
                <ActivityIndicator color={tc(colors.sage)} />
              ) : (
                <Text style={styles.iconText}>{r.icon}</Text>
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>{r.title}</Text>
              <Text style={styles.hint}>{r.hint}</Text>
            </View>
          </Pressable>
        ))}
        {hasPicture && (
          <Pressable
            onPress={() => {
              onClose();
              setTimeout(onRemove, 300);
            }}
            disabled={!!busy}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.75 }]}
            accessibilityRole="button"
          >
            <View style={[styles.icon, { backgroundColor: bg("#fbefed") }]}>
              <Text style={[styles.iconText, { color: tc("#a14e43") }]}>×</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: tc("#a14e43") }]}>
                Remove picture
              </Text>
              <Text style={styles.hint}>Your initials show instead</Text>
            </View>
          </Pressable>
        )}
      </View>
    </Sheet>
  );
}

const styles = themedStyles(() => ({
  row: {
    minHeight: 62,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 12,
    borderRadius: 18,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.sageSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  iconText: { fontSize: 18, color: colors.sageDark },
  title: { fontSize: 15, fontWeight: "600", color: colors.navy },
  hint: { marginTop: 1, fontSize: 12.5, color: colors.slate400 },
}));
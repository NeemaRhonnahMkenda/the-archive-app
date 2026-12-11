// src/components/book/CoverPhotoSheet.tsx
// Take a photo of your own copy, pick one from your photos, or go back to the catalogue cover.

import { bg, colors, tc, themedStyles } from "@/constants/archive";
import { MAX_COVER_BYTES } from "@/lib/book";
import { showAlert } from "@/lib/dialog";
import * as ImagePicker from "expo-image-picker";
import { useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import Sheet from "./Sheet";

export type PickedImage = {
  uri: string;
  mimeType?: string | null;
  fileSize?: number | null;
};

type Props = {
  open: boolean;
  hasCustomCover: boolean;
  onClose: () => void;
  onPicked: (img: PickedImage) => Promise<void>;
  onRemove: () => Promise<void>;
};

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  allowsEditing: true,
  aspect: [2, 3],
  quality: 0.85,
};

export default function CoverPhotoSheet({
  open,
  hasCustomCover,
  onClose,
  onPicked,
  onRemove,
}: Props) {
  const [busy, setBusy] = useState<"camera" | "library" | "remove" | null>(
    null,
  );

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
        ? await ImagePicker.launchCameraAsync(OPTIONS)
        : await ImagePicker.launchImageLibraryAsync(OPTIONS);
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    if (asset.fileSize && asset.fileSize > MAX_COVER_BYTES) {
      showAlert("That image is too big", "Choose one under 5 MB.");
      return;
    }
    setBusy(source);
    try {
      await onPicked({
        uri: asset.uri,
        mimeType: asset.mimeType,
        fileSize: asset.fileSize,
      });
      onClose();
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    setBusy("remove");
    try {
      await onRemove();
      onClose();
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet
      open={open}
      title={hasCustomCover ? "Change cover photo" : "Add a cover photo"}
      subtitle="Use a photo of your own copy. Only you will see it."
      onClose={busy ? () => {} : onClose}
    >
      <View style={{ gap: 10 }}>
        <Row
          icon={<CameraGlyph />}
          label="Take a photo"
          busy={busy === "camera"}
          disabled={!!busy}
          onPress={() => pick("camera")}
        />
        <Row
          icon={<ImageGlyph />}
          label="Choose from your photos"
          busy={busy === "library"}
          disabled={!!busy}
          onPress={() => pick("library")}
        />
        {hasCustomCover && (
          <Row
            icon={<Text style={{ fontSize: 18, color: tc("#a14e43") }}>×</Text>}
            label="Remove my photo"
            danger
            busy={busy === "remove"}
            disabled={!!busy}
            onPress={remove}
          />
        )}
      </View>
      <Text style={styles.note}>
        JPG, PNG or WebP, up to 5 MB. Without a photo we use the catalogue
        cover.
      </Text>
    </Sheet>
  );
}

function Row({
  icon,
  label,
  onPress,
  busy,
  disabled,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onPress: () => void;
  busy: boolean;
  disabled: boolean;
  danger?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.row,
        pressed && { opacity: 0.7 },
        disabled && !busy && { opacity: 0.5 },
      ]}
      accessibilityRole="button"
    >
      <View style={[styles.icon, danger && { backgroundColor: bg("#fbefed") }]}>
        {icon}
      </View>
      <Text style={[styles.label, danger && { color: tc("#a14e43") }]}>
        {label}
      </Text>
      {busy && <ActivityIndicator size="small" color={tc(colors.sage)} />}
    </Pressable>
  );
}

const CameraGlyph = () => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path
      d="M4 8h3l2-3h6l2 3h3v11H4z"
      stroke={tc(colors.sageDark)}
      strokeWidth={1.6}
      strokeLinejoin="round"
    />
    <Circle
      cx={12}
      cy={13}
      r={3.5}
      stroke={tc(colors.sageDark)}
      strokeWidth={1.6}
    />
  </Svg>
);
const ImageGlyph = () => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path
      d="M4 5h16v14H4z"
      stroke={tc(colors.sageDark)}
      strokeWidth={1.6}
      strokeLinejoin="round"
    />
    <Path
      d="M4 16l5-5 4 4 3-3 4 4"
      stroke={tc(colors.sageDark)}
      strokeWidth={1.6}
      strokeLinejoin="round"
    />
  </Svg>
);
export const SmallCamera = ({ color = colors.navy }: { color?: string }) => (
  <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
    <Path
      d="M4 8h3l2-3h6l2 3h3v11H4z"
      stroke={tc(color)}
      strokeWidth={1.8}
      strokeLinejoin="round"
    />
    <Circle cx={12} cy={13} r={3.5} stroke={tc(color)} strokeWidth={1.8} />
  </Svg>
);

const styles = themedStyles(() => ({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    height: 58,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.08)",
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.sageSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { flex: 1, fontSize: 15, fontWeight: "500", color: colors.navy },
  note: {
    marginTop: 14,
    fontSize: 12,
    lineHeight: 18,
    color: colors.slate400,
    textAlign: "center",
  },
}));
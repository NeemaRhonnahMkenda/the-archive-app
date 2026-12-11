// src/components/add/BarcodeScanner.tsx
// Camera view that reads the barcode on the back of a book (EAN-13, 978/979).
// Asks for the camera only when you tap "Start camera". Nothing is recorded.

import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import { isBookBarcode } from "@/lib/addBook";
import {
  CameraView,
  useCameraPermissions,
  type BarcodeScanningResult,
} from "expo-camera";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

type Props = {
  onScanned: (isbn: string) => void;
  busy?: boolean; // looking the book up
  onTypeInstead: () => void;
};

export default function BarcodeScanner({
  onScanned,
  busy,
  onTypeInstead,
}: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [started, setStarted] = useState(false);
  const [torch, setTorch] = useState(false);
  const [notice, setNotice] = useState("");
  const locked = useRef(false);
  const lastWrong = useRef("");

  // Unlock again once a lookup has finished (for example, "no book found")
  useEffect(() => {
    if (!busy) locked.current = false;
  }, [busy]);

  // Scan line moving up and down inside the frame
  const line = useSharedValue(0);
  useEffect(() => {
    line.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.inOut(Easing.quad) }),
      -1,
      true,
    );
  }, [line]);
  const lineStyle = useAnimatedStyle(() => ({
    top: `${12 + line.value * 76}%`,
  }));

  async function start() {
    setNotice("");
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) return;
    }
    setStarted(true);
  }

  function handleScan({ data }: BarcodeScanningResult) {
    if (locked.current || busy) return;
    const code = data.replace(/\D/g, "");
    if (!isBookBarcode(code)) {
      if (lastWrong.current !== code) {
        lastWrong.current = code;
        setNotice(
          "That barcode isn't an ISBN. Try the barcode on the back cover.",
        );
      }
      return;
    }
    locked.current = true;
    setNotice("");
    onScanned(code);
  }

  // ---------- Camera blocked ----------
  if (permission && !permission.granted && !permission.canAskAgain) {
    return (
      <View style={styles.box}>
        <View style={styles.center}>
          <CameraGlyph />
          <Text style={styles.centerTitle}>Camera access is off</Text>
          <Text style={styles.centerText}>
            Turn it on for The Archive in your phone&apos;s settings, or type
            the ISBN instead.
          </Text>
          <View style={styles.row}>
            <Pressable
              onPress={() => Linking.openSettings()}
              style={({ pressed }) => [
                styles.btnLight,
                pressed && { opacity: 0.8 },
              ]}
            >
              <Text style={styles.btnLightText}>Open settings</Text>
            </Pressable>
            <Pressable
              onPress={onTypeInstead}
              style={({ pressed }) => [
                styles.btnGhost,
                pressed && { opacity: 0.8 },
              ]}
            >
              <Text style={styles.btnGhostText}>Type ISBN</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  // ---------- Not started ----------
  if (!started || !permission?.granted) {
    return (
      <View style={styles.box}>
        <View style={styles.center}>
          <CameraGlyph />
          <Text style={styles.centerTitle}>Scan the barcode</Text>
          <Text style={styles.centerText}>
            Point your camera at the barcode on the back cover. Your phone will
            ask for camera access. Nothing is recorded.
          </Text>
          <Pressable
            onPress={start}
            style={({ pressed }) => [
              styles.btnLight,
              { marginTop: 16 },
              pressed && { opacity: 0.8 },
            ]}
            accessibilityRole="button"
          >
            <Text style={styles.btnLightText}>Start camera</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  // ---------- Scanning ----------
  return (
    <View>
      <View style={styles.box}>
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          barcodeScannerSettings={{ barcodeTypes: ["ean13"] }}
          onBarcodeScanned={busy ? undefined : handleScan}
        />
        {/* Frame */}
        <View pointerEvents="none" style={styles.frameWrap}>
          <View style={styles.frame}>
            {(["tl", "tr", "bl", "br"] as const).map((c) => (
              <View key={c} style={[styles.corner, styles[c]]} />
            ))}
            {!busy && <Animated.View style={[styles.scanLine, lineStyle]} />}
          </View>
        </View>

        {busy ? (
          <View style={styles.busy}>
            <ActivityIndicator color={tc(colors.cream)} />
            <Text style={styles.busyText}>Looking up book…</Text>
          </View>
        ) : (
          <Text style={styles.caption}>Hold the barcode inside the frame</Text>
        )}

        {Platform.OS !== "web" && (
          <Pressable
            onPress={() => setTorch((t) => !t)}
            style={[
              styles.torch,
              torch && { backgroundColor: bg(colors.goldLight) },
            ]}
            accessibilityRole="switch"
            accessibilityState={{ checked: torch }}
            accessibilityLabel="Torch"
            hitSlop={6}
          >
            <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
              <Path
                d="M9 2h6l-1 6h3l-7 14 1-9H8z"
                stroke={tc(torch ? colors.navy : colors.cream)}
                strokeWidth={1.7}
                strokeLinejoin="round"
              />
            </Svg>
          </Pressable>
        )}
      </View>
      {!!notice && <Text style={styles.notice}>{notice}</Text>}
    </View>
  );
}

function CameraGlyph() {
  return (
    <View style={styles.glyph}>
      <Svg width={26} height={26} viewBox="0 0 24 24" fill="none">
        <Path
          d="M4 7V5a1 1 0 011-1h2M17 4h2a1 1 0 011 1v2M20 17v2a1 1 0 01-1 1h-2M7 20H5a1 1 0 01-1-1v-2M7 8v8M10 8v8M13 8v8M16.5 8v8"
          stroke={tc(colors.goldLight)}
          strokeWidth={1.6}
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}

const C = 26;
const styles = themedStyles(() => ({
  box: {
    width: "100%",
    aspectRatio: 4 / 3.4,
    borderRadius: 24,
    overflow: "hidden",
    backgroundColor: colors.navy,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 22,
  },
  glyph: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "rgba(255,255,255,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  centerTitle: {
    marginTop: 12,
    fontFamily: fonts.serif,
    fontSize: 20,
    color: colors.cream,
  },
  centerText: {
    marginTop: 6,
    fontSize: 13.5,
    lineHeight: 20,
    color: "rgba(253,250,243,0.65)",
    textAlign: "center",
    maxWidth: 300,
  },
  row: { flexDirection: "row", gap: 10, marginTop: 16 },
  btnLight: {
    minHeight: 44,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
  },
  btnLightText: { fontSize: 14.5, fontWeight: "600", color: colors.navy },
  btnGhost: {
    minHeight: 44,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(253,250,243,0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  btnGhostText: { fontSize: 14.5, fontWeight: "600", color: colors.cream },
  frameWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  frame: { width: "78%", height: "46%" },
  corner: {
    position: "absolute",
    width: C,
    height: C,
    borderColor: colors.goldLight,
  },
  tl: {
    top: 0,
    left: 0,
    borderTopWidth: 3,
    borderLeftWidth: 3,
    borderTopLeftRadius: 10,
  },
  tr: {
    top: 0,
    right: 0,
    borderTopWidth: 3,
    borderRightWidth: 3,
    borderTopRightRadius: 10,
  },
  bl: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 3,
    borderLeftWidth: 3,
    borderBottomLeftRadius: 10,
  },
  br: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 3,
    borderRightWidth: 3,
    borderBottomRightRadius: 10,
  },
  scanLine: {
    position: "absolute",
    left: "6%",
    right: "6%",
    height: 2,
    borderRadius: 1,
    backgroundColor: "rgba(232,200,115,0.9)",
  },
  caption: {
    position: "absolute",
    bottom: 14,
    alignSelf: "center",
    fontSize: 13,
    color: colors.cream,
    backgroundColor: "rgba(15,23,42,0.55)",
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
    overflow: "hidden",
  },
  busy: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15,23,42,0.6)",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  busyText: { fontSize: 14, color: colors.cream },
  torch: {
    position: "absolute",
    top: 12,
    right: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(15,23,42,0.55)",
    alignItems: "center",
    justifyContent: "center",
  },
  notice: {
    marginTop: 10,
    fontSize: 13,
    lineHeight: 19,
    color: "#8a6a22",
    backgroundColor: "#fbf3df",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    overflow: "hidden",
  },
}));
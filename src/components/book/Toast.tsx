// src/components/book/Toast.tsx
// A short message at the top of the screen that fades away by itself.

import { bg, colors, tc, themedStyles } from "@/constants/archive";
import { useEffect } from "react";
import { Pressable, Text, View } from "react-native";
import Animated, { FadeInUp, FadeOutUp } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export type ToastState = {
  type: "success" | "error";
  message: string;
  key: number;
  action?: { label: string; onPress: () => void };
} | null;

export default function Toast({
  toast,
  onClose,
}: {
  toast: ToastState;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, toast.action ? 6000 : 3500);
    return () => clearTimeout(t);
  }, [toast, onClose]);

  if (!toast) return null;
  const ok = toast.type === "success";

  return (
    <Animated.View
      key={toast.key}
      entering={FadeInUp.duration(220)}
      exiting={FadeOutUp.duration(180)}
      style={[styles.wrap, { top: insets.top + 10 }]}
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <View style={[styles.card, ok ? styles.ok : styles.err]}>
        <View
          style={[
            styles.badge,
            { backgroundColor: bg(ok ? colors.sage : "#c0675b") },
          ]}
        >
          <Text style={styles.badgeText}>{ok ? "✓" : "!"}</Text>
        </View>
        <Text
          style={[
            styles.message,
            { color: tc(ok ? colors.sageDark : "#a14e43") },
          ]}
        >
          {toast.message}
        </Text>
        {toast.action && (
          <Pressable
            onPress={() => {
              toast.action?.onPress();
              onClose();
            }}
            hitSlop={8}
            accessibilityRole="button"
          >
            <Text style={styles.action}>{toast.action.label}</Text>
          </Pressable>
        )}
        <Pressable
          onPress={onClose}
          hitSlop={10}
          accessibilityLabel="Dismiss notification"
        >
          <Text style={styles.close}>×</Text>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  wrap: { position: "absolute", left: 16, right: 16, zIndex: 50 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    shadowColor: colors.navy,
    shadowOpacity: 0.15,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 10 },
    elevation: 8,
  },
  ok: { backgroundColor: "#fff", borderColor: "rgba(122,148,124,0.25)" },
  err: { backgroundColor: "#fbefed", borderColor: "rgba(239,68,68,0.2)" },
  badge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { color: "#fff", fontSize: 13, fontWeight: "700" },
  message: { flex: 1, fontSize: 14, fontWeight: "500", lineHeight: 19 },
  action: {
    fontSize: 14,
    fontWeight: "700",
    color: colors.navy,
    textDecorationLine: "underline",
  },
  close: { fontSize: 22, color: colors.slate400, lineHeight: 24 },
}));
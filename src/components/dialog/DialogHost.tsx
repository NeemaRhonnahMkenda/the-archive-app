// src/components/dialog/DialogHost.tsx
// Shows the app's pop-ups (sign out, leave, delete…) one at a time: a soft card that
// springs in over a dimmed page, with an icon, a serif title and big, clear buttons.
// Lives once in app/_layout.tsx; open one from anywhere with showAlert() or confirmDialog().

import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import {
    closeDialog,
    subscribeDialogs,
    type DialogButton,
    type DialogIcon,
    type DialogRequest,
} from "@/lib/dialog";
import * as Haptics from "expo-haptics";
import { useEffect, useRef, useState } from "react";
import {
    Modal,
    Pressable,
    Text,
    View,
    useWindowDimensions,
} from "react-native";
import Animated, {
    Easing,
    useAnimatedStyle,
    useReducedMotion,
    useSharedValue,
    withSpring,
    withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Path, Rect } from "react-native-svg";

const CLAY = "#b4554a";

function Icon({ name, color }: { name: DialogIcon; color: string }) {
  const s = {
    stroke: color,
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    fill: "none",
  };
  return (
    <Svg width={26} height={26} viewBox="0 0 24 24">
      {name === "leave" && (
        <>
          <Path
            d="M14 4h4.5A1.5 1.5 0 0120 5.5v13a1.5 1.5 0 01-1.5 1.5H14"
            {...s}
          />
          <Path d="M10 8l-4 4 4 4M6 12h10" {...s} />
        </>
      )}
      {name === "signout" && (
        <>
          <Path
            d="M10 4H5.5A1.5 1.5 0 004 5.5v13A1.5 1.5 0 005.5 20H10"
            {...s}
          />
          <Path d="M15 8l4 4-4 4M19 12H9" {...s} />
        </>
      )}
      {name === "delete" && (
        <>
          <Path
            d="M4.5 7h15M9.5 7V5h5v2M6.5 7l.8 12a1.5 1.5 0 001.5 1.4h6.4a1.5 1.5 0 001.5-1.4L17.5 7"
            {...s}
          />
          <Path d="M10.5 11v5.5M13.5 11v5.5" {...s} />
        </>
      )}
      {name === "warning" && (
        <>
          <Path d="M12 4l8.5 15h-17z" {...s} />
          <Path d="M12 10v4" {...s} />
          <Circle cx={12} cy={16.8} r={0.9} fill={color} />
        </>
      )}
      {name === "lock" && (
        <>
          <Rect x={5} y={10.5} width={14} height={9.5} rx={2} {...s} />
          <Path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5" {...s} />
        </>
      )}
      {name === "link" && (
        <>
          <Path d="M10 14a4 4 0 005.7 0l2.8-2.8a4 4 0 00-5.7-5.7l-1 1" {...s} />
          <Path d="M14 10a4 4 0 00-5.7 0l-2.8 2.8a4 4 0 005.7 5.7l1-1" {...s} />
        </>
      )}
      {name === "success" && <Path d="M5 12.5l4.5 4.5L19 7.5" {...s} />}
      {name === "info" && (
        <>
          <Circle cx={12} cy={12} r={8.5} {...s} />
          <Path d="M12 11v5" {...s} />
          <Circle cx={12} cy={8} r={0.9} fill={color} />
        </>
      )}
    </Svg>
  );
}

export default function DialogHost() {
  const [queue, setQueue] = useState<DialogRequest[]>([]);
  const [shown, setShown] = useState<DialogRequest | null>(null);
  const closing = useRef(false);
  const progress = useSharedValue(0);
  const reduce = useReducedMotion();
  const { width } = useWindowDimensions();

  useEffect(() => subscribeDialogs(setQueue), []);

  // Show the next one when nothing is on screen
  useEffect(() => {
    if (shown || !queue.length) return;
    const next = queue[0];
    closing.current = false;
    setShown(next);
    progress.value = 0;
    progress.value = reduce
      ? withTiming(1, { duration: 120 })
      : withSpring(1, { damping: 17, stiffness: 230, mass: 0.9 });
    if (next.tone === "danger")
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(
        () => {},
      );
    else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, [queue, shown, progress, reduce]);

  /** Animate out, then run the button's action (so a follow-up pop-up can appear cleanly) */
  function finish(button: DialogButton | null) {
    if (!shown || closing.current) return;
    closing.current = true;
    const d = shown;
    progress.value = withTiming(0, {
      duration: 170,
      easing: Easing.in(Easing.quad),
    });
    setTimeout(() => {
      setShown(null);
      closeDialog(d.id);
      if (button?.onPress) button.onPress();
      else if (!button) d.onDismiss?.();
    }, 180);
  }

  const cancel = () => {
    if (!shown?.cancelable) return;
    finish(shown.buttons.find((b) => b.style === "cancel") ?? null);
  };

  const backdrop = useAnimatedStyle(() => ({ opacity: progress.value }));
  const card = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * 1.4),
    transform: [
      { translateY: (1 - progress.value) * 18 },
      { scale: 0.92 + progress.value * 0.08 },
    ],
  }));

  if (!shown) return null;

  const danger = shown.tone === "danger";
  // Cancel first (left), the action last (right); three or more stack
  const ordered = [
    ...shown.buttons.filter((b) => b.style === "cancel"),
    ...shown.buttons.filter((b) => b.style !== "cancel"),
  ];
  const stacked = ordered.length > 2 || width < 340;

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={cancel}
    >
      <View style={styles.root}>
        <Animated.View style={[styles.backdrop, backdrop]}>
          <Pressable
            style={styles.fill}
            onPress={cancel}
            accessibilityLabel="Close"
            accessible={shown.cancelable}
          />
        </Animated.View>

        <Animated.View
          style={[styles.card, card]}
          accessibilityViewIsModal
          accessibilityRole="alert"
        >
          <View
            style={[
              styles.iconWrap,
              { backgroundColor: bg(danger ? "#fbefed" : colors.sageSoft) },
            ]}
          >
            <Icon
              name={shown.icon}
              color={tc(danger ? CLAY : colors.sageDark)}
            />
          </View>
          <Text
            style={styles.title}
            accessibilityRole="header"
            maxFontSizeMultiplier={1.3}
          >
            {shown.title}
          </Text>
          {!!shown.message && (
            <Text style={styles.message} maxFontSizeMultiplier={1.4}>
              {shown.message}
            </Text>
          )}

          <View style={[styles.buttons, stacked && styles.buttonsStacked]}>
            {(stacked ? [...ordered].reverse() : ordered).map((b, i) => {
              const isCancel = b.style === "cancel";
              const isDestructive = b.style === "destructive";
              const primary = !isCancel && (ordered.length <= 2 || i === 0);
              return (
                <Pressable
                  key={`${b.text}-${i}`}
                  onPress={() => finish(b)}
                  style={({ pressed }) => [
                    styles.btn,
                    !stacked && { flex: 1 },
                    isCancel || !primary
                      ? styles.btnQuiet
                      : isDestructive
                        ? styles.btnDanger
                        : styles.btnPrimary,
                    pressed && { opacity: 0.8, transform: [{ scale: 0.98 }] },
                  ]}
                  accessibilityRole="button"
                >
                  <Text
                    style={[
                      styles.btnText,
                      isCancel || !primary
                        ? styles.btnQuietText
                        : styles.btnStrongText,
                    ]}
                    numberOfLines={2}
                    maxFontSizeMultiplier={1.3}
                  >
                    {b.text}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  root: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  fill: { flex: 1 },
  backdrop: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15,23,42,0.5)",
  },
  card: {
    width: "100%",
    maxWidth: 380,
    alignItems: "center",
    borderRadius: 28,
    backgroundColor: colors.cream,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 20,
    shadowColor: "#0f172a",
    shadowOpacity: 0.25,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 16 },
    elevation: 16,
  },
  iconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  title: {
    textAlign: "center",
    fontFamily: fonts.serif,
    fontSize: 23,
    lineHeight: 29,
    color: colors.navy,
  },
  message: {
    marginTop: 8,
    textAlign: "center",
    fontSize: 15,
    lineHeight: 22,
    color: colors.slate500,
  },
  buttons: {
    marginTop: 22,
    flexDirection: "row",
    gap: 10,
    alignSelf: "stretch",
  },
  buttonsStacked: { flexDirection: "column" },
  btn: {
    minHeight: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  btnPrimary: { backgroundColor: colors.sage },
  btnDanger: { backgroundColor: CLAY },
  btnQuiet: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
  },
  btnText: { fontSize: 15.5, textAlign: "center" },
  btnStrongText: { color: "#ffffff", fontWeight: "700" },
  btnQuietText: { color: colors.navy, fontWeight: "600" },
}));
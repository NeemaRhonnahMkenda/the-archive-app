// src/components/family/fun/focus.tsx
// Jumping to one part of the Family page, e.g. from a notification:
// "You should read this" opens Share and scrolls to the recommendations.
//
//   The Family page provides FamilyFocusContext: which section to show, the scroll view's
//   content (to measure against) and how to scroll.
//   Each section that can be jumped to is wrapped in <FocusSection id="...">. When it's the
//   one asked for, it measures where it sits, scrolls there and glows gold for a moment.
//   Sections load their data a little after the page, so it measures again shortly after
//   and corrects the scroll if things above it have grown.

import { createContext, useContext, useEffect, useRef, type ComponentRef, type ReactNode, type RefObject } from "react";
import { View } from "react-native";
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from "react-native-reanimated";

import { colors, tc } from "@/constants/archive";

type ViewRef = ComponentRef<typeof View>;

export type FocusTarget = { id: string; nonce: number } | null;

type FocusContext = {
  target: FocusTarget;
  /** The view holding the page's content, at the top of the scroll view */
  anchor: RefObject<ViewRef | null>;
  scrollTo: (y: number) => void;
  /** Called once the section has been shown, so it isn't shown again */
  done: (nonce: number) => void;
};

export const FamilyFocusContext = createContext<FocusContext | null>(null);

const CARD_GAP = 16; // FunCard's top margin: the card itself starts this far down

export function FocusSection({ id, children }: { id: string; children: ReactNode }) {
  const ctx = useContext(FamilyFocusContext);
  const ctxRef = useRef(ctx);
  useEffect(() => {
    ctxRef.current = ctx; // the latest one, without re-running the jump on every render
  });
  const ref = useRef<ViewRef>(null);
  const glow = useSharedValue(0);

  const active = ctx?.target?.id === id;
  const nonce = ctx?.target?.nonce ?? 0;

  useEffect(() => {
    if (!active) return;
    let lastY = -1;
    const measure = (final: boolean) => {
      const c = ctxRef.current;
      const node = ref.current;
      const anchor = c?.anchor.current;
      if (!c || !node || !anchor) return;
      node.measureLayout(
        anchor,
        (_x: number, y: number) => {
          if (Math.abs(y - lastY) > 12) c.scrollTo(Math.max(y + CARD_GAP - 12, 0));
          lastY = y;
          if (final) c.done(nonce);
        },
        () => final && c.done(nonce),
      );
    };
    const first = setTimeout(() => {
      measure(false);
      glow.value = withSequence(
        withTiming(1, { duration: 280 }),
        withDelay(1100, withTiming(0, { duration: 800 })),
      );
    }, 350);
    const second = setTimeout(() => measure(true), 1300);
    return () => {
      clearTimeout(first);
      clearTimeout(second);
    };
  }, [active, nonce, glow]);

  const ring = useAnimatedStyle(() => ({ opacity: glow.value }));

  return (
    <View ref={ref} collapsable={false}>
      {children}
      <Animated.View pointerEvents="none" style={[ringStyle, { borderColor: tc(colors.gold) }, ring]} />
    </View>
  );
}

const ringStyle = {
  position: "absolute" as const,
  top: CARD_GAP - 3,
  left: -3,
  right: -3,
  bottom: -3,
  borderRadius: 27,
  borderWidth: 2.5,
};
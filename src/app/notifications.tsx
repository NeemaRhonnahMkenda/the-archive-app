// src/app/notifications.tsx
// Your notifications: cheers, recommendations, borrow requests, book clubs, read-alongs and badges.
// Unread ones are highlighted with a dot. Tap one to open where it's about (and mark it read):
// family ones open the right tab and scroll to the section (a recommendation → Share → "You should read this").
// tap the bin to remove it, or mark everything read at once. Opened from the bell in the top bar.

import { router, usePathname } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, Text, View } from "react-native";
import Animated, { FadeIn, FadeInDown, FadeOut, LinearTransition } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

import Archie from "@/components/archie/Archie";
import Toast, { type ToastState } from "@/components/book/Toast";
import { FamIcon } from "@/components/family/fun/icons";
import Glow from "@/components/Glow";
import ProfileMenu from "@/components/nav/ProfileMenu";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import { confirmDialog } from "@/lib/dialog";
import { goToMainPage, type MainPage } from "@/lib/nav";
import {
  clearRead,
  dayGroup,
  deleteNotification,
  KIND_STYLE,
  markAllRead,
  markRead,
  notificationTarget,
  onNotifications,
  refreshNotifications,
  safeUrl,
  timeAgo,
  type AppNotification,
} from "@/lib/notifications";

const MAX_WIDTH = 720;
const SIDE = 20;
const GROUPS = ["Today", "Yesterday", "This week", "Earlier"];

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [unread, setUnread] = useState(0);
  const [available, setAvailable] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<ToastState>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(
    () =>
      onNotifications((s) => {
        setItems(s.items);
        setUnread(s.unread);
        setAvailable(s.available);
        setError(s.error);
      }),
    [],
  );
  // Keep "5 min ago" fresh
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  async function refresh() {
    setRefreshing(true);
    await refreshNotifications();
    setNow(Date.now());
    setRefreshing(false);
  }

  function open(n: AppNotification) {
    if (!n.read_at) markRead([n.id]);
    const target = notificationTarget(n.kind, n.url);
    if (target) goToMainPage(target.path as MainPage, pathname, target.params);
  }

  async function remove(n: AppNotification) {
    try {
      await deleteNotification(n.id);
    } catch (e) {
      setToast({ type: "error", message: (e as Error).message, key: Date.now() });
    }
  }

  async function clear() {
    const ok = await confirmDialog({
      title: "Clear read notifications?",
      message: "Unread ones stay.",
      confirmText: "Clear",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await clearRead();
    } catch (e) {
      setToast({ type: "error", message: (e as Error).message, key: Date.now() });
    }
  }

  const shown = useMemo(
    () => (items ?? []).filter((n) => filter === "all" || !n.read_at),
    [items, filter],
  );
  const groups = useMemo(() => {
    const g = new Map<string, AppNotification[]>();
    for (const n of shown) {
      const k = dayGroup(n.created_at, new Date(now));
      g.set(k, [...(g.get(k) ?? []), n]);
    }
    return GROUPS.filter((k) => g.has(k)).map((k) => ({ label: k, items: g.get(k)! }));
  }, [shown, now]);
  const hasRead = (items ?? []).some((n) => !!n.read_at);

  return (
    <View style={styles.screen}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        <View style={styles.topBar}>
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : goToMainPage("/library", pathname))}
            hitSlop={10}
            style={({ pressed }) => [styles.back, pressed && { opacity: 0.6 }]}
            accessibilityRole="button"
            accessibilityLabel="Back"
          >
            <FamIcon name="back" size={20} color={colors.navy} strokeWidth={1.8} />
          </Pressable>
          <Text style={styles.wordmark} maxFontSizeMultiplier={1.2}>
            The Archive
          </Text>
          <ProfileMenu />
        </View>

        <ScrollView
          contentContainerStyle={{ paddingBottom: 60 + insets.bottom }}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={tc(colors.sage)} colors={[bg(colors.sage)]} />
          }
        >
          <View style={styles.inner}>
            <Animated.View entering={FadeInDown.duration(380)}>
              <Text style={styles.eyebrow}>Your inbox</Text>
              <Text style={styles.h1} accessibilityRole="header">
                Notifications
              </Text>
              <Text style={styles.lead}>
                {unread
                  ? `${unread} new ${unread === 1 ? "notification" : "notifications"} from your family.`
                  : "Cheers, recommendations, borrow requests and more from your family."}
              </Text>
            </Animated.View>

            {/* Filter and bulk actions */}
            {available && !!items?.length && (
              <View style={styles.toolbar}>
                <View style={styles.segment}>
                  {(["all", "unread"] as const).map((f) => {
                    const on = filter === f;
                    return (
                      <Pressable
                        key={f}
                        onPress={() => setFilter(f)}
                        style={[styles.segBtn, on && styles.segOn]}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: on }}
                      >
                        <Text style={[styles.segText, on && styles.segTextOn]}>
                          {f === "all" ? "All" : `Unread${unread ? ` ${unread}` : ""}`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
                <View style={{ flexDirection: "row", gap: 14 }}>
                  {unread > 0 && (
                    <Pressable onPress={markAllRead} hitSlop={8} accessibilityRole="button">
                      <Text style={styles.action}>Mark all read</Text>
                    </Pressable>
                  )}
                  {hasRead && (
                    <Pressable onPress={clear} hitSlop={8} accessibilityRole="button">
                      <Text style={[styles.action, { color: tc(colors.slate500) }]}>Clear read</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            )}

            {!!error && <Text style={styles.error}>{error}</Text>}

            {items === null ? (
              <View style={{ gap: 10, marginTop: 22 }}>
                {[0, 1, 2, 3].map((i) => (
                  <View key={i} style={styles.skeleton} />
                ))}
              </View>
            ) : !available ? (
              <Empty
                mood="sleepy"
                title="Notifications aren't set up yet"
                text="Run notifications.sql in Supabase, then family-fun.sql again, and they'll start arriving here."
              />
            ) : shown.length === 0 ? (
              filter === "unread" && items.length ? (
                <Empty mood="happy" title="All caught up!" text="You've read everything. Nice." />
              ) : (
                <Empty
                  mood="happy"
                  title="Nothing here yet"
                  text="When your family cheers you on, recommends a book or asks to borrow one, you'll see it here."
                />
              )
            ) : (
              groups.map((g) => (
                <View key={g.label}>
                  <Text style={styles.group}>{g.label}</Text>
                  <View style={styles.list}>
                    {g.items.map((n, i) => {
                      const k = KIND_STYLE[n.kind] ?? KIND_STYLE.system;
                      const fresh = !n.read_at;
                      return (
                        <Animated.View
                          key={n.id}
                          entering={FadeIn.duration(200)}
                          exiting={FadeOut.duration(160)}
                          layout={LinearTransition.duration(200)}
                        >
                          <Pressable
                            onPress={() => open(n)}
                            style={({ pressed }) => [
                              styles.row,
                              fresh && styles.rowFresh,
                              i > 0 && styles.rowBorder,
                              pressed && { opacity: 0.75 },
                            ]}
                            accessibilityRole="button"
                            accessibilityLabel={`${fresh ? "New. " : ""}${n.title}. ${n.body ?? ""} ${timeAgo(n.created_at, now)}`}
                            accessibilityHint={safeUrl(n.url) ? "Opens the page it's about" : "Marks it as read"}
                            accessibilityActions={[{ name: "delete", label: "Remove" }]}
                            onAccessibilityAction={(e) => e.nativeEvent.actionName === "delete" && remove(n)}
                          >
                            <View style={[styles.icon, { backgroundColor: bg(k.tint) }]}>
                              <FamIcon name={k.icon} size={20} color={k.color} strokeWidth={1.7} />
                            </View>
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={[styles.title, fresh && styles.titleFresh]} numberOfLines={2}>
                                {n.title}
                              </Text>
                              {!!n.body && (
                                <Text style={styles.body} numberOfLines={3}>
                                  {n.body}
                                </Text>
                              )}
                              <Text style={styles.meta}>
                                {timeAgo(n.created_at, now)} · {k.label}
                              </Text>
                            </View>
                            <View style={styles.side}>
                              {fresh && <View style={styles.dot} accessibilityElementsHidden />}
                              <Pressable
                                onPress={() => remove(n)}
                                hitSlop={10}
                                style={({ pressed }) => [styles.bin, pressed && { opacity: 0.6 }]}
                                accessibilityRole="button"
                                accessibilityLabel="Remove notification"
                              >
                                <FamIcon name="trash" size={16} color={colors.slate400} />
                              </Pressable>
                            </View>
                          </Pressable>
                        </Animated.View>
                      );
                    })}
                  </View>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      </SafeAreaView>
      <Toast toast={toast} onClose={() => setToast(null)} />
    </View>
  );
}

function Empty({ mood, title, text }: { mood: "happy" | "sleepy"; title: string; text: string }) {
  return (
    <Animated.View entering={FadeIn.duration(300)} style={styles.empty}>
      <Archie mood={mood} size={96} />
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </Animated.View>
  );
}

const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: colors.cream },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingVertical: 8,
    gap: 10,
  },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(15,23,42,0.05)",
  },
  wordmark: { flex: 1, fontFamily: fonts.serif, fontSize: 20, color: colors.navy },
  inner: { width: "100%", maxWidth: MAX_WIDTH, alignSelf: "center", paddingHorizontal: SIDE, paddingTop: 10 },
  eyebrow: { fontSize: 11.5, fontWeight: "600", letterSpacing: 2.4, textTransform: "uppercase", color: colors.sage },
  h1: { marginTop: 8, fontFamily: fonts.serif, fontSize: 40, lineHeight: 48, color: colors.navy },
  lead: { marginTop: 8, fontSize: 16, lineHeight: 24, color: colors.slate600 },
  toolbar: {
    marginTop: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
  },
  segment: { flexDirection: "row", padding: 4, borderRadius: 999, backgroundColor: "rgba(15,23,42,0.05)" },
  segBtn: { height: 34, paddingHorizontal: 16, borderRadius: 999, justifyContent: "center" },
  segOn: { backgroundColor: colors.navy },
  segText: { fontSize: 13.5, fontWeight: "600", color: colors.slate600 },
  segTextOn: { color: colors.cream },
  action: { fontSize: 13.5, fontWeight: "700", color: colors.sageDark },
  error: { marginTop: 14, fontSize: 13.5, color: "#a14e43" },
  skeleton: { height: 78, borderRadius: 18, backgroundColor: "rgba(15,23,42,0.06)" },
  group: {
    marginTop: 24,
    marginBottom: 8,
    fontSize: 11.5,
    fontWeight: "700",
    letterSpacing: 1.8,
    textTransform: "uppercase",
    color: colors.slate400,
  },
  list: {
    borderRadius: 22,
    overflow: "hidden",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
  },
  row: { flexDirection: "row", gap: 12, padding: 14, alignItems: "flex-start" },
  rowFresh: { backgroundColor: "#f4f7f2" },
  rowBorder: { borderTopWidth: 1, borderTopColor: "rgba(15,23,42,0.06)" },
  icon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 15, lineHeight: 20, fontWeight: "500", color: colors.navy },
  titleFresh: { fontWeight: "700" },
  body: { marginTop: 2, fontSize: 13.5, lineHeight: 19, color: colors.slate600 },
  meta: { marginTop: 5, fontSize: 12, color: colors.slate400 },
  side: { alignItems: "center", gap: 10, paddingTop: 2 },
  dot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.sage },
  bin: { padding: 4 },
  empty: { alignItems: "center", gap: 8, paddingVertical: 48 },
  emptyTitle: { fontFamily: fonts.serif, fontSize: 22, color: colors.navy, textAlign: "center" },
  emptyText: { fontSize: 14.5, lineHeight: 21, color: colors.slate500, textAlign: "center", maxWidth: 320 },
}));
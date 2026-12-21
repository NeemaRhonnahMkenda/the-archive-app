// src/components/nav/ProfileMenu.tsx
// The right side of the top bar: a bell (with your unread count) that opens Notifications,
// and your round profile button. The profile button opens a menu that slides in from the right:
// who you're signed in as, a Settings gear, quick links to Notifications and Settings,
// every page in The Archive, and Sign out pinned to the bottom.
//
// Pages match the website's navbar. Set `ready: true` on a page once its screen exists in src/app.

import { BarcodeGlyph, useAddBook } from "@/components/add/AddBookSheet";
import { FamIcon } from "@/components/family/fun/icons";
import UserAvatar from "@/components/profile/UserAvatar";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import { showAlert } from "@/lib/dialog";
import { goToMainPage, type MainPage } from "@/lib/nav";
import { onNotifications, resetNotifications } from "@/lib/notifications";
import { onProfileChange } from "@/lib/profile";
import { supabase } from "@/lib/supabase";
import { router, usePathname, type Href } from "expo-router";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, { FadeIn, SlideInRight } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";

type Page = {
  href: string;
  label: string;
  hint: string;
  icon: string;
  ready: boolean;
};

export const PAGES: Page[] = [
  {
    href: "/library",
    label: "My Library",
    hint: "Every book you own",
    icon: "M4 19.5V5a2 2 0 012-2h13v16H6a2 2 0 00-2 2.5zM4 19.5A2.5 2.5 0 016.5 22H19v-3",
    ready: true,
  },
  {
    href: "/reading",
    label: "Reading",
    hint: "How and what you read",
    icon: "M3 3v18h18M7 15l4-4 3 3 5-6",
    ready: true,
  },
  {
    href: "/wishlist",
    label: "Wishlist",
    hint: "Books you'd like next",
    icon: "M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z",
    ready: true,
  },
  {
    href: "/goals",
    label: "Goals",
    hint: "Your reading targets and plan",
    icon: "M12 21a9 9 0 100-18 9 9 0 000 18zM12 17a5 5 0 100-10 5 5 0 000 10zM12 13a1 1 0 100-2 1 1 0 000 2z",
    ready: true,
  },
  {
    href: "/family",
    label: "Family",
    hint: "Shared shelves and readers",
    icon: "M17 20v-2a4 4 0 00-3-3.9M9 14a4 4 0 00-4 4v2M12 7a3 3 0 11-6 0 3 3 0 016 0zm6 1a2.5 2.5 0 11-5 0",
    ready: true,
  },
  {
    href: "/diary",
    label: "Diary",
    hint: "Your reading sessions",
    icon: "M8 2v3m8-3v3M4 8h16M5 5h14v15H5z",
    ready: true,
  },
  {
    href: "/profile",
    label: "Profile",
    hint: "Your account and settings",
    icon: "M20 21a8 8 0 00-16 0M16 7a4 4 0 11-8 0 4 4 0 018 0z",
    ready: true,
  },
];

function Glyph({
  d,
  color,
  size = 20,
}: {
  d: string;
  color: string;
  size?: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path
        d={d}
        stroke={tc(color)}
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export default function ProfileMenu() {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [username, setUsername] = useState<string | null>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [unread, setUnread] = useState(0);
  const pathname = usePathname();
  const addBook = useAddBook();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      const user = data.session?.user;
      if (!active || !user) return;
      setEmail(user.email ?? "");
      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      setName(String(meta.full_name || meta.display_name || meta.name || ""));
      // Your picture and username from your profile (none yet is fine)
      const { data: profile } = await supabase
        .from("profiles")
        .select("username, avatar_url")
        .eq("id", user.id)
        .maybeSingle();
      if (!active || !profile) return;
      setUsername((profile as { username: string | null }).username);
      setAvatarUrl((profile as { avatar_url: string | null }).avatar_url);
    });
    // Updates straight away when you change them on the Profile page
    const off = onProfileChange((p) => {
      if ("username" in p) setUsername(p.username ?? null);
      if ("avatar_url" in p) setAvatarUrl(p.avatar_url ?? null);
    });
    // Unread notifications for the bell (shared with the Notifications page)
    const offNotes = onNotifications((n) => setUnread(n.unread));
    return () => {
      active = false;
      off();
      offNotes();
    };
  }, []);

  const badge = unread > 9 ? "9+" : String(unread);
  const onNotificationsPage = pathname === "/notifications";

  const display = username
    ? `@${username}`
    : name || email.split("@")[0] || "Reader";
  const avatarLabel = username || name || email || "A";

  // A page counts as "here" for its own screens too (a book page sits under My Library)
  const isHere = (href: string) =>
    pathname === href ||
    pathname.startsWith(`${href}/`) ||
    (href === "/library" && pathname.startsWith("/book/"));

  function go(page: Page) {
    setOpen(false);
    if (pathname === page.href) return;
    // Menu pages replace each other instead of stacking up, so Back doesn't walk through them all
    setTimeout(() => goToMainPage(page.href as MainPage, pathname), 180);
  }

  function openNotifications(fromMenu = false) {
    if (fromMenu) setOpen(false);
    if (onNotificationsPage) return;
    setTimeout(() => router.push("/notifications" as Href), fromMenu ? 180 : 0);
  }

  // Settings live on the Profile page (appearance, reminders, widgets, account)
  function openSettings() {
    go(PAGES[PAGES.length - 1]);
  }

  // Close the menu first: phones can't slide one sheet up while another is sliding away
  function startAdding() {
    setOpen(false);
    setTimeout(() => addBook.open("scan"), 380);
  }

  function confirmSignOut() {
    showAlert(
      "Sign out?",
      email ? `You're signed in as ${email}.` : undefined,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Sign out",
          style: "destructive",
          onPress: async () => {
            setSigningOut(true);
            const { error } = await supabase.auth.signOut();
            setSigningOut(false);
            if (error)
              showAlert(
                "Sign out failed",
                "Check your connection and try again.",
              );
            else {
              resetNotifications();
              setOpen(false); // the app takes you to the landing page
            }
          },
        },
      ],
    );
  }

  return (
    <>
      <View style={styles.cluster}>
        {/* Notifications */}
        <Pressable
          onPress={() => openNotifications()}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={
            unread ? `Notifications, ${unread} unread` : "Notifications"
          }
          accessibilityState={{ selected: onNotificationsPage }}
          style={({ pressed }) => [
            styles.bellBtn,
            onNotificationsPage && styles.bellBtnHere,
            pressed && { opacity: 0.7 },
          ]}
        >
          <FamIcon
            name="bell"
            size={21}
            color={onNotificationsPage ? colors.sageDark : colors.navy}
            strokeWidth={1.7}
          />
          {unread > 0 && (
            <View style={styles.badge} accessibilityElementsHidden>
              <Text style={styles.badgeText} maxFontSizeMultiplier={1}>
                {badge}
              </Text>
            </View>
          )}
        </Pressable>

        <Pressable
          onPress={() => setOpen(true)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`Open menu, signed in as ${display}`}
          accessibilityHint="Move between pages or sign out"
          style={({ pressed }) => [
            styles.avatarBtn,
            pressed && { opacity: 0.7 },
          ]}
        >
          <UserAvatar
            url={avatarUrl}
            label={avatarLabel}
            size={38}
            background={colors.sage}
          />
        </Pressable>
      </View>

      <Modal
        visible={open}
        transparent
        animationType="none"
        onRequestClose={() => setOpen(false)}
        statusBarTranslucent
      >
        <Animated.View entering={FadeIn.duration(180)} style={styles.backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setOpen(false)}
            accessibilityLabel="Close menu"
          />

          <Animated.View
            entering={SlideInRight.duration(260)}
            style={[
              styles.panel,
              {
                paddingTop: insets.top + 14,
                paddingBottom: insets.bottom + 16,
              },
            ]}
          >
            {/* Who you are */}
            <View style={styles.head}>
              <Pressable
                onPress={() => go(PAGES[PAGES.length - 1])}
                accessibilityRole="link"
                accessibilityLabel="Open your profile"
              >
                <UserAvatar
                  url={avatarUrl}
                  label={avatarLabel}
                  size={48}
                  background={colors.sage}
                />
              </Pressable>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {display}
                </Text>
                {!!email && (
                  <Text style={styles.email} numberOfLines={1}>
                    {email}
                  </Text>
                )}
              </View>
              <Pressable
                onPress={openSettings}
                hitSlop={8}
                style={({ pressed }) => [
                  styles.close,
                  pressed && { opacity: 0.6 },
                ]}
                accessibilityRole="button"
                accessibilityLabel="Settings"
              >
                <FamIcon name="gear" size={19} color={colors.navy} />
              </Pressable>
              <Pressable
                onPress={() => setOpen(false)}
                hitSlop={10}
                style={styles.close}
                accessibilityLabel="Close menu"
              >
                <Text style={styles.closeText}>×</Text>
              </Pressable>
            </View>

            {/* Add a book: the main action, so it sits above the pages */}
            <Pressable
              onPress={startAdding}
              style={({ pressed }) => [
                styles.add,
                pressed && { opacity: 0.85 },
              ]}
              accessibilityRole="button"
              accessibilityHint="Scan a barcode or type an ISBN"
            >
              <View style={styles.addIcon}>
                <BarcodeGlyph color={tc(colors.navy)} size={20} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.addTitle}>Add a book</Text>
                <Text style={styles.addHint}>
                  Scan the barcode or type the ISBN
                </Text>
              </View>
              <Text style={[styles.chev, { color: tc(colors.cream) }]}>+</Text>
            </Pressable>

            {/* Notifications and Settings, side by side */}
            <View style={styles.tiles}>
              <Pressable
                onPress={() => openNotifications(true)}
                style={({ pressed }) => [
                  styles.tile,
                  onNotificationsPage && styles.tileHere,
                  pressed && { opacity: 0.75 },
                ]}
                accessibilityRole="link"
                accessibilityLabel={
                  unread ? `Notifications, ${unread} unread` : "Notifications"
                }
              >
                <View style={styles.tileIcon}>
                  <FamIcon
                    name="bell"
                    size={19}
                    color={colors.sageDark}
                    strokeWidth={1.7}
                  />
                  {unread > 0 && (
                    <View
                      style={[styles.badge, { top: -4, right: -6 }]}
                      accessibilityElementsHidden
                    >
                      <Text style={styles.badgeText} maxFontSizeMultiplier={1}>
                        {badge}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={styles.tileLabel}>Notifications</Text>
                <Text style={styles.tileHint}>
                  {unread ? `${unread} new` : "All caught up"}
                </Text>
              </Pressable>
              <Pressable
                onPress={openSettings}
                style={({ pressed }) => [
                  styles.tile,
                  pressed && { opacity: 0.75 },
                ]}
                accessibilityRole="link"
                accessibilityLabel="Settings"
              >
                <View style={styles.tileIcon}>
                  <FamIcon
                    name="gear"
                    size={19}
                    color={colors.sageDark}
                    strokeWidth={1.7}
                  />
                </View>
                <Text style={styles.tileLabel}>Settings</Text>
                <Text style={styles.tileHint}>Theme, reminders, widgets</Text>
              </Pressable>
            </View>

            <Text style={styles.section}>Go to</Text>

            {/* Pages */}
            <ScrollView
              style={{ flex: 1 }}
              contentContainerStyle={{ gap: 4 }}
              showsVerticalScrollIndicator={false}
            >
              {PAGES.map((page) => {
                const here = isHere(page.href);
                const tint = here
                  ? colors.sageDark
                  : page.ready
                    ? colors.navy
                    : colors.slate400;
                return (
                  <Pressable
                    key={page.href}
                    onPress={() => go(page)}
                    disabled={!page.ready}
                    style={({ pressed }) => [
                      styles.item,
                      here && styles.itemHere,
                      pressed && { opacity: 0.7 },
                    ]}
                    accessibilityRole="link"
                    accessibilityState={{
                      selected: here,
                      disabled: !page.ready,
                    }}
                    accessibilityLabel={
                      page.ready ? page.label : `${page.label}, coming soon`
                    }
                  >
                    <View
                      style={[
                        styles.icon,
                        here && { backgroundColor: bg("#fff") },
                      ]}
                    >
                      <Glyph d={page.icon} color={tc(tint)} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.label,
                          {
                            color: tc(
                              page.ready ? colors.navy : colors.slate400,
                            ),
                          },
                          here && { fontWeight: "700" },
                        ]}
                      >
                        {page.label}
                      </Text>
                      <Text style={styles.hint}>{page.hint}</Text>
                    </View>
                    {here ? (
                      <View style={styles.hereDot} />
                    ) : !page.ready ? (
                      <Text style={styles.soon}>Soon</Text>
                    ) : (
                      <Text style={styles.chev}>›</Text>
                    )}
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* Sign out, always at the bottom */}
            <View style={styles.foot}>
              <Pressable
                onPress={confirmSignOut}
                disabled={signingOut}
                style={({ pressed }) => [
                  styles.signOut,
                  pressed && { opacity: 0.75 },
                ]}
                accessibilityRole="button"
              >
                {signingOut ? (
                  <ActivityIndicator size="small" color={tc("#a14e43")} />
                ) : (
                  <Glyph
                    d="M15 17l5-5-5-5M20 12H9M12 21H5a2 2 0 01-2-2V5a2 2 0 012-2h7"
                    color={tc("#a14e43")}
                    size={18}
                  />
                )}
                <Text style={styles.signOutText}>
                  {signingOut ? "Signing out…" : "Sign out"}
                </Text>
              </Pressable>
              <Text style={styles.brand}>The Archive</Text>
            </View>
          </Animated.View>
        </Animated.View>
      </Modal>
    </>
  );
}

const styles = themedStyles(() => ({
  cluster: { flexDirection: "row", alignItems: "center", gap: 10 },
  bellBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(15,23,42,0.05)",
  },
  bellBtnHere: { backgroundColor: colors.sageSoft },
  badge: {
    position: "absolute",
    top: 2,
    right: 0,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.gold,
    borderWidth: 2,
    borderColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: { fontSize: 10, fontWeight: "800", color: "#fff" },
  tiles: { flexDirection: "row", gap: 10, marginTop: 10 },
  tile: {
    flex: 1,
    padding: 12,
    borderRadius: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.07)",
  },
  tileHere: {
    backgroundColor: colors.sageSoft,
    borderColor: "rgba(122,148,124,0.35)",
  },
  tileIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(122,148,124,0.14)",
  },
  tileLabel: {
    marginTop: 8,
    fontSize: 14.5,
    fontWeight: "700",
    color: colors.navy,
  },
  tileHint: { marginTop: 1, fontSize: 11.5, color: colors.slate400 },
  avatarBtn: {
    borderRadius: 21,
    padding: 2,
    borderWidth: 1.5,
    borderColor: "rgba(122,148,124,0.45)",
  },

  backdrop: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "flex-end",
    backgroundColor: "rgba(15,23,42,0.45)",
  },
  panel: {
    width: "84%",
    maxWidth: 360,
    height: "100%",
    backgroundColor: colors.cream,
    borderTopLeftRadius: 28,
    borderBottomLeftRadius: 28,
    paddingHorizontal: 16,
    shadowColor: colors.navy,
    shadowOpacity: 0.2,
    shadowRadius: 30,
    shadowOffset: { width: -10, height: 0 },
    elevation: 16,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 4,
    paddingBottom: 18,
    borderBottomWidth: 1,
    borderBottomColor: "rgba(15,23,42,0.07)",
  },
  name: { fontFamily: fonts.serif, fontSize: 19, color: colors.navy },
  email: { marginTop: 2, fontSize: 12, color: colors.slate500 },
  close: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(15,23,42,0.05)",
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: { fontSize: 20, lineHeight: 22, color: colors.slate500 },

  add: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 20,
    backgroundColor: colors.sage,
  },
  addIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: colors.cream,
    alignItems: "center",
    justifyContent: "center",
  },
  addTitle: { fontSize: 15.5, fontWeight: "700", color: "#fff" },
  addHint: { marginTop: 1, fontSize: 12, color: "rgba(255,255,255,0.8)" },
  section: {
    marginTop: 16,
    marginBottom: 8,
    paddingHorizontal: 8,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 2,
    textTransform: "uppercase",
    color: colors.slate400,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 18,
  },
  itemHere: { backgroundColor: colors.sageSoft },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: "rgba(15,23,42,0.04)",
    alignItems: "center",
    justifyContent: "center",
  },
  label: { fontSize: 15, fontWeight: "500" },
  hint: { marginTop: 1, fontSize: 12, color: colors.slate400 },
  hereDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.sage,
    marginRight: 4,
  },
  soon: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.8,
    textTransform: "uppercase",
    color: colors.lilac,
    backgroundColor: colors.lilacSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    overflow: "hidden",
  },
  chev: { fontSize: 22, color: colors.slate400, marginRight: 2 },

  foot: {
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.07)",
    gap: 12,
  },
  signOut: {
    height: 50,
    borderRadius: 25,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#fbefed",
    borderWidth: 1,
    borderColor: "rgba(161,78,67,0.15)",
  },
  signOutText: { fontSize: 15, fontWeight: "600", color: "#a14e43" },
  brand: {
    textAlign: "center",
    fontFamily: fonts.serif,
    fontSize: 13,
    color: colors.slate400,
  },
}));
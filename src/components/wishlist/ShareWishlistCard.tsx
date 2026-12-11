// src/components/wishlist/ShareWishlistCard.tsx
// Create, copy, share, replace or turn off your wishlist link.
// The link opens the website's read-only wishlist page in any browser, so people don't need the app or an account.
// "Send as a list" shares the titles as a message, for when a link isn't wanted.

import { colors, fonts, tc, themedStyles } from "@/constants/archive";
import { showAlert } from "@/lib/dialog";
import {
  loadShare,
  rotateShare,
  setShareEnabled,
  shareUrlFor,
  wishlistAsText,
  type ShareRow,
  type WishlistItem,
} from "@/lib/wishlist";
import * as Clipboard from "expo-clipboard";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Share,
  Text,
  View,
} from "react-native";
import Svg, { Path, Rect } from "react-native-svg";

export default function ShareWishlistCard({
  userId,
  items,
}: {
  userId: string | null;
  items: Pick<WishlistItem, "title" | "author">[];
}) {
  const itemCount = items.length;
  const [share, setShare] = useState<ShareRow | null>(null);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!userId) return;
    let active = true;
    loadShare(userId)
      .then((row) => active && setShare(row))
      .catch((e: Error) => active && setError(e.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [userId]);

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2500);
    return () => clearTimeout(t);
  }, [copied]);

  const url = share ? shareUrlFor(share.token) : "";

  async function create(replace: boolean) {
    const go = async () => {
      setWorking(true);
      setError("");
      try {
        const token = await rotateShare();
        setShare({ token, enabled: true });
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setWorking(false);
      }
    };
    if (!replace) return go();
    showAlert(
      "Make a new link?",
      "Anyone with the old link won't be able to open it any more.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Make new link", style: "destructive", onPress: go },
      ],
    );
  }

  async function toggle(enabled: boolean) {
    if (!userId) return;
    setWorking(true);
    setError("");
    try {
      await setShareEnabled(userId, enabled);
      setShare((s) => (s ? { ...s, enabled } : s));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWorking(false);
    }
  }

  async function copy() {
    if (!url) return;
    await Clipboard.setStringAsync(url);
    setCopied(true);
  }

  async function shareLink() {
    if (!url) return;
    try {
      // iOS shows the link as a preview; Android puts it in the message
      await Share.share(
        Platform.OS === "ios"
          ? { message: "Here are the books I'd love to read 📚", url }
          : {
              title: "My book wishlist",
              message: `Here are the books I'd love to read 📚\n${url}`,
            },
      );
    } catch {
      // closed the share sheet
    }
  }

  async function shareList() {
    if (!itemCount) return;
    try {
      await Share.share({
        title: "My book wishlist",
        message: wishlistAsText(items),
      });
    } catch {
      // closed the share sheet
    }
  }

  const listButton =
    itemCount > 0 ? (
      <Pressable
        onPress={shareList}
        hitSlop={8}
        accessibilityRole="button"
        accessibilityHint="Shares the titles as a message instead of a link"
      >
        <Text style={styles.link}>Send as a list instead</Text>
      </Pressable>
    ) : null;

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.icon}>
          <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
            <Rect
              x={3}
              y={8}
              width={18}
              height={4}
              rx={1}
              stroke={tc(colors.navy)}
              strokeWidth={1.7}
            />
            <Path
              d="M12 8v13M5 12v9h14v-9M12 8c-1.5-3-5-3.5-5-1.5S10 8 12 8zM12 8c1.5-3 5-3.5 5-1.5S14 8 12 8z"
              stroke={tc(colors.navy)}
              strokeWidth={1.7}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </Svg>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Share your wishlist</Text>
          <Text style={styles.sub}>
            Send a link when someone asks what books to get you. It opens in any
            browser: no app, account or download, and they can only view it.
          </Text>
        </View>
      </View>

      <View style={{ marginTop: 16 }}>
        {loading ? (
          <View style={styles.skeleton} />
        ) : !share ? (
          <Pressable
            onPress={() => create(false)}
            disabled={working || !userId}
            style={({ pressed }) => [
              styles.btnDark,
              { alignSelf: "flex-start" },
              (pressed || working) && { opacity: 0.8 },
            ]}
            accessibilityRole="button"
          >
            {working && (
              <ActivityIndicator size="small" color={tc(colors.cream)} />
            )}
            <Text style={styles.btnDarkText}>
              {working ? "Creating link…" : "Create share link"}
            </Text>
          </Pressable>
        ) : !share.enabled ? (
          <View style={{ gap: 12 }}>
            <Text style={styles.muted}>
              Sharing is off. Your old link shows a &quot;not available&quot;
              page.
            </Text>
            <Pressable
              onPress={() => toggle(true)}
              disabled={working}
              style={({ pressed }) => [
                styles.btnDark,
                { alignSelf: "flex-start" },
                (pressed || working) && { opacity: 0.8 },
              ]}
              accessibilityRole="button"
            >
              <Text style={styles.btnDarkText}>Turn sharing on</Text>
            </Pressable>
          </View>
        ) : !url ? (
          <View style={{ gap: 10 }}>
            <Text style={styles.warn}>
              The link is ready, but the app doesn&apos;t know the
              website&apos;s address. Add EXPO_PUBLIC_SITE_URL to .env.
            </Text>
            {listButton}
          </View>
        ) : (
          <>
            {/* The whole link, wrapping onto more lines if needed; tap and hold to select */}
            <View style={styles.urlBox}>
              <Text
                style={styles.url}
                selectable
                accessibilityLabel={`Your share link: ${url}`}
              >
                {url}
              </Text>
            </View>
            <View style={styles.row}>
              <Pressable
                onPress={copy}
                style={({ pressed }) => [
                  styles.btnDark,
                  { flex: 1 },
                  pressed && { opacity: 0.8 },
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.btnDarkText}>
                  {copied ? "Copied ✓" : "Copy link"}
                </Text>
              </Pressable>
              <Pressable
                onPress={shareLink}
                style={({ pressed }) => [
                  styles.btnOutline,
                  { flex: 1 },
                  pressed && { opacity: 0.8 },
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.btnOutlineText}>Share</Text>
              </Pressable>
            </View>
            {itemCount === 0 && (
              <Text style={[styles.warn, { marginTop: 10 }]}>
                Your wishlist is empty, so the link will show no books yet.
              </Text>
            )}
            <View style={styles.links}>
              {listButton}
              <Pressable
                onPress={() => create(true)}
                disabled={working}
                hitSlop={8}
              >
                <Text style={styles.link}>Make a new link</Text>
              </Pressable>
              <Pressable
                onPress={() => toggle(false)}
                disabled={working}
                hitSlop={8}
              >
                <Text style={[styles.link, { color: tc("#a14e43") }]}>
                  Turn off sharing
                </Text>
              </Pressable>
            </View>
          </>
        )}
        {!!error && <Text style={styles.error}>{error}</Text>}
      </View>
    </View>
  );
}

const styles = themedStyles(() => ({
  card: {
    borderRadius: 24,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
    padding: 18,
  },
  head: { flexDirection: "row", gap: 14 },
  icon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.lilacSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 21,
    lineHeight: 27,
    color: colors.navy,
  },
  sub: { marginTop: 4, fontSize: 13.5, lineHeight: 20, color: colors.slate500 },
  skeleton: {
    height: 48,
    borderRadius: 14,
    backgroundColor: "rgba(15,23,42,0.05)",
  },
  urlBox: {
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.1)",
    backgroundColor: colors.cream,
    paddingHorizontal: 14,
    paddingVertical: 11,
    justifyContent: "center",
  },
  url: { fontSize: 13.5, lineHeight: 20, color: colors.slate600 },
  row: { flexDirection: "row", gap: 10, marginTop: 10 },
  btnDark: {
    minHeight: 46,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 23,
    backgroundColor: colors.navy,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnDarkText: { color: colors.cream, fontSize: 14.5, fontWeight: "600" },
  btnOutline: {
    minHeight: 46,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 23,
    borderWidth: 1,
    borderColor: colors.sage,
    alignItems: "center",
    justifyContent: "center",
  },
  btnOutlineText: { color: colors.sageDark, fontSize: 14.5, fontWeight: "600" },
  links: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 20,
    rowGap: 8,
    marginTop: 14,
  },
  link: {
    fontSize: 13.5,
    color: colors.slate500,
    textDecorationLine: "underline",
  },
  muted: { fontSize: 14, lineHeight: 20, color: colors.slate500 },
  warn: { fontSize: 12.5, lineHeight: 18, color: "#8a6a22" },
  error: { marginTop: 10, fontSize: 13, color: "#a14e43" },
}));
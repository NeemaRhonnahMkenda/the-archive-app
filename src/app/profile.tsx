// src/app/profile.tsx
// Profile: how your family sees you (picture and username) and keeping your account secure.
// Mirrors the website's profile page, plus: camera or library with a square crop,
// a shelf summary, undo for username edits, and "Sign out everywhere".

import { goToMainPage } from "@/lib/nav";
import type { User } from "@supabase/supabase-js";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  Text,
  TextInput,
  useWindowDimensions,
  View
} from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import Animated, { FadeInDown } from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import Glow from "@/components/Glow";
import Toast, { type ToastState } from "@/components/book/Toast";
import ProfileMenu from "@/components/nav/ProfileMenu";
import AppearanceCard from "@/components/profile/AppearanceCard";
import AvatarSheet from "@/components/profile/AvatarSheet";
import PasswordField from "@/components/profile/PasswordField";
import RemindersCard from "@/components/profile/RemindersCard";
import UserAvatar from "@/components/profile/UserAvatar";
import WidgetsCard from "@/components/profile/WidgetsCard";
import { bd, bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import { showAlert } from "@/lib/dialog";
import {
  changePassword,
  formatLongDate,
  isEmailUser,
  loadProfile,
  loadShelfSummary,
  passwordChecks,
  removeAvatar,
  saveUsername,
  signOut,
  uploadAvatar,
  validateUsername,
  type ShelfSummary,
} from "@/lib/profile";
import { supabase } from "@/lib/supabase";

const SIDE = 16;
const MAX_WIDTH = 1000;
const WIDE = 900;

type Notice = { type: "error" | "success"; message: string } | null;

export default function ProfilePage() {
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");

  // Profile
  const [savedUsername, setSavedUsername] = useState("");
  const [username, setUsername] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [createdAt, setCreatedAt] = useState<string | null>(null);
  const [summary, setSummary] = useState<ShelfSummary | null>(null);

  const [savingUsername, setSavingUsername] = useState(false);
  const [usernameNotice, setUsernameNotice] = useState<Notice>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarSheet, setAvatarSheet] = useState(false);

  // Password
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [changing, setChanging] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<Notice>(null);
  const nextRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const confirmRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  const [signingOut, setSigningOut] = useState<"local" | "global" | null>(null);
  const [toast, setToast] = useState<ToastState>(null);
  const showToast = (type: "success" | "error", message: string) =>
    setToast({ type, message, key: Date.now() });

  // ============================================================
  // Load
  // ============================================================

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setLoadError("");
    try {
      // getUser checks with the server, so a revoked session is caught here
      const {
        data: { user: authUser },
        error,
      } = await supabase.auth.getUser();
      if (error || !authUser) {
        router.replace("/login");
        return;
      }
      setUser(authUser);
      const [profile, shelf] = await Promise.all([
        loadProfile(authUser.id),
        loadShelfSummary(authUser.id),
      ]);
      setSavedUsername(profile?.username ?? "");
      setUsername(profile?.username ?? "");
      setAvatarUrl(profile?.avatar_url ?? null);
      setCreatedAt(profile?.created_at ?? null);
      setSummary(shelf);
    } catch (e) {
      setLoadError(
        (e as Error).message ||
          "Something went wrong while loading your profile.",
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // ============================================================
  // Derived
  // ============================================================

  const trimmed = username.trim();
  const usernameChanged = trimmed !== savedUsername;
  const usernameError = trimmed ? validateUsername(trimmed) : null;
  const emailUser = isEmailUser(user);

  const checks = passwordChecks(next);
  const strength = checks.filter((c) => c.met).length;
  const matches = confirm.length > 0 && next === confirm;
  const mismatch = confirm.length > 0 && next !== confirm;

  const displayName = savedUsername
    ? `@${savedUsername}`
    : user?.email?.split("@")[0] || "Reader";
  const avatarLabel = savedUsername || user?.email || "?";
  const memberSince = formatLongDate(createdAt || user?.created_at);

  // ============================================================
  // Actions
  // ============================================================

  async function submitUsername() {
    if (!user || savingUsername) return;
    setUsernameNotice(null);
    const problem = validateUsername(trimmed);
    if (problem) return setUsernameNotice({ type: "error", message: problem });
    if (!usernameChanged) return;
    setSavingUsername(true);
    try {
      await saveUsername(user.id, trimmed);
      setSavedUsername(trimmed);
      setUsername(trimmed);
      if (!createdAt) setCreatedAt(new Date().toISOString());
      setUsernameNotice({
        type: "success",
        message: `Username saved. Your family will see @${trimmed}.`,
      });
    } catch (e) {
      setUsernameNotice({ type: "error", message: (e as Error).message });
    } finally {
      setSavingUsername(false);
    }
  }

  async function handlePicked(file: { uri: string; fileSize?: number | null }) {
    if (!user) return;
    setAvatarBusy(true);
    try {
      const url = await uploadAvatar(user.id, file);
      setAvatarUrl(url);
      if (!createdAt) setCreatedAt(new Date().toISOString());
      showToast("success", "Profile picture updated.");
    } catch (e) {
      showToast(
        "error",
        (e as Error).message ||
          "Something went wrong while uploading your picture.",
      );
    } finally {
      setAvatarBusy(false);
    }
  }

  function confirmRemoveAvatar() {
    if (!user || !avatarUrl) return;
    showAlert(
      "Remove your profile picture?",
      "Your initials will show instead.",
      [
        { text: "Keep it", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: async () => {
            setAvatarBusy(true);
            try {
              await removeAvatar(user.id);
              setAvatarUrl(null);
              showToast("success", "Profile picture removed.");
            } catch (e) {
              showToast("error", (e as Error).message);
            } finally {
              setAvatarBusy(false);
            }
          },
        },
      ],
    );
  }

  async function submitPassword() {
    if (changing) return;
    setPasswordNotice(null);
    const fail = (message: string) =>
      setPasswordNotice({ type: "error", message });
    if (!user?.email)
      return fail("We couldn't find the email for your account.");
    if (!current) return fail("Enter your current password.");
    if (next.length < 8)
      return fail("Your new password needs at least 8 characters.");
    if (next !== confirm) return fail("The new passwords don't match.");
    if (next === current)
      return fail("Choose a password that's different from your current one.");
    setChanging(true);
    try {
      await changePassword(user.email, current, next);
      setCurrent("");
      setNext("");
      setConfirm("");
      setPasswordNotice({
        type: "success",
        message: "Password changed. Use it next time you sign in.",
      });
    } catch (e) {
      fail(
        (e as Error).message ||
          "Something went wrong while changing your password.",
      );
    } finally {
      setChanging(false);
    }
  }

  function confirmSignOut(scope: "local" | "global") {
    const global = scope === "global";
    showAlert(
      global ? "Sign out everywhere?" : "Sign out?",
      global
        ? "You'll be signed out on this phone and every other device and browser. Use this if you've lost a device."
        : user?.email
          ? `You're signed in as ${user.email}.`
          : undefined,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: global ? "Sign out everywhere" : "Sign out",
          style: "destructive",
          onPress: async () => {
            setSigningOut(scope);
            try {
              await signOut(scope); // the app takes you to the landing page
            } catch (e) {
              setSigningOut(null);
              showToast("error", (e as Error).message);
            }
          },
        },
      ],
    );
  }

  // ============================================================
  // Render
  // ============================================================

  const topBar = (
    <View style={styles.topBar}>
      <Text style={styles.wordmark} maxFontSizeMultiplier={1.2}>
        The Archive
      </Text>
      <ProfileMenu />
    </View>
  );

  if (loading) {
    return (
      <View style={styles.screen}>
        <Glow />
        <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
          {topBar}
          <View
            style={[styles.inner, { paddingTop: 20, gap: 16 }]}
            accessibilityLabel="Loading your profile"
            accessibilityState={{ busy: true }}
          >
            <View style={[styles.skel, { width: 160, height: 40 }]} />
            <View style={[styles.skel, { height: 300, borderRadius: 26 }]} />
            <View style={[styles.skel, { height: 220, borderRadius: 26 }]} />
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const identity = (
    <View style={styles.card}>
      <LinearGradient
        colors={[bg("#d8d0e3"), bg("#c9d6c9")]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.band}
      />
      <View style={styles.identityBody}>
        <View style={{ marginTop: -48 }}>
          <Pressable
            onPress={() => setAvatarSheet(true)}
            disabled={avatarBusy}
            accessibilityRole="button"
            accessibilityLabel={
              avatarUrl ? "Change profile picture" : "Add profile picture"
            }
          >
            <UserAvatar
              url={avatarUrl}
              label={avatarLabel}
              size={96}
              busy={avatarBusy}
              ring
            />
            <View style={styles.camera}>
              <Text style={styles.cameraText}>✎</Text>
            </View>
          </Pressable>
        </View>
        <Text style={styles.displayName}>{displayName}</Text>
        <Text style={styles.email} selectable>
          {user?.email}
        </Text>
        {!savedUsername && (
          <View style={styles.nudge}>
            <Text style={styles.nudgeText}>
              Pick a username so your family knows it&apos;s you.
            </Text>
          </View>
        )}
      </View>

      {summary && (
        <View style={styles.stats}>
          <Stat
            value={summary.books}
            label={summary.books === 1 ? "Book" : "Books"}
            onPress={() => goToMainPage("/library")}
          />
          <View style={styles.statDivider} />
          <Stat
            value={summary.finished}
            label="Finished"
            onPress={() => goToMainPage("/reading")}
          />
          <View style={styles.statDivider} />
          <Stat
            value={summary.familyName ? "✓" : "–"}
            label={summary.familyName ? "In a family" : "No family"}
            onPress={() => goToMainPage("/family")}
          />
        </View>
      )}

      <View style={styles.dl}>
        {!!summary?.familyName && (
          <Row label="Family" value={summary.familyName} />
        )}
        <Row label="Member since" value={memberSince} />
        <Row
          label="Sign-in method"
          value={emailUser ? "Email and password" : "Social sign-in"}
        />
      </View>
    </View>
  );

  const publicProfile = (
    <View style={styles.card}>
      <View style={styles.cardPad}>
        <Text style={styles.h2} accessibilityRole="header">
          Public profile
        </Text>
        <Text style={styles.cardSub}>
          Family members see your picture and username.
        </Text>

        {/* Picture */}
        <View style={[styles.pictureRow, width < 380 && { flexWrap: "wrap" }]}>
          <UserAvatar
            url={avatarUrl}
            label={avatarLabel}
            size={60}
            busy={avatarBusy}
          />
          <View style={{ flex: 1, minWidth: 140 }}>
            <Text style={styles.pictureTitle}>Profile picture</Text>
            <Text style={styles.tiny}>
              Take a photo or choose one. It&apos;s cropped square and resized
              for you.
            </Text>
          </View>
          <Pressable
            onPress={() => setAvatarSheet(true)}
            disabled={avatarBusy}
            style={({ pressed }) => [
              styles.btnNavySmall,
              avatarBusy && { opacity: 0.5 },
              pressed && { backgroundColor: bg(colors.sage) },
            ]}
            accessibilityRole="button"
          >
            <Text style={styles.btnNavySmallText}>
              {avatarBusy ? "Uploading…" : avatarUrl ? "Change" : "Upload"}
            </Text>
          </Pressable>
        </View>

        {/* Username */}
        <Text style={[styles.label, { marginTop: 24 }]}>Username</Text>
        <View
          style={[
            styles.usernameBox,
            !!usernameError && { borderColor: bd("#e0a79d") },
          ]}
        >
          <Text style={styles.at}>@</Text>
          <TextInput
            value={username}
            onChangeText={(v) => {
              setUsername(v.replace(/\s/g, ""));
              setUsernameNotice(null);
            }}
            placeholder="yourname"
            placeholderTextColor={tc(colors.slate400)}
            maxLength={30}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            textContentType="username"
            returnKeyType="done"
            onSubmitEditing={submitUsername}
            editable={!savingUsername}
            style={styles.usernameInput}
            accessibilityLabel="Username"
            accessibilityHint="3 to 30 characters: letters, numbers, underscores, dots and hyphens"
            maxFontSizeMultiplier={1.3}
          />
          {usernameChanged && !!savedUsername && (
            <Pressable
              onPress={() => {
                setUsername(savedUsername);
                setUsernameNotice(null);
              }}
              hitSlop={8}
              style={{ paddingHorizontal: 10 }}
              accessibilityLabel="Undo username change"
            >
              <Text style={styles.undo}>Undo</Text>
            </Pressable>
          )}
        </View>
        <View style={styles.helpRow}>
          <Text
            style={[
              styles.tiny,
              { flex: 1 },
              !!usernameError && { color: tc("#a14e43") },
            ]}
            accessibilityLiveRegion="polite"
          >
            {usernameError ||
              "3 to 30 characters: letters, numbers, underscores, dots and hyphens."}
          </Text>
          <Text style={styles.tiny}>{username.length}/30</Text>
        </View>
        <Pressable
          onPress={submitUsername}
          disabled={
            savingUsername || !usernameChanged || !!usernameError || !trimmed
          }
          style={({ pressed }) => [
            styles.btnSage,
            (savingUsername ||
              !usernameChanged ||
              !!usernameError ||
              !trimmed) && { opacity: 0.4 },
            pressed && { opacity: 0.85 },
          ]}
          accessibilityRole="button"
        >
          {savingUsername && (
            <ActivityIndicator size="small" color={tc("#fff")} />
          )}
          <Text style={styles.btnSageText}>
            {savingUsername
              ? "Saving…"
              : savedUsername
                ? "Save username"
                : "Create profile"}
          </Text>
        </Pressable>
        <InlineNotice notice={usernameNotice} />
      </View>
    </View>
  );

  const password = (
    <View style={styles.card}>
      <View style={styles.cardPad}>
        <Text style={styles.h2} accessibilityRole="header">
          Password
        </Text>
        {!emailUser ? (
          <Text style={[styles.cardSub, { lineHeight: 21 }]}>
            You sign in with a social account, so there&apos;s no password to
            change here. Manage it with that provider instead.
          </Text>
        ) : (
          <View style={{ gap: 16, marginTop: 18 }}>
            <PasswordField
              label="Current password"
              value={current}
              onChangeText={setCurrent}
              returnKeyType="next"
              onSubmitEditing={() => nextRef.current?.focus()}
              editable={!changing}
            />
            <View style={[{ gap: 16 }, wide && { flexDirection: "row" }]}>
              <View style={wide ? { flex: 1 } : undefined}>
                <PasswordField
                  ref={nextRef}
                  label="New password"
                  value={next}
                  onChangeText={setNext}
                  newPassword
                  returnKeyType="next"
                  onSubmitEditing={() => confirmRef.current?.focus()}
                  editable={!changing}
                />
              </View>
              <View style={wide ? { flex: 1 } : undefined}>
                <PasswordField
                  ref={confirmRef}
                  label="Confirm new password"
                  value={confirm}
                  onChangeText={setConfirm}
                  newPassword
                  invalid={mismatch}
                  returnKeyType="go"
                  onSubmitEditing={submitPassword}
                  editable={!changing}
                />
                <Text
                  style={[
                    styles.tiny,
                    { marginTop: 6, minHeight: 17 },
                    mismatch && { color: tc("#a14e43") },
                    matches && { color: tc("#4a5c4b") },
                  ]}
                  accessibilityLiveRegion="polite"
                >
                  {mismatch
                    ? "Passwords don't match"
                    : matches
                      ? "Passwords match"
                      : ""}
                </Text>
              </View>
            </View>

            {/* Strength */}
            <View>
              <View style={styles.meter} accessible={false}>
                {[0, 1, 2].map((i) => (
                  <View
                    key={i}
                    style={[
                      styles.meterBar,
                      !!next &&
                        i < strength && {
                          backgroundColor: bg(
                            strength === 1
                              ? "#c0675b"
                              : strength === 2
                                ? "#c5a24a"
                                : colors.sage,
                          ),
                        },
                    ]}
                  />
                ))}
              </View>
              <View style={[styles.checks, wide && { flexDirection: "row" }]}>
                {checks.map((c) => (
                  <View
                    key={c.label}
                    style={styles.check}
                    accessible
                    accessibilityLabel={`${c.label}, ${c.met ? "met" : "not met"}`}
                  >
                    <View
                      style={[
                        styles.checkDot,
                        c.met && { backgroundColor: bg(colors.sage) },
                      ]}
                    >
                      {c.met && <Text style={styles.checkMark}>✓</Text>}
                    </View>
                    <Text
                      style={[styles.tiny, c.met && { color: tc("#4a5c4b") }]}
                    >
                      {c.label}
                    </Text>
                  </View>
                ))}
              </View>
            </View>

            <InlineNotice notice={passwordNotice} />
            <Pressable
              onPress={submitPassword}
              disabled={changing || !current || !next || !confirm}
              style={({ pressed }) => [
                styles.btnNavy,
                (changing || !current || !next || !confirm) && { opacity: 0.4 },
                pressed && { opacity: 0.85 },
              ]}
              accessibilityRole="button"
            >
              {changing && (
                <ActivityIndicator size="small" color={tc("#fff")} />
              )}
              <Text style={styles.btnNavyText}>
                {changing ? "Changing password…" : "Change password"}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  );

  const session = (
    <View style={[styles.card, { backgroundColor: bg(colors.cardSoft) }]}>
      <View style={styles.cardPad}>
        <Text style={styles.h2} accessibilityRole="header">
          Sign out
        </Text>
        <Text style={styles.cardSub}>
          End your session on this device, or everywhere you&apos;re signed in.
        </Text>
        <View
          style={[
            { gap: 10, marginTop: 16 },
            width >= 480 && { flexDirection: "row" },
          ]}
        >
          <Pressable
            onPress={() => confirmSignOut("local")}
            disabled={!!signingOut}
            style={({ pressed }) => [
              styles.btnDanger,
              width >= 480 && { flex: 1 },
              pressed && { backgroundColor: bg("#f8e9e5") },
            ]}
            accessibilityRole="button"
          >
            {signingOut === "local" && (
              <ActivityIndicator size="small" color={tc("#a14e43")} />
            )}
            <Text style={styles.btnDangerText}>
              {signingOut === "local" ? "Signing out…" : "Sign out"}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => confirmSignOut("global")}
            disabled={!!signingOut}
            style={({ pressed }) => [
              styles.btnGhost,
              width >= 480 && { flex: 1 },
              pressed && { opacity: 0.7 },
            ]}
            accessibilityRole="button"
          >
            {signingOut === "global" && (
              <ActivityIndicator size="small" color={tc(colors.slate500)} />
            )}
            <Text style={styles.btnGhostText}>
              {signingOut === "global" ? "Signing out…" : "Sign out everywhere"}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        {topBar}
        <View style={{ flex: 1 }}>
          <KeyboardAwareScrollView
            bottomOffset={28}
            contentContainerStyle={{ paddingBottom: 60 }}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  setRefreshing(true);
                  load(true);
                }}
                tintColor={tc(colors.sage)}
                colors={[bg(colors.sage)]}
              />
            }
          >
            <View style={styles.inner}>
              <Animated.View
                entering={FadeInDown.duration(400)}
                style={{ marginBottom: 24 }}
              >
                <Text style={styles.h1} maxFontSizeMultiplier={1.3}>
                  Profile
                </Text>
                <Text style={styles.lead}>
                  Choose how your family sees you, and keep your account secure.
                </Text>
              </Animated.View>

              {!!loadError && (
                <View style={{ marginBottom: 18 }}>
                  <InlineNotice
                    notice={{ type: "error", message: loadError }}
                  />
                </View>
              )}

              {wide ? (
                <View
                  style={{
                    flexDirection: "row",
                    gap: 24,
                    alignItems: "flex-start",
                  }}
                >
                  <View style={{ width: 300 }}>{identity}</View>
                  <View style={{ flex: 1, minWidth: 0, gap: 20 }}>
                    {publicProfile}
                    {password}
                    <AppearanceCard />
                    <RemindersCard userId={user?.id ?? null} />
                    <WidgetsCard userId={user?.id ?? null} />
                    {session}
                  </View>
                </View>
              ) : (
                <View style={{ gap: 20 }}>
                  {identity}
                  {publicProfile}
                  {password}
                  <AppearanceCard />
                    <RemindersCard userId={user?.id ?? null} />
                    <WidgetsCard userId={user?.id ?? null} />
                  {session}
                </View>
              )}
            </View>
          </KeyboardAwareScrollView>
        </View>
      </SafeAreaView>

      <AvatarSheet
        open={avatarSheet}
        hasPicture={!!avatarUrl}
        onClose={() => setAvatarSheet(false)}
        onPicked={handlePicked}
        onRemove={confirmRemoveAvatar}
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </View>
  );
}

// ============================================================
// Small pieces
// ============================================================

function InlineNotice({ notice }: { notice: Notice }) {
  if (!notice) return null;
  const error = notice.type === "error";
  return (
    <View
      style={[
        styles.notice,
        { backgroundColor: bg(error ? "#f8e9e5" : "#eef3ee") },
      ]}
      accessibilityLiveRegion="polite"
      accessibilityRole={error ? "alert" : undefined}
    >
      <View
        style={[
          styles.noticeDot,
          { backgroundColor: bg(error ? "#c0675b" : colors.sage) },
        ]}
      >
        <Text style={styles.noticeMark}>{error ? "!" : "✓"}</Text>
      </View>
      <Text
        style={[
          styles.noticeText,
          { color: tc(error ? "#a14e43" : "#4a5c4b") },
        ]}
      >
        {notice.message}
      </Text>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue} numberOfLines={2}>
        {value}
      </Text>
    </View>
  );
}

function Stat({
  value,
  label,
  onPress,
}: {
  value: number | string;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.stat, pressed && { opacity: 0.6 }]}
      accessibilityRole="link"
      accessibilityLabel={`${value} ${label}`}
    >
      <Text style={styles.statValue} maxFontSizeMultiplier={1.2}>
        {value}
      </Text>
      <Text
        style={styles.statLabel}
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
      >
        {label}
      </Text>
    </Pressable>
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
  },
  wordmark: { fontFamily: fonts.serif, fontSize: 20, color: colors.navy },
  inner: {
    width: "100%",
    maxWidth: MAX_WIDTH,
    alignSelf: "center",
    paddingHorizontal: SIDE,
    paddingTop: 8,
  },
  skel: { backgroundColor: "rgba(15,23,42,0.07)", borderRadius: 12 },

  h1: {
    fontFamily: fonts.serif,
    fontSize: 40,
    lineHeight: 48,
    color: colors.navy,
  },
  lead: {
    marginTop: 6,
    fontSize: 15.5,
    lineHeight: 23,
    color: colors.slate500,
  },
  h2: {
    fontFamily: fonts.serif,
    fontSize: 24,
    lineHeight: 30,
    color: colors.navy,
  },
  cardSub: {
    marginTop: 4,
    fontSize: 14,
    lineHeight: 20,
    color: colors.slate500,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.slate600,
    marginBottom: 8,
  },
  tiny: { fontSize: 12, lineHeight: 17, color: colors.slate400 },

  card: {
    borderRadius: 26,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
    overflow: "hidden",
  },
  cardPad: { padding: 20 },

  band: { height: 84 },
  identityBody: {
    alignItems: "center",
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  camera: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.sage,
    borderWidth: 4,
    borderColor: "#fff",
    alignItems: "center",
    justifyContent: "center",
  },
  cameraText: { color: "#fff", fontSize: 13 },
  displayName: {
    marginTop: 14,
    fontFamily: fonts.serif,
    fontSize: 24,
    color: colors.navy,
    textAlign: "center",
  },
  email: {
    marginTop: 2,
    fontSize: 13.5,
    color: colors.slate500,
    textAlign: "center",
  },
  nudge: {
    marginTop: 14,
    borderRadius: 12,
    backgroundColor: "#f8f0dc",
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  nudgeText: { fontSize: 12.5, color: "#8a6a22", textAlign: "center" },
  stats: {
    flexDirection: "row",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.06)",
    paddingVertical: 12,
  },
  stat: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 4,
    minHeight: 48,
    justifyContent: "center",
  },
  statValue: { fontFamily: fonts.serif, fontSize: 22, color: colors.navy },
  statLabel: { fontSize: 11.5, color: colors.slate400 },
  statDivider: { width: 1, height: 28, backgroundColor: "rgba(15,23,42,0.08)" },
  dl: {
    borderTopWidth: 1,
    borderTopColor: "rgba(15,23,42,0.06)",
    paddingHorizontal: 20,
    paddingVertical: 16,
    gap: 10,
  },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 16 },
  rowLabel: { fontSize: 13.5, color: colors.slate400 },
  rowValue: {
    flexShrink: 1,
    fontSize: 13.5,
    color: colors.slate600,
    textAlign: "right",
  },

  pictureRow: {
    marginTop: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.cream,
  },
  pictureTitle: { fontSize: 14.5, fontWeight: "600", color: colors.slate600 },
  usernameBox: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: colors.cream,
    paddingLeft: 14,
  },
  at: { fontSize: 16, fontWeight: "600", color: colors.sage, marginRight: 4 },
  usernameInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 16,
    color: colors.navy,
    paddingVertical: 12,
    paddingRight: 12,
    includeFontPadding: false,
  },
  undo: { fontSize: 13, fontWeight: "600", color: colors.sageDark },
  helpRow: { flexDirection: "row", gap: 12, marginTop: 6 },

  meter: { flexDirection: "row", gap: 6 },
  meterBar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: "#f1f5f9" },
  checks: { marginTop: 10, gap: 8, flexWrap: "wrap", columnGap: 16 },
  check: { flexDirection: "row", alignItems: "center", gap: 8 },
  checkDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: "#f1f5f9",
    alignItems: "center",
    justifyContent: "center",
  },
  checkMark: { fontSize: 9, color: "#fff", fontWeight: "800" },

  notice: {
    marginTop: 12,
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  noticeDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  noticeMark: { color: "#fff", fontSize: 11, fontWeight: "800" },
  noticeText: { flex: 1, fontSize: 13.5, lineHeight: 20 },

  btnSage: {
    marginTop: 14,
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: colors.sage,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  btnSageText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  btnNavy: {
    minHeight: 50,
    borderRadius: 25,
    backgroundColor: colors.navy,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  btnNavyText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  btnNavySmall: {
    minHeight: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    backgroundColor: colors.navy,
    justifyContent: "center",
  },
  btnNavySmallText: { color: "#fff", fontSize: 13.5, fontWeight: "600" },
  btnDanger: {
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "#e0a79d",
    backgroundColor: "#fff",
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  btnDangerText: { color: "#a14e43", fontSize: 14.5, fontWeight: "600" },
  btnGhost: {
    minHeight: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.12)",
    backgroundColor: "transparent",
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  btnGhostText: { color: colors.slate600, fontSize: 14.5, fontWeight: "600" },
}));
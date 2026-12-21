// src/app/login.tsx
// Sign in, or create an account, with the same email and password as the website.
//
// Layout: a calm header (mini book stack + heading) and a white sheet below it with the form.
// Android note: the text fields deliberately sit in plain (non-animated) views, and the
// keyboard pushes the sheet up on both platforms, so the fields are never hidden or blurred.

import { router } from "expo-router";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  Text,
  TextInput,
  View,
  type TextInputProps
} from "react-native";
import {
  KeyboardAwareScrollView,
  type KeyboardAwareScrollViewRef,
} from "react-native-keyboard-controller";
import Animated, {
  FadeIn,
  FadeInDown,
  FadeInUp,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Path, Rect } from "react-native-svg";

import Glow from "@/components/Glow";
import { bg, colors, fonts, tc, themedStyles } from "@/constants/archive";
import { supabase } from "@/lib/supabase";

type Mode = "signin" | "signup";
type Notice = { kind: "error" | "info"; text: string } | null;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 8;

const COPY = {
  signin: {
    eyebrow: "WELCOME BACK",
    title: "Pick up where\nyou left off.",
    lead: "Use the same email and password as the website.",
    button: "Sign in",
  },
  signup: {
    eyebrow: "START YOUR ARCHIVE",
    title: "Every book,\nin one place.",
    lead: "Catalogue your shelves, log your reading and keep your reviews.",
    button: "Create account",
  },
} as const;

// Supabase's messages, in plainer words
function friendlyError(message: string) {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials"))
    return "That email and password don't match. Check them and try again.";
  if (m.includes("email not confirmed"))
    return "Confirm your email first. Check your inbox for the link we sent.";
  if (m.includes("already registered") || m.includes("already been registered"))
    return "There's already an account with that email. Try signing in instead.";
  if (m.includes("rate limit") || m.includes("too many"))
    return "Too many attempts. Wait a minute, then try again.";
  if (m.includes("network") || m.includes("fetch"))
    return "Couldn't reach the server. Check your connection and try again.";
  if (m.includes("password")) return message;
  return "Something went wrong. Try again.";
}

// ------------------------------------------------------------
// Icons
// ------------------------------------------------------------

const stroke = {
  strokeWidth: 1.7,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  fill: "none",
} as const;

function BackIcon() {
  return (
    <Svg width={22} height={22} viewBox="0 0 24 24">
      <Path d="M15 18l-6-6 6-6" stroke={tc(colors.navy)} {...stroke} />
    </Svg>
  );
}
function MailIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Rect
        x={3}
        y={5}
        width={18}
        height={14}
        rx={3}
        stroke={tc(color)}
        {...stroke}
      />
      <Path d="m4 7 8 6 8-6" stroke={tc(color)} {...stroke} />
    </Svg>
  );
}
function LockIcon({ color }: { color: string }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Rect
        x={5}
        y={10.5}
        width={14}
        height={10}
        rx={2.5}
        stroke={tc(color)}
        {...stroke}
      />
      <Path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" stroke={tc(color)} {...stroke} />
    </Svg>
  );
}
function EyeIcon({ open }: { open: boolean }) {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"
        stroke={tc(colors.slate500)}
        {...stroke}
      />
      <Path
        d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
        stroke={tc(colors.slate500)}
        {...stroke}
      />
      {!open && (
        <Path d="M4 4l16 16" stroke={tc(colors.slate500)} {...stroke} />
      )}
    </Svg>
  );
}
function ArrowIcon() {
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path d="M5 12h14m-5-5 5 5-5 5" stroke={tc(colors.cream)} {...stroke} />
    </Svg>
  );
}

// ------------------------------------------------------------
// Small pieces
// ------------------------------------------------------------

// Three little book spines above the heading
function MiniShelf() {
  const books = [
    { h: 46, w: 14, bg: colors.lilac },
    { h: 56, w: 18, bg: colors.navy },
    { h: 50, w: 15, bg: colors.sage },
    { h: 40, w: 12, bg: colors.gold, tilt: "12deg" },
  ];
  return (
    <View style={styles.shelf} importantForAccessibility="no-hide-descendants">
      <View style={styles.shelfBooks}>
        {books.map((b, i) => (
          <View
            key={i}
            style={{
              width: b.w,
              height: b.h,
              borderRadius: 3,
              backgroundColor: bg(b.bg),
              transform: b.tilt
                ? [{ rotate: b.tilt }, { translateX: 3 }]
                : undefined,
            }}
          >
            <View style={styles.spineBand} />
          </View>
        ))}
      </View>
      <View style={styles.shelfPlank} />
    </View>
  );
}

// Sign in / Create account switch with a sliding highlight
function ModeSwitch({
  mode,
  onChange,
}: {
  mode: Mode;
  onChange: (m: Mode) => void;
}) {
  const [half, setHalf] = useState(0);
  const x = useSharedValue(0);
  const pill = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));

  function choose(m: Mode) {
    x.value = withTiming(m === "signin" ? 0 : half, { duration: 260 });
    onChange(m);
  }

  return (
    <View
      style={styles.switch}
      onLayout={(e) => {
        const next = (e.nativeEvent.layout.width - 8) / 2;
        setHalf(next);
        x.value = mode === "signin" ? 0 : next;
      }}
      accessibilityRole="tablist"
    >
      {half > 0 && (
        <Animated.View
          pointerEvents="none"
          style={[styles.switchPill, { width: half }, pill]}
        />
      )}
      {(["signin", "signup"] as Mode[]).map((m) => (
        <Pressable
          key={m}
          onPress={() => choose(m)}
          style={styles.switchItem}
          accessibilityRole="tab"
          accessibilityState={{ selected: mode === m }}
        >
          <Text
            style={[styles.switchText, mode === m && styles.switchTextActive]}
          >
            {m === "signin" ? "Sign in" : "Create account"}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

type FieldProps = TextInputProps & {
  label: string;
  icon: (color: string) => React.ReactNode;
  error?: string;
  right?: React.ReactNode;
  inputRef?: React.Ref<React.ComponentRef<typeof TextInput>>;
};

// Plain View on purpose: animated parents can steal focus from inputs on Android
function Field({
  label,
  icon,
  error,
  right,
  inputRef,
  onFocus,
  onBlur,
  style,
  ...input
}: FieldProps) {
  const [focused, setFocused] = useState(false);
  const tint = error ? "#b5604f" : focused ? colors.sage : colors.slate400;
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputWrap,
          focused && styles.inputFocused,
          !!error && styles.inputError,
        ]}
      >
        {icon(tint)}
        <TextInput
          ref={inputRef}
          {...input}
          placeholderTextColor={tc(colors.slate400)}
          selectionColor={tc(colors.sage)}
          cursorColor={tc(colors.sage)}
          underlineColorAndroid="transparent"
          style={[styles.input, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
        />
        {right}
      </View>
      {!!error && <Text style={styles.fieldError}>{error}</Text>}
    </View>
  );
}

// ------------------------------------------------------------
// Screen
// ------------------------------------------------------------

export default function Login() {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice>(null);
  const [touched, setTouched] = useState(false); // field errors only after a first attempt

  const scrollRef = useRef<KeyboardAwareScrollViewRef>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const sheetY = useRef(0);

  const copy = COPY[mode];
  const isSignIn = mode === "signin";
  const cleanEmail = email.trim().toLowerCase();
  const emailError =
    touched && !EMAIL_RE.test(cleanEmail)
      ? "Enter a valid email address."
      : undefined;
  const passwordError =
    touched && !password
      ? "Enter your password."
      : touched && !isSignIn && password.length < MIN_PASSWORD
        ? `Use at least ${MIN_PASSWORD} characters.`
        : undefined;

  // Bring the form into view above the keyboard
  function revealForm() {
    setTimeout(
      () =>
        scrollRef.current?.scrollTo({
          y: Math.max(0, sheetY.current - 12),
          animated: true,
        }),
      120,
    );
  }

  function switchMode(next: Mode) {
    setMode(next);
    setNotice(null);
    setTouched(false);
  }

  async function submit() {
    setTouched(true);
    setNotice(null);
    if (
      !EMAIL_RE.test(cleanEmail) ||
      !password ||
      (!isSignIn && password.length < MIN_PASSWORD)
    )
      return;

    Keyboard.dismiss();
    setBusy(true);
    try {
      if (isSignIn) {
        const { error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error)
          setNotice({ kind: "error", text: friendlyError(error.message) });
        // On success the layout sees you're signed in and opens your library
      } else {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (error)
          setNotice({ kind: "error", text: friendlyError(error.message) });
        else if (!data.session) {
          setMode("signin");
          setPassword("");
          setTouched(false);
          setNotice({
            kind: "info",
            text: `Almost there. We sent a link to ${cleanEmail}. Open it to confirm your account, then sign in here.`,
          });
        }
      }
    } catch (err) {
      setNotice({
        kind: "error",
        text: friendlyError(String((err as Error)?.message ?? err)),
      });
    } finally {
      setBusy(false);
    }
  }

  async function forgotPassword() {
    setNotice(null);
    if (!EMAIL_RE.test(cleanEmail)) {
      setTouched(true);
      setNotice({
        kind: "error",
        text: "Enter your email first, then tap Forgot password.",
      });
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail);
    setBusy(false);
    setNotice(
      error
        ? { kind: "error", text: friendlyError(error.message) }
        : {
            kind: "info",
            text: `If there's an account for ${cleanEmail}, a reset link is on its way. Set a new password, then sign in here.`,
          },
    );
  }

  return (
    <View style={styles.screen}>
      <Glow />
      <SafeAreaView style={{ flex: 1 }} edges={["top", "left", "right"]}>
        {/* "padding" on both platforms: Android apps are edge-to-edge now, so the screen no longer shrinks for the keyboard on its own */}
        <View style={{ flex: 1 }}>
          {/* Top bar */}
          <View style={styles.topBar}>
            <Pressable
              onPress={() =>
                router.canGoBack() ? router.back() : router.replace("/")
              }
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Back"
              style={({ pressed }) => [
                styles.back,
                pressed && { opacity: 0.6 },
              ]}
            >
              <BackIcon />
            </Pressable>
            <Text style={styles.wordmark}>The Archive</Text>
            <View style={{ width: 40 }} />
          </View>

          <KeyboardAwareScrollView
            bottomOffset={28}
            ref={scrollRef}
            contentContainerStyle={styles.scroll}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            showsVerticalScrollIndicator={false}
          >
            {/* Header */}
            <Animated.View
              entering={FadeInDown.duration(500)}
              style={styles.header}
            >
              <MiniShelf />
              {/* key = mode makes the heading fade when you switch */}
              <Animated.View
                key={mode}
                entering={FadeIn.duration(280)}
                style={{ alignItems: "center" }}
              >
                <Text style={styles.eyebrow}>{copy.eyebrow}</Text>
                <Text style={styles.title} accessibilityRole="header">
                  {copy.title}
                </Text>
                <Text style={styles.lead}>{copy.lead}</Text>
              </Animated.View>
            </Animated.View>

            {/* Sheet: slides up once, then stays a plain view so the inputs behave */}
            <Animated.View
              entering={FadeInUp.delay(120).duration(550)}
              style={styles.sheetWrap}
              onLayout={(e) => (sheetY.current = e.nativeEvent.layout.y)}
            >
              <View style={styles.sheet}>
                <ModeSwitch mode={mode} onChange={switchMode} />

                <View style={styles.fields}>
                  <Field
                    label="Email"
                    icon={(c) => <MailIcon color={tc(c)} />}
                    value={email}
                    onChangeText={setEmail}
                    placeholder="you@example.com"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    keyboardType="email-address"
                    textContentType="emailAddress"
                    returnKeyType="next"
                    submitBehavior="submit"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                    onFocus={revealForm}
                    error={emailError}
                    editable={!busy}
                  />

                  <Field
                    inputRef={passwordRef}
                    label="Password"
                    icon={(c) => <LockIcon color={tc(c)} />}
                    value={password}
                    onChangeText={setPassword}
                    placeholder={
                      isSignIn
                        ? "Your password"
                        : `At least ${MIN_PASSWORD} characters`
                    }
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete={
                      isSignIn ? "current-password" : "new-password"
                    }
                    textContentType={isSignIn ? "password" : "newPassword"}
                    returnKeyType="go"
                    onSubmitEditing={submit}
                    onFocus={revealForm}
                    error={passwordError}
                    editable={!busy}
                    right={
                      <Pressable
                        onPress={() => setShowPassword((v) => !v)}
                        hitSlop={12}
                        accessibilityRole="button"
                        accessibilityLabel={
                          showPassword ? "Hide password" : "Show password"
                        }
                        style={styles.eye}
                      >
                        <EyeIcon open={showPassword} />
                      </Pressable>
                    }
                  />

                  {/* Fixed-height row so switching modes doesn't make the form jump */}
                  <View style={styles.helperRow}>
                    {isSignIn ? (
                      <Pressable
                        onPress={forgotPassword}
                        hitSlop={10}
                        disabled={busy}
                      >
                        <Text style={styles.link}>Forgot password?</Text>
                      </Pressable>
                    ) : (
                      <Text style={styles.hint}>
                        Use 8 or more characters. A short phrase works well.
                      </Text>
                    )}
                  </View>
                </View>

                {notice && (
                  <Animated.View
                    entering={FadeIn.duration(220)}
                    exiting={FadeOut.duration(150)}
                    style={[
                      styles.notice,
                      notice.kind === "error"
                        ? styles.noticeError
                        : styles.noticeInfo,
                    ]}
                    accessibilityLiveRegion="polite"
                  >
                    <Text
                      style={[
                        styles.noticeText,
                        {
                          color: tc(
                            notice.kind === "error"
                              ? "#a14e43"
                              : colors.sageDark,
                          ),
                        },
                      ]}
                    >
                      {notice.text}
                    </Text>
                  </Animated.View>
                )}

                <Pressable
                  onPress={submit}
                  disabled={busy}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.primary,
                    pressed && styles.primaryPressed,
                    busy && { opacity: 0.8 },
                  ]}
                  android_ripple={{ color: tc("rgba(255,255,255,0.15)") }}
                >
                  {busy ? (
                    <ActivityIndicator color={tc(colors.cream)} />
                  ) : (
                    <>
                      <Text style={styles.primaryText}>{copy.button}</Text>
                      <ArrowIcon />
                    </>
                  )}
                </Pressable>

                <View style={styles.footer}>
                  <Text style={styles.footerText}>
                    {isSignIn
                      ? "New to The Archive?"
                      : "Already have an account?"}
                  </Text>
                  <Pressable
                    onPress={() => switchMode(isSignIn ? "signup" : "signin")}
                    hitSlop={10}
                  >
                    <Text style={styles.link}>
                      {isSignIn ? "Create an account" : "Sign in"}
                    </Text>
                  </Pressable>
                </View>

                <View style={styles.privacy}>
                  <LockIcon color={tc(colors.slate400)} />
                  <Text style={styles.privacyText}>
                    Your notes and reviews are private to you.
                  </Text>
                </View>
              </View>
            </Animated.View>
          </KeyboardAwareScrollView>
        </View>
      </SafeAreaView>
    </View>
  );
}

const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: colors.cream },

  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 6,
  },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.8)",
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  wordmark: { fontFamily: fonts.serif, fontSize: 18, color: colors.navy },

  scroll: { flexGrow: 1 },

  header: {
    alignItems: "center",
    paddingHorizontal: 28,
    paddingTop: 12,
    paddingBottom: 28,
  },
  shelf: { alignItems: "center", marginBottom: 22 },
  shelfBooks: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 3,
    paddingHorizontal: 10,
  },
  spineBand: {
    marginTop: 8,
    height: 3,
    marginHorizontal: 3,
    borderRadius: 2,
    backgroundColor: "rgba(253,250,243,0.45)",
  },
  shelfPlank: {
    marginTop: 1,
    width: 92,
    height: 4,
    borderRadius: 2,
    backgroundColor: "rgba(15,23,42,0.12)",
  },

  eyebrow: {
    fontSize: 12,
    letterSpacing: 3,
    fontWeight: "600",
    color: colors.sage,
    marginBottom: 10,
  },
  title: {
    fontFamily: fonts.serif,
    fontSize: 34,
    lineHeight: 40,
    color: colors.navy,
    textAlign: "center",
  },
  lead: {
    marginTop: 10,
    fontSize: 15,
    lineHeight: 22,
    color: colors.slate600,
    textAlign: "center",
    maxWidth: 320,
  },

  // The sheet fills the rest of the screen, so it reaches the bottom edge on tall phones
  sheetWrap: { flexGrow: 1 },
  sheet: {
    flexGrow: 1,
    gap: 20,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 36,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    backgroundColor: "#ffffff",
    shadowColor: colors.navy,
    shadowOpacity: 0.07,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: -6 },
    elevation: 10,
  },

  switch: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 16,
    backgroundColor: "#f3f1ec",
  },
  switchPill: {
    position: "absolute",
    top: 4,
    bottom: 4,
    left: 4,
    borderRadius: 12,
    backgroundColor: "#fff",
    shadowColor: colors.navy,
    shadowOpacity: 0.1,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  switchItem: {
    flex: 1,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  switchText: { fontSize: 14, fontWeight: "500", color: colors.slate500 },
  switchTextActive: { color: colors.navy, fontWeight: "700" },

  fields: { gap: 16 },
  field: { gap: 7 },
  label: { fontSize: 13, fontWeight: "600", color: colors.navy },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 54,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: "#ebe8e1",
    backgroundColor: "#faf8f3",
    paddingHorizontal: 14,
  },
  inputFocused: { borderColor: colors.sage, backgroundColor: "#fff" },
  inputError: { borderColor: "#dcaea4", backgroundColor: "#fffafa" },
  // No percentage height and no line-height: both can stop Android inputs from showing text
  input: {
    flex: 1,
    minHeight: 50,
    paddingVertical: 0,
    fontSize: 16,
    color: colors.navy,
    includeFontPadding: false,
  },
  eye: { paddingLeft: 6, paddingVertical: 10 },
  fieldError: { fontSize: 13, color: "#a14e43" },

  helperRow: {
    minHeight: 20,
    alignItems: "flex-end",
    justifyContent: "center",
    marginTop: -4,
  },
  hint: { fontSize: 13, color: colors.slate500, alignSelf: "flex-start" },
  link: { fontSize: 14, fontWeight: "600", color: colors.sageDark },

  notice: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
  },
  noticeError: { backgroundColor: "#fbefed", borderColor: "#f0d4ce" },
  noticeInfo: {
    backgroundColor: colors.sageSoft,
    borderColor: "rgba(122,148,124,0.25)",
  },
  noticeText: { fontSize: 14, lineHeight: 21 },

  primary: {
    flexDirection: "row",
    gap: 10,
    height: 56,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.sage,
    overflow: "hidden",
    shadowColor: colors.sage,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  primaryPressed: { backgroundColor: "#6b826c", transform: [{ scale: 0.98 }] },
  primaryText: { fontSize: 17, fontWeight: "600", color: colors.cream },

  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  footerText: { fontSize: 14, color: colors.slate500 },

  privacy: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: "auto",
    paddingTop: 8,
  },
  privacyText: { fontSize: 12, color: colors.slate400 },
}));
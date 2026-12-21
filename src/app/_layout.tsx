// src/app/_layout.tsx
// Loads the fonts, checks whether you're signed in, and sets the page transitions.
// Signed in: the landing and sign-in pages send you to your library.
// Signed out: library pages send you back to the landing page.
// Light / dark: the whole app re-draws in the new mode (ThemeGate), and pop-ups come from <DialogHost />.
import CelebrationHost from "@/components/celebrate/CelebrationHost";
import FamilyHost from "@/components/family/FamilyHost";
import {
  PlayfairDisplay_400Regular,
  PlayfairDisplay_600SemiBold,
  PlayfairDisplay_600SemiBold_Italic,
  PlayfairDisplay_700Bold,
  useFonts,
} from "@expo-google-fonts/playfair-display";
import type { Session } from "@supabase/supabase-js";
import {
  Stack,
  router,
  usePathname,
  useSegments,
  type Href,
} from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { KeyboardProvider } from "react-native-keyboard-controller";

import { AddBookProvider } from "@/components/add/AddBookSheet";
import DialogHost from "@/components/dialog/DialogHost";
import ReminderHost from "@/components/notifications/ReminderHost";
import WidgetHost from "@/components/widgets/WidgetHost";
import { bg, colors, getScheme, setScheme } from "@/constants/archive";
import { goToMainPage, useBackToExit } from "@/lib/nav";
import { supabase } from "@/lib/supabase";
import { useResolvedScheme } from "@/lib/theme";
SplashScreen.preventAutoHideAsync();

// Pages anyone can see without signing in
const PUBLIC_PAGES = new Set(["", "login"]);

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    PlayfairDisplay_400Regular,
    PlayfairDisplay_600SemiBold,
    PlayfairDisplay_600SemiBold_Italic,
    PlayfairDisplay_700Bold,
  });

  // undefined = still checking, null = signed out
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const segments = useSegments();
  const pathname = usePathname();
  useBackToExit();

  // Light or dark. Set before anything draws, then the app re-draws with the new key.
  const scheme = useResolvedScheme();
  const switchedFrom = useRef<string | null>(null);
  if (getScheme() !== scheme) {
    switchedFrom.current = pathname; // come back to this page after re-drawing
    setScheme(scheme);
  }
  useEffect(() => {
    const back = switchedFrom.current;
    switchedFrom.current = null;
    if (back && back !== "/" && back !== pathname) router.replace(back as Href);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scheme]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) =>
      setSession(next),
    );
    return () => data.subscription.unsubscribe();
  }, []);

  const ready = (fontsLoaded || !!fontError) && session !== undefined;

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  // Send you to the right place whenever your sign-in state or page changes
  useEffect(() => {
    if (!ready) return;
    const page = (segments[0] as string | undefined) ?? "";
    const isPublic = PUBLIC_PAGES.has(page);
    // Library becomes the starting page, so Back from it asks to leave rather than returning to sign-in
    if (session && isPublic) goToMainPage("/library");
    else if (!session && !isPublic) router.replace("/");
  }, [ready, session, segments]);

  if (!ready) return null;

  return (
    <View key={scheme} style={{ flex: 1, backgroundColor: bg(colors.cream) }}>
      <KeyboardProvider>
        <AddBookProvider>
          <StatusBar style={scheme === "dark" ? "light" : "dark"} />
          <Stack
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: bg(colors.cream) },
              gestureEnabled: true,
            }}
          >
            <Stack.Screen name="index" options={{ animation: "fade" }} />
            {/* Sign-in slides up like a sheet, and you can swipe it back down */}
            <Stack.Screen
              name="login"
              options={{ animation: "slide_from_bottom", animationDuration: 380 }}
            />
            <Stack.Screen
              name="library"
              options={{ animation: "fade", gestureEnabled: false }}
            />
            <Stack.Screen name="reading" options={{ animation: "fade" }} />
            <Stack.Screen name="wishlist" options={{ animation: "fade" }} />
            <Stack.Screen name="diary" options={{ animation: "fade" }} />
            <Stack.Screen name="family" options={{ animation: "fade" }} />
            <Stack.Screen name="profile" options={{ animation: "fade" }} />
            <Stack.Screen
              name="book/[id]"
              options={{ animation: "slide_from_right" }}
            />
          </Stack>
          <DialogHost />
          <ReminderHost userId={session?.user.id ?? null} />
          <WidgetHost userId={session?.user.id ?? null} />
          <CelebrationHost />
          <FamilyHost userId={session?.user.id ?? null} />
        </AddBookProvider>
      </KeyboardProvider>
    </View>
  );
}
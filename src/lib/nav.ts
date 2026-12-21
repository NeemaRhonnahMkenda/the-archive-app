// src/lib/nav.ts
// How moving around the app works, like most phone apps:
//   - The menu pages (Library, Reading, Wishlist, Diary, Family, Profile) are "top level".
//     Switching between them doesn't stack them up, so Back never walks through
//     every menu page you've visited.
//   - Pages you open from them (a book) sit on top, so Back returns to the page you came from.
//   - Pressing Back on a top-level page asks whether you want to leave the app (Android).

import { showAlert } from "@/lib/dialog";
import { router, useNavigation, usePathname, type Href } from "expo-router";
import { useEffect, useState } from "react";
import { BackHandler, Platform } from "react-native";

export const MAIN_PAGES = [
  "/library",
  "/reading",
  "/wishlist",
  "/diary",
  "/goals",
  "/family",
  "/profile",
] as const;
export type MainPage = (typeof MAIN_PAGES)[number];

export const isMainPage = (pathname: string) =>
  (MAIN_PAGES as readonly string[]).includes(pathname);

/**
 * Go to a menu page as the new starting point: anything stacked on top
 * (a book you had open) is closed, then the menu page takes the current one's place.
 * params are passed along, e.g. { focus: "recs" } to open the Family page at the recommendations.
 */
export function goToMainPage(
  href: MainPage,
  from?: string,
  params?: Record<string, string>,
) {
  if (from === href) {
    // Already there: just pass the new details (e.g. which section to show)
    if (params) router.setParams(params);
    return;
  }
  if (router.canDismiss()) router.dismissAll();
  router.replace(
    params ? ({ pathname: href, params } as Href) : (href as Href),
  );
}

let asking = false;

/** Android Back on a menu page: "Leave The Archive?" instead of going back through old pages */
export function useBackToExit() {
  const pathname = usePathname();

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      // Book pages and other pages on top: the normal Back (to where you came from)
      if (!isMainPage(pathname)) return false;
      if (asking) return true;
      asking = true;
      showAlert(
        "Leave The Archive?",
        "Your library will be right here when you come back.",
        [
          { text: "Stay", style: "cancel", onPress: () => (asking = false) },
          {
            text: "Leave",
            style: "destructive",
            onPress: () => {
              asking = false;
              BackHandler.exitApp();
            },
          },
        ],
        { cancelable: true, onDismiss: () => (asking = false), icon: "leave" },
      );
      return true; // handled: don't go back
    });
    return () => sub.remove();
  }, [pathname]);
}

const PAGE_NAMES: Record<string, string> = {
  library: "My Library",
  reading: "Reading",
  wishlist: "Wishlist",
  diary: "Diary",
  family: "Family",
  profile: "Profile",
  "book/[id]": "the book",
};

/** "Back to Reading": names the page Back will take you to (My Library if there isn't one) */
export function useBackLabel() {
  const navigation = useNavigation();
  const [label, setLabel] = useState("Back");

  // Read the history after rendering (reading it during render can be out of date)
  useEffect(() => {
    const update = () => {
      const state = navigation.getState();
      const previous =
        state && state.index > 0
          ? state.routes[state.index - 1]?.name
          : undefined;
      setLabel(`Back to ${(previous && PAGE_NAMES[previous]) || "My Library"}`);
    };
    update();
    return navigation.addListener("focus", update);
  }, [navigation]);

  return label;
}

// src/lib/theme.ts
// Light, dark, or follow the phone's setting. Remembered on this device.

import type { Scheme } from "@/constants/archive";
import { useEffect, useState } from "react";
import { Appearance, Platform, useColorScheme } from "react-native";

export type ThemePref = "light" | "dark" | "system";
export const THEME_OPTIONS: {
  value: ThemePref;
  label: string;
  hint: string;
}[] = [
  { value: "light", label: "Light", hint: "Cream pages" },
  { value: "dark", label: "Dark", hint: "Easy on the eyes at night" },
  { value: "system", label: "System", hint: "Match your phone" },
];

const KEY = "archive.theme";
const store = () => (globalThis as { localStorage?: Storage }).localStorage;

function read(): ThemePref {
  try {
    const v = store()?.getItem(KEY);
    return v === "light" || v === "dark" || v === "system" ? v : "system";
  } catch {
    return "system";
  }
}

let current: ThemePref = read();
const listeners = new Set<(p: ThemePref) => void>();

/** Tells the phone's own screens (keyboard, date picker, share sheet) which mode to use */
function applyToPhone(pref: ThemePref) {
  if (Platform.OS === "web") return;
  try {
    Appearance.setColorScheme(pref === "system" ? "unspecified" : pref);
  } catch {
    // older React Native: ignore
  }
}
applyToPhone(current);

export function getThemePref() {
  return current;
}

export function setThemePref(pref: ThemePref) {
  current = pref;
  try {
    store()?.setItem(KEY, pref);
  } catch {
    // not saved, but still applied for now
  }
  applyToPhone(pref);
  listeners.forEach((fn) => fn(pref));
}

export function useThemePref(): [ThemePref, (p: ThemePref) => void] {
  const [pref, setPref] = useState(current);
  useEffect(() => {
    listeners.add(setPref);
    return () => {
      listeners.delete(setPref);
    };
  }, []);
  return [pref, setThemePref];
}

/** The mode to show: your choice, or the phone's when you've picked System */
export function useResolvedScheme(): Scheme {
  const [pref] = useThemePref();
  const system = useColorScheme();
  if (pref === "system") return system === "dark" ? "dark" : "light";
  return pref;
}

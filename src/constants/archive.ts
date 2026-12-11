// src/constants/archive.ts
// The Archive's colours and fonts, shared by every screen, plus light and dark mode.
//
// How dark mode works:
//   - Every screen's styles are made with themedStyles(() => ({ ... })) using the light
//     colours below. Each style sheet gets a dark version automatically
//     (backgrounds go deep ink, text goes light, accents stay sage, lilac and gold).
//   - Colours used directly in a component go through tc() (text and icons),
//     bg() (backgrounds) or bd() (borders), which do the same when drawing.
//   - The app re-draws when the mode changes (see ThemeGate in app/_layout.tsx).

import { StyleSheet } from "react-native";

const light = {
  navy: "#0f172a",
  cream: "#fdfaf3",
  sage: "#7a947c",
  sageDark: "#4a5c4b",
  sageSoft: "#eef3ee",
  lilac: "#9a86b9",
  lilacSoft: "#f7f5fa",
  lilacMist: "#d8d0e3",
  gold: "#c69a3d",
  goldLight: "#e8c873",
  slate600: "#475569",
  slate500: "#64748b",
  slate400: "#94a3b8",
  hairline: "rgba(15, 23, 42, 0.08)",
  // Solid card colours: Android shows shadows through see-through cards, so cards are never transparent
  card: "#fefcf8",
  cardSoft: "#fbf8f1",
  field: "#ffffff",
} as const;

/** The palette (light values). Outside style sheets, wrap with tc() / bg() / bd() so it follows dark mode. */
export const colors = light;

// Names come from @expo-google-fonts/playfair-display (loaded in app/_layout.tsx)
export const fonts = {
  serif: "PlayfairDisplay_600SemiBold",
  serifRegular: "PlayfairDisplay_400Regular",
  serifItalic: "PlayfairDisplay_600SemiBold_Italic",
  serifBold: "PlayfairDisplay_700Bold",
} as const;

// ============================================================
// Which mode is showing
// ============================================================

export type Scheme = "light" | "dark";
let scheme: Scheme = "light";
export const getScheme = () => scheme;
/** Called by ThemeGate just before the app re-draws */
export function setScheme(next: Scheme) {
  scheme = next;
}

// ============================================================
// Colour maths
// ============================================================

type RGBA = { r: number; g: number; b: number; a: number };

const NAMED: Record<string, string> = { white: "#ffffff", black: "#000000" };

function parse(input: string): RGBA | null {
  const c = (NAMED[input.trim().toLowerCase()] ?? input).trim();
  let m = /^#([0-9a-f]{3,8})$/i.exec(c);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((x) => x + x).join("");
    if (h.length !== 6 && h.length !== 8) return null;
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    };
  }
  m =
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(
      c,
    );
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] != null ? +m[4] : 1 };
  return null;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const hex2 = (v: number) =>
  Math.round(clamp(v, 0, 255))
    .toString(16)
    .padStart(2, "0");
function format({ r, g, b, a }: RGBA) {
  return a >= 1
    ? `#${hex2(r)}${hex2(g)}${hex2(b)}`
    : `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Number(a.toFixed(3))})`;
}
const luminance = ({ r, g, b }: RGBA) =>
  (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const mix = (a: RGBA, b: RGBA, t: number): RGBA => ({
  r: a.r + (b.r - a.r) * t,
  g: a.g + (b.g - a.g) * t,
  b: a.b + (b.b - a.b) * t,
  a: a.a,
});

function toHsl({ r, g, b }: RGBA) {
  const R = r / 255;
  const G = g / 255;
  const B = b / 255;
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h =
    max === R
      ? (G - B) / d + (G < B ? 6 : 0)
      : max === G
        ? (B - R) / d + 2
        : (R - G) / d + 4;
  return { h: h / 6, s, l };
}
function fromHsl(h: number, s: number, l: number, a: number): RGBA {
  if (s === 0) return { r: l * 255, g: l * 255, b: l * 255, a };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t: number) => {
    t = (t + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return { r: f(h + 1 / 3) * 255, g: f(h) * 255, b: f(h - 1 / 3) * 255, a };
}

// The dark palette's anchors
const SURFACE: RGBA = { r: 26, g: 31, b: 41, a: 1 };
const LIGHT_INK: RGBA = { r: 236, g: 231, b: 220, a: 1 };
const WHITE: RGBA = { r: 255, g: 255, b: 255, a: 1 };
const DARK: Record<string, string> = {
  [light.cream]: "#12161e", // page
  [light.card]: "#1a1f29", // cards
  [light.cardSoft]: "#171c25",
  [light.field]: "#222835", // text boxes and white buttons
  "#fefcf6": "#1c212b",
  "#f1efea": "#1e232d",
  [light.navy]: "#2e3a55", // dark buttons and selected chips stay dark, a step up from the page
};

const isNavyish = (c: RGBA) => c.r < 60 && c.g < 60 && c.b < 90;
const isLightish = (c: RGBA) => luminance(c) > 0.82;
const withAlpha = (c: RGBA, a: number): RGBA => ({ ...c, a });

/** Backgrounds in dark mode */
function darkBg(input: string): string {
  const c = parse(input);
  if (!c) return input;
  if (c.a < 1) {
    if (c.a === 0) return input;
    // Navy wash: strong ones dim the page behind sheets, faint ones are subtle fills
    if (isNavyish(c))
      return c.a >= 0.3
        ? format({ r: 0, g: 0, b: 0, a: Math.min(0.75, c.a + 0.2) })
        : format(withAlpha(LIGHT_INK, Math.min(0.2, c.a * 1.25)));
    // White or cream glass becomes dark glass
    if (isLightish(c)) return format(withAlpha(SURFACE, c.a));
    return input;
  }
  const exact = DARK[format(c).toLowerCase()];
  if (exact) return exact;
  if (isLightish(c)) return format(mix(c, SURFACE, 0.86)); // pale tints keep a hint of their colour
  if (luminance(c) < 0.18) return format(mix(c, WHITE, 0.14));
  return input; // sage, lilac, gold, clay: accents stay
}

/** Text and icons in dark mode */
function darkText(input: string): string {
  const c = parse(input);
  if (!c) return input;
  if (c.a < 1 && isNavyish(c))
    return format(withAlpha(LIGHT_INK, Math.min(1, c.a * 1.1)));
  const { h, s, l } = toHsl(c);
  if (l >= 0.6) return input; // already light (cream, white, pale slate)
  return format(fromHsl(h, s, 0.96 - l * 0.7, c.a)); // dark ink becomes light ink, keeping its hue
}

/** Borders and dividers in dark mode */
function darkBorder(input: string): string {
  const c = parse(input);
  if (!c) return input;
  if (c.a < 1) {
    if (isNavyish(c))
      return format(withAlpha(LIGHT_INK, Math.min(0.3, c.a * 1.4)));
    if (isLightish(c))
      return format(withAlpha(LIGHT_INK, Math.min(0.25, c.a * 0.3)));
    return input;
  }
  if (c.r === 15 && c.g === 23 && c.b === 42) return "#3a4664";
  if (isLightish(c)) return format(mix(c, SURFACE, 0.72));
  return input;
}

// ============================================================
// For components: colours used outside style sheets
// ============================================================

/** Text or icon colour that follows dark mode */
export const tc = <T>(c: T): T =>
  scheme === "dark" && typeof c === "string" ? (darkText(c) as T) : c;
/** Background colour that follows dark mode */
export const bg = <T>(c: T): T =>
  scheme === "dark" && typeof c === "string" ? (darkBg(c) as T) : c;
/** Border colour that follows dark mode */
export const bd = <T>(c: T): T =>
  scheme === "dark" && typeof c === "string" ? (darkBorder(c) as T) : c;

// ============================================================
// Style sheets that follow dark mode
// ============================================================

const TEXT_KEYS = new Set([
  "color",
  "textDecorationColor",
  "tintColor",
  "placeholderTextColor",
  "textShadowColor",
]);
const BG_KEYS = new Set(["backgroundColor", "overlayColor"]);
const isBorderKey = (k: string) =>
  /^border.*Color$/.test(k) || k === "outlineColor";

function adapt(value: unknown, key?: string): unknown {
  if (typeof value === "string" && key) {
    if (TEXT_KEYS.has(key)) return darkText(value);
    if (BG_KEYS.has(key)) return darkBg(value);
    if (isBorderKey(key)) return darkBorder(value);
    return value;
  }
  if (Array.isArray(value)) return value.map((v) => adapt(v));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = adapt(v, k);
    return out;
  }
  return value;
}

/**
 * StyleSheet.create, in light and dark. Reading styles.x gives the style for
 * the mode that's showing; the dark version is made the first time it's needed.
 */
type StyleInput = Parameters<typeof StyleSheet.create>[0];

export function themedStyles<T extends StyleInput>(
  make: () => T & StyleInput,
): Readonly<T> {
  const lightSheet = StyleSheet.create(make());
  let darkSheet: Readonly<T> | null = null;
  return new Proxy(lightSheet as object, {
    get(_target, prop) {
      if (scheme === "dark") {
        darkSheet ??= StyleSheet.create(adapt(make()) as T & StyleInput);
        return (darkSheet as Record<string | symbol, unknown>)[prop];
      }
      return (lightSheet as Record<string | symbol, unknown>)[prop];
    },
  }) as Readonly<T>;
}

// src/lib/archie.ts
// Archie, The Archive's mascot (a little green book with a gold bookmark), as SVG markup.
//
// Nine moods, from best news to worst:
//   fired     : on a streak! Flame eyes, huge grin, arms up, little flames rising
//               (pass a pose to swap his arms for dancing; frames flicker the flames)
//   ecstatic  : big news (goal hit, milestone). Laughing, arms up, sparkles everywhere
//   celebrate : good news (finished a book). Big smile, arms up, a couple of sparkles
//   happy     : all is well. Bright open eyes, open smile, a little wave
//   sleepy    : nothing yet, early in the day. Droopy eyes and a "z"
//   worried   : streak at risk. Wide eyes, wobbly mouth, a sweat drop
//   sad       : a streak ended. Teary eyes, frown, drooping arms
//   dire      : last chance or something's wrong. Huge eyes, gasping mouth,
//               sweat flying, an alarm mark, a pale cover
//   angry     : a long streak let slip, weeks without reading, a book long overdue.
//               Sharp brows, gritted teeth, red cheeks, steam and fists
//
// blink: draws the eyes closed (Archie.tsx flips this briefly so he blinks).
// pose:  "left" / "right" raise one arm and put the other on his hip (for dancing);
//        frame 0/1 also swaps the flame shapes so fiery eyes flicker.

export type ArchieMood =
  | "fired"
  | "ecstatic"
  | "celebrate"
  | "happy"
  | "sleepy"
  | "worried"
  | "sad"
  | "dire"
  | "angry";

const INK = "#0f172a";
const BLUSH = "#ef9fa4";
const TEAR = "#8cc4e8";
const GOLD = "#e8c873";
const RED = "#e0574f";

export type ArchiePose = "both" | "left" | "right";

const FLAME_OUT = "#e8743c";
const FLAME_IN = "#f6c453";

// One flame-shaped eye, centred on (cx, cy). Two frames so it flickers.
function flameEye(cx: number, cy: number, frame: 0 | 1) {
  const lean = frame ? 1.2 : -1.2;
  const outer = `M${cx} ${cy + 5}c-3.6 0-5-2.6-4.4-5.2.5-2.2 2.2-3 2.4-5.6 1.3 1.1 1.7 2.4 1.7 3.6.9-1.5 1.6-3.6 1.2-6.3 ${2.8 + lean} 2 ${4.8 + lean} 5.3 ${4.5 + lean * 0.4} 8.3-.3 3-2 5.2-5.4 5.2z`;
  const inner = `M${cx} ${cy + 3.6}c-1.7 0-2.5-1.2-2.2-2.6.3-1.2 1.2-1.8 1.4-3.2 ${1.4 + lean * 0.5} 1 ${2.6 + lean * 0.5} 2.4 2.4 3.8-.2 1.2-.6 2-1.6 2z`;
  return `<path d="${outer}" fill="${FLAME_OUT}" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/><path d="${inner}" fill="${FLAME_IN}"/>`;
}

const closedEyes = `<path d="M23.5 29.5h6M36.5 29.5h6" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`;

function eyes(mood: ArchieMood, blink: boolean, frame: 0 | 1) {
  if (
    blink &&
    (mood === "happy" ||
      mood === "worried" ||
      mood === "sad" ||
      mood === "dire")
  )
    return closedEyes;
  switch (mood) {
    case "fired":
      return `${flameEye(26.5, 27.5, frame)}${flameEye(39.5, 27.5, frame ? 0 : 1)}
        <path d="M21.5 20.5q3.5-2.4 7.5-1M44.5 20.5q-3.5-2.4-7.5-1" stroke="${INK}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    case "ecstatic":
      // Squeezed shut with laughter: > <
      return `<path d="M23 26.5l5.5 3-5.5 3M43 26.5l-5.5 3 5.5 3" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    case "celebrate":
      return `<path d="M23.5 30q3-4.5 6 0M36.5 30q3-4.5 6 0" stroke="${INK}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    case "happy":
      // Bright open eyes with shine
      return `<ellipse cx="26.5" cy="29" rx="2.9" ry="3.4" fill="${INK}"/><ellipse cx="39.5" cy="29" rx="2.9" ry="3.4" fill="${INK}"/>
        <circle cx="27.5" cy="27.7" r="1.1" fill="#fff"/><circle cx="40.5" cy="27.7" r="1.1" fill="#fff"/>
        <path d="M23.5 23.3q3-1.6 6 0M36.5 23.3q3-1.6 6 0" stroke="${INK}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
    case "sleepy":
      return `<path d="M23.5 29q3 2.5 6 0M36.5 29q3 2.5 6 0" stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    case "worried":
      return `<circle cx="26.5" cy="29" r="4" fill="#fff" stroke="${INK}" stroke-width="2"/><circle cx="39.5" cy="29" r="4" fill="#fff" stroke="${INK}" stroke-width="2"/>
        <circle cx="26.8" cy="28.4" r="1.8" fill="${INK}"/><circle cx="39.8" cy="28.4" r="1.8" fill="${INK}"/>
        <path d="M21.5 23l6.5-2.3M44.5 23l-6.5-2.3" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>`;
    case "sad":
      return `<circle cx="26.5" cy="30" r="2.4" fill="${INK}"/><circle cx="39.5" cy="30" r="2.4" fill="${INK}"/>
        <circle cx="27.3" cy="29.2" r=".8" fill="#fff"/><circle cx="40.3" cy="29.2" r=".8" fill="#fff"/>
        <path d="M22.5 25.5l6-2.3M43.5 25.5l-6-2.3" stroke="${INK}" stroke-width="2.1" stroke-linecap="round"/>`;
    case "dire":
      // Huge eyes, pinprick pupils, brows shot up
      return `<circle cx="26" cy="29.5" r="5.2" fill="#fff" stroke="${INK}" stroke-width="2.1"/><circle cx="40" cy="29.5" r="5.2" fill="#fff" stroke="${INK}" stroke-width="2.1"/>
        <circle cx="26" cy="29.5" r="1.3" fill="${INK}"/><circle cx="40" cy="29.5" r="1.3" fill="${INK}"/>
        <path d="M20.5 21.5q3.5-3 8-1.5M45.5 21.5q-3.5-3-8-1.5" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    case "angry":
      // Narrowed eyes under sharp V brows
      return `<path d="M22.5 29.5q4 3.2 7.5.2M36 29.7q3.5 3 7.5-.2" stroke="${INK}" stroke-width="2.4" fill="${INK}" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M21.5 22.5l9 4.2M44.5 22.5l-9 4.2" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>`;
  }
}

function mouth(mood: ArchieMood) {
  switch (mood) {
    case "fired":
      // Huge grin with teeth showing
      return `<path d="M24 35q9 11.5 18 0z" fill="${INK}"/><path d="M25.6 35.6h14.8l-1 1.8H26.6z" fill="#fff"/><path d="M28.5 40.6q4.5 3 9 0" stroke="#e8858a" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    case "ecstatic":
      return `<path d="M24.5 34q8.5 12 17 0z" fill="${INK}"/><path d="M28.5 39.6q4.5 3.4 9 0" stroke="#e8858a" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
    case "celebrate":
      return `<path d="M25.5 34.5q7.5 9 15 0z" fill="${INK}"/><path d="M29.5 38.8q3.5 2.2 7 0" stroke="#e8858a" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    case "happy":
      return `<path d="M27 35q6 6.5 12 0z" fill="${INK}"/><path d="M30 38.2q3 1.8 6 0" stroke="#e8858a" stroke-width="2" fill="none" stroke-linecap="round"/>`;
    case "sleepy":
      return `<ellipse cx="33" cy="37.5" rx="2.4" ry="2" fill="${INK}"/>`;
    case "worried":
      return `<path d="M27 38.5q1.5-2 3 0t3 0t3 0t3 0" stroke="${INK}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    case "sad":
      return `<path d="M27.5 40q5.5-5 11 0" stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
    case "dire":
      // Gasping, wobbly open mouth
      return `<path d="M28.5 41.5q-1-6 4.5-6.2t4.5 6.2q-2.2 1-4.5 0t-4.5 0z" fill="${INK}"/>`;
    case "angry":
      // Gritted teeth
      return `<rect x="26" y="35.5" width="14" height="6" rx="2" fill="#fff" stroke="${INK}" stroke-width="2"/>
        <path d="M29.5 35.8v5.4M33 35.8v5.4M36.5 35.8v5.4M26.3 38.5h13.4" stroke="${INK}" stroke-width="1.2"/>`;
  }
}

// Little arms coming out of the sides of the book (cover edges at x=11 and x=53)
function arms(mood: ArchieMood, pose: ArchiePose = "both") {
  const s = `stroke="${INK}" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  const hand = (x: number, y: number) =>
    `<circle cx="${x}" cy="${y}" r="2.7" fill="#7a947c" stroke="${INK}" stroke-width="2"/>`;
  const fist = (x: number, y: number) =>
    `<rect x="${x - 2.8}" y="${y - 2.8}" width="5.6" height="5.6" rx="1.8" fill="#7a947c" stroke="${INK}" stroke-width="2"/>`;
  // Dancing: one arm up, the other on his hip
  if (
    pose !== "both" &&
    (mood === "fired" || mood === "ecstatic" || mood === "celebrate")
  ) {
    const up = (left: boolean) =>
      left
        ? `<path d="M11 33q-6-4-7.5-15" ${s}/>${hand(3.5, 15.5)}`
        : `<path d="M53 33q6-4 7.5-15" ${s}/>${hand(60.5, 15.5)}`;
    const hip = (left: boolean) =>
      left
        ? `<path d="M11 31l-6.5 5.5 5 6" ${s}/>${hand(10, 43)}`
        : `<path d="M53 31l6.5 5.5-5 6" ${s}/>${hand(54, 43)}`;
    return pose === "left"
      ? `${up(true)}${hip(false)}`
      : `${hip(true)}${up(false)}`;
  }
  switch (mood) {
    case "fired":
    case "ecstatic":
    case "celebrate":
      // Both arms thrown up
      return `<path d="M11 33q-6-4-7.5-15" ${s}/><path d="M53 33q6-4 7.5-15" ${s}/>${hand(3.5, 15.5)}${hand(60.5, 15.5)}`;
    case "happy":
      // A wave
      return `<path d="M11 38q-5 3-6 8" ${s}/><path d="M53 33q6-2 8-11" ${s}/>${hand(5, 47.5)}${hand(61, 19.5)}`;
    case "dire":
      // Hands flung up by the face
      return `<path d="M11 40q-7-2-7.5-10" ${s}/><path d="M53 40q7-2 7.5-10" ${s}/>${hand(3.5, 27.5)}${hand(60.5, 27.5)}`;
    case "angry":
      // Fists on hips
      return `<path d="M11 31l-6.5 5.5 5 6" ${s}/><path d="M53 31l6.5 5.5-5 6" ${s}/>${fist(10, 43)}${fist(54, 43)}`;
    case "sad":
      // Arms hanging
      return `<path d="M11 40q-3.5 4-4 10" ${s}/><path d="M53 40q3.5 4 4 10" ${s}/>${hand(6.8, 51.5)}${hand(57.2, 51.5)}`;
    case "worried":
      // Hands wringing at the bottom
      return `<path d="M11 41q-3 3 1 7" ${s}/><path d="M53 41q3 3-1 7" ${s}/>${hand(13, 48)}${hand(51, 48)}`;
    default:
      return "";
  }
}

function extras(mood: ArchieMood, frame: 0 | 1 = 0) {
  const sparkle = (x: number, y: number, r: number) =>
    `<path d="M${x} ${y - r}l${r * 0.3} ${r * 0.7} ${r * 0.7} ${r * 0.3}-${r * 0.7} ${r * 0.3}-${r * 0.3} ${r * 0.7}-${r * 0.3}-${r * 0.7}-${r * 0.7}-${r * 0.3} ${r * 0.7}-${r * 0.3}z" fill="${GOLD}" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>`;
  const ember = (x: number, y: number, r: number) =>
    `<path d="M${x} ${y + r}c-${r * 0.8} 0-${r * 1.1}-.6-${r}-1.3.1-.6.5-.8.6-1.5.4.3.5.6.5 1 .3-.4.5-1 .4-1.8.8.6 1.4 1.5 1.3 2.4-.1.8-.6 1.2-${r * 0.6} 1.2z" fill="${FLAME_OUT}" stroke="${INK}" stroke-width=".9" stroke-linejoin="round" transform="translate(${x} ${y}) scale(${r / 2.4}) translate(${-x} ${-y})"/>`;
  switch (mood) {
    case "fired":
      // Little flames rising around him, swapping places each frame
      return frame
        ? `${ember(5, 8, 3)}${ember(60, 26, 2.6)}${ember(57, 4, 2.2)}${sparkle(1, 53, 2.6)}${sparkle(31, 2, 2.4)}`
        : `${ember(59, 9, 3)}${ember(4, 27, 2.6)}${ember(8, 2, 2.2)}${sparkle(63, 53, 2.6)}${sparkle(24, 1, 2.2)}`;
    case "ecstatic":
      return `${sparkle(4, 6, 4)}${sparkle(59, 5, 4.2)}${sparkle(60, 33, 3)}${sparkle(3, 34, 2.8)}${sparkle(31, 3, 2.6)}
        <circle cx="16" cy="3.5" r="1.6" fill="#e8858a"/><circle cx="49" cy="2.5" r="1.4" fill="#93ad95"/><circle cx="62" cy="48" r="1.5" fill="#9a86b9"/>`;
    case "celebrate":
      return `${sparkle(5, 9, 3.6)}${sparkle(58, 7, 3.2)}<circle cx="60" cy="40" r="1.8" fill="#e8858a"/>`;
    case "sleepy":
      return `<path d="M49 7h5l-5 6h5M56 1h3.5l-3.5 4h3.5" stroke="${INK}" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
    case "worried":
      return `<path d="M52 16q3 4.5 0 6.5q-3-2 0-6.5z" fill="${TEAR}" stroke="${INK}" stroke-width="1.2"/>`;
    case "sad":
      return `<path d="M24 33.5q1.4 3.3 0 4.8q-1.4-1.5 0-4.8z" fill="${TEAR}"/><path d="M42 33.5q1.4 3.3 0 4.8q-1.4-1.5 0-4.8z" fill="${TEAR}"/>`;
    case "dire":
      // Sweat flying and an alarm mark
      return `<path d="M56 14q3.4 5 0 7.4q-3.4-2.4 0-7.4z" fill="${TEAR}" stroke="${INK}" stroke-width="1.2"/>
        <path d="M4 18q2.8 4 0 6q-2.8-2 0-6z" fill="${TEAR}" stroke="${INK}" stroke-width="1.1"/>
        <path d="M58.5 26.5l3-1.5M58.5 30h3.2" stroke="${INK}" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M31 -1.5v3.6" stroke="${RED}" stroke-width="2.6" stroke-linecap="round"/><circle cx="31" cy="5.4" r="1.4" fill="${RED}"/>`;
    case "angry":
      // Steam puffs and a cross-vein
      return `<path d="M8 8q-2.5-2.5 0-5q2.5-2.5 0-5" stroke="#b9c2cf" stroke-width="2" fill="none" stroke-linecap="round"/>
        <path d="M56 8q2.5-2.5 0-5q-2.5-2.5 0-5" stroke="#b9c2cf" stroke-width="2" fill="none" stroke-linecap="round"/>
        <path d="M20 13.5q1.6 1.8 0 3.6M23.6 13.5q-1.6 1.8 0 3.6M19.8 15.3h1.2M22.6 15.3h1.2" stroke="${RED}" stroke-width="1.6" stroke-linecap="round" fill="none"/>
        <ellipse cx="21" cy="34.5" rx="3.6" ry="2.2" fill="${RED}" opacity="0.55"/><ellipse cx="45" cy="34.5" rx="3.6" ry="2.2" fill="${RED}" opacity="0.55"/>`;
    default:
      return "";
  }
}

function cheeks(mood: ArchieMood) {
  if (
    mood === "fired" ||
    mood === "ecstatic" ||
    mood === "celebrate" ||
    mood === "happy"
  )
    return `<circle cx="21.5" cy="34" r="2.7" fill="${BLUSH}" opacity="0.8"/><circle cx="44.5" cy="34" r="2.7" fill="${BLUSH}" opacity="0.8"/>`;
  return "";
}

// A pale cover when it's dire (angry gets red cheeks instead), a warm glow when fired up
function tint(mood: ArchieMood) {
  if (mood === "fired")
    return `<rect x="11" y="7" width="38" height="46" rx="6" fill="#f6c453" opacity="0.16"/>`;
  if (mood === "dire")
    return `<rect x="11" y="7" width="38" height="46" rx="6" fill="#fff" opacity="0.28"/>`;
  return "";
}

/** Archie as an SVG string (for react-native-svg's SvgXml) */
export function archieSvg(
  mood: ArchieMood,
  blink = false,
  pose: ArchiePose = "both",
  frame: 0 | 1 = 0,
) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -3 68 67">
  <ellipse cx="32" cy="59.5" rx="17" ry="2.8" fill="${INK}" opacity="0.14"/>
  <rect x="16" y="9" width="37" height="46" rx="6" fill="#fffaf0" stroke="${INK}" stroke-width="2.4"/>
  <path d="M50 15v34M47 13v38" stroke="${INK}" stroke-opacity="0.18" stroke-width="1.4"/>
  <rect x="11" y="7" width="38" height="46" rx="6" fill="#7a947c" stroke="${INK}" stroke-width="2.4"/>
  ${tint(mood)}
  <path d="M17.5 8.5v43" stroke="${INK}" stroke-opacity="0.22" stroke-width="2"/>
  <path d="M38 5h7v13l-3.5-2.8L38 18z" fill="${GOLD}" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
  ${arms(mood, pose)}${cheeks(mood)}${eyes(mood, blink, frame)}${mouth(mood)}${extras(mood, frame)}
</svg>`;
}

/** A line Archie says, with the face he makes while saying it */
export interface ArchieLine {
  text: string;
  mood: ArchieMood;
}

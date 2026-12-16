// src/lib/archie.ts
// Archie, The Archive's mascot (a little green book with a gold bookmark), as SVG markup.
// Same drawing as the home-screen widgets, so he looks the same everywhere.

export type ArchieMood = "happy" | "celebrate" | "worried" | "sleepy" | "sad";

const INK = "#0f172a";

/** Archie as an SVG string (for react-native-svg's SvgXml) */
export function archieSvg(mood: ArchieMood, ink = INK) {
  const eyes =
    mood === "happy" || mood === "celebrate"
      ? `<path d="M23.5 29.5q3-4 6 0M36.5 29.5q3-4 6 0" stroke="${ink}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`
      : mood === "sleepy"
        ? `<path d="M23.5 28.5q3 2.5 6 0M36.5 28.5q3 2.5 6 0" stroke="${ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`
        : mood === "worried"
          ? `<circle cx="26.5" cy="29" r="4" fill="#fff" stroke="${ink}" stroke-width="2"/><circle cx="39.5" cy="29" r="4" fill="#fff" stroke="${ink}" stroke-width="2"/>
             <circle cx="26.8" cy="28" r="1.8" fill="${ink}"/><circle cx="39.8" cy="28" r="1.8" fill="${ink}"/>
             <path d="M21.5 22.5l6.5-2.5M44.5 22.5l-6.5-2.5" stroke="${ink}" stroke-width="2.2" stroke-linecap="round"/>`
          : `<circle cx="26.5" cy="29.5" r="2.3" fill="${ink}"/><circle cx="39.5" cy="29.5" r="2.3" fill="${ink}"/>
             <path d="M22.5 24.5l6-2M43.5 24.5l-6-2" stroke="${ink}" stroke-width="2.1" stroke-linecap="round"/>`;
  const mouth =
    mood === "happy"
      ? `<path d="M27 35.5q6 6.5 12 0z" fill="${ink}"/><path d="M30 38.6q3 1.8 6 0" stroke="#e8858a" stroke-width="2" fill="none" stroke-linecap="round"/>`
      : mood === "celebrate"
        ? `<path d="M25.5 34.5q7.5 9 15 0z" fill="${ink}"/><path d="M29.5 38.8q3.5 2.2 7 0" stroke="#e8858a" stroke-width="2.2" fill="none" stroke-linecap="round"/>`
        : mood === "sleepy"
          ? `<ellipse cx="33" cy="37.5" rx="2.4" ry="2" fill="${ink}"/>`
          : mood === "worried"
            ? `<path d="M27 38.5q1.5-2 3 0t3 0t3 0t3 0" stroke="${ink}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`
            : `<path d="M28 39.5q5-4.5 10 0" stroke="${ink}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  const extras =
    mood === "celebrate"
      ? `<path d="M7 14l1.6 3.4L12 19l-3.4 1.6L7 24l-1.6-3.4L2 19l3.4-1.6z" fill="#e8c873" stroke="${ink}" stroke-width="1.2"/>
         <path d="M56 8l1.2 2.6 2.6 1.2-2.6 1.2L56 16l-1.2-2.8-2.6-1.2 2.6-1.2z" fill="#e8c873" stroke="${ink}" stroke-width="1.1"/>
         <circle cx="57" cy="40" r="2" fill="#e8858a"/><circle cx="6" cy="44" r="1.6" fill="#93ad95"/>`
      : mood === "sleepy"
        ? `<path d="M49 7h5l-5 6h5M56 1h3.5l-3.5 4h3.5" stroke="${ink}" stroke-width="1.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
        : mood === "worried"
          ? `<path d="M52 17q3 4.5 0 6.5q-3-2 0-6.5z" fill="#8cc4e8" stroke="${ink}" stroke-width="1.2"/>`
          : mood === "sad"
            ? `<path d="M23.5 33.5q1 3 0 4" stroke="#8cc4e8" stroke-width="2" fill="none" stroke-linecap="round"/>`
            : "";
  const cheeks =
    mood === "happy" || mood === "celebrate"
      ? `<circle cx="21.5" cy="34" r="2.6" fill="#ef9fa4" opacity="0.75"/><circle cx="44.5" cy="34" r="2.6" fill="#ef9fa4" opacity="0.75"/>`
      : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <ellipse cx="32" cy="59.5" rx="17" ry="2.8" fill="${ink}" opacity="0.14"/>
  <rect x="16" y="9" width="37" height="46" rx="6" fill="#fffaf0" stroke="${ink}" stroke-width="2.4"/>
  <path d="M50 15v34M47 13v38" stroke="${ink}" stroke-opacity="0.18" stroke-width="1.4"/>
  <rect x="11" y="7" width="38" height="46" rx="6" fill="#7a947c" stroke="${ink}" stroke-width="2.4"/>
  <path d="M17.5 8.5v43" stroke="${ink}" stroke-opacity="0.22" stroke-width="2"/>
  <path d="M38 5h7v13l-3.5-2.8L38 18z" fill="#e8c873" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
  ${cheeks}${eyes}${mouth}${extras}
</svg>`;
}

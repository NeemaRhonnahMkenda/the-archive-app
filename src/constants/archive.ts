// src/constants/archive.ts
// The Archive's colours and fonts, shared by every screen.

export const colors = {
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

// Names come from @expo-google-fonts/playfair-display (loaded in app/_layout.tsx)
export const fonts = {
  serif: "PlayfairDisplay_600SemiBold",
  serifRegular: "PlayfairDisplay_400Regular",
  serifItalic: "PlayfairDisplay_600SemiBold_Italic",
  serifBold: "PlayfairDisplay_700Bold",
} as const;

// src/components/reading/ui.ts
// Shared look for the Reading page cards (solid colours, so Android shadows look right).

import { colors, fonts, themedStyles } from "@/constants/archive";
import { Platform } from "react-native";

export const ui = themedStyles(() => ({
  card: {
    borderRadius: 26,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.06)",
    padding: 18,
    ...Platform.select({
      ios: {
        shadowColor: colors.navy,
        shadowOpacity: 0.05,
        shadowRadius: 20,
        shadowOffset: { width: 0, height: 10 },
      },
      android: { elevation: 1 },
      default: {},
    }),
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 1.8,
    textTransform: "uppercase",
    color: colors.sage,
  },
  cardTitle: {
    marginTop: 4,
    fontFamily: fonts.serif,
    fontSize: 22,
    lineHeight: 29,
    color: colors.navy,
  },
  muted: { fontSize: 14, lineHeight: 21, color: colors.slate500 },
  small: { fontSize: 11.5, lineHeight: 16, color: colors.slate400 },
  dashed: {
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "rgba(15,23,42,0.14)",
    backgroundColor: colors.cardSoft,
    paddingHorizontal: 18,
    paddingVertical: 22,
    alignItems: "center",
  },
  serifNum: { fontFamily: fonts.serif, color: colors.navy },
  link: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.sageDark,
    textDecorationLine: "underline",
  },
}));

export const plural = (n: number, word: string, words = `${word}s`) =>
  `${n.toLocaleString()} ${n === 1 ? word : words}`;

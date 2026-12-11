// src/components/diary/StatTiles.tsx
// Four all-time totals in a 2×2 grid.

import { colors, fonts, themedStyles } from "@/constants/archive";
import { formatMinutes, type ReadingStats } from "@/lib/diary";
import { Text, View } from "react-native";

export default function StatTiles({ stats }: { stats: ReadingStats }) {
  const tiles: [string, string][] = [
    ["Time reading", formatMinutes(stats.totals.minutes)],
    ["Pages read", stats.totals.pages.toLocaleString()],
    ["Sessions", stats.totals.sessions.toLocaleString()],
    ["Journal notes", stats.totals.notes.toLocaleString()],
  ];
  return (
    <View style={styles.grid}>
      {tiles.map(([label, value]) => (
        <View
          key={label}
          style={styles.tile}
          accessible
          accessibilityLabel={`${label}: ${value}`}
        >
          <Text style={styles.label}>{label}</Text>
          <Text style={styles.value} maxFontSizeMultiplier={1.2}>
            {value}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = themedStyles(() => ({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  tile: {
    flexGrow: 1,
    flexBasis: "45%",
    borderRadius: 16,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: "rgba(15,23,42,0.05)",
    padding: 16,
  },
  label: { fontSize: 13, color: colors.slate400, marginBottom: 8 },
  value: {
    fontFamily: fonts.serif,
    fontSize: 28,
    lineHeight: 34,
    color: colors.navy,
  },
}));
// src/components/reading/StatStrip.tsx
// Four headline numbers in one card: what you're reading, this year's finishes
// (against last year), pages read and your average rating.

import { Stars } from "@/components/book/Stars";
import {
  colors,
  fonts,
  tc,
  bg as themeBg,
  themedStyles,
} from "@/constants/archive";
import type { ShelfStats } from "@/lib/shelf";
import type { ReactNode } from "react";
import { Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { plural, ui } from "./ui";

const ICONS: Record<string, string[]> = {
  open: [
    "M12 6.5C10.3 5.2 7.8 4.5 4 4.5v13c3.8 0 6.3.7 8 2 1.7-1.3 4.2-2 8-2v-13c-3.8 0-6.3.7-8 2Z",
    "M12 6.5v13",
  ],
  done: [
    "M5 4.5h11a3 3 0 0 1 3 3v12H8a3 3 0 0 1-3-3Z",
    "m9 12 2.2 2.2L15.5 10",
  ],
  pages: ["M8 3.5h8.5L20 7v12.5H8Z", "M4 7.5v13h12", "M11 11h6M11 14.5h6"],
  star: [
    "m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z",
  ],
};

function Icon({
  name,
  bg,
  ink,
}: {
  name: keyof typeof ICONS;
  bg: string;
  ink: string;
}) {
  return (
    <View style={[styles.icon, { backgroundColor: themeBg(bg) }]}>
      <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
        {ICONS[name].map((d) => (
          <Path
            key={d}
            d={d}
            stroke={tc(ink)}
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      </Svg>
    </View>
  );
}

function Tile({
  icon,
  label,
  value,
  unit,
  footer,
  right,
  bottom,
}: {
  icon: ReactNode;
  label: string;
  value: string;
  unit?: string;
  footer: ReactNode;
  right?: boolean;
  bottom?: boolean;
}) {
  return (
    <View style={[styles.tile, right && styles.right, bottom && styles.bottom]}>
      <View style={styles.labelRow}>
        {icon}
        <Text
          style={styles.label}
          numberOfLines={2}
          maxFontSizeMultiplier={1.3}
        >
          {label}
        </Text>
      </View>
      <View style={styles.valueRow}>
        <Text style={styles.value} maxFontSizeMultiplier={1.2}>
          {value}
        </Text>
        {!!unit && <Text style={styles.unit}>{unit}</Text>}
      </View>
      <View style={styles.footer}>
        {typeof footer === "string" ? (
          <Text style={styles.footerText}>{footer}</Text>
        ) : (
          footer
        )}
      </View>
    </View>
  );
}

function Trend({ diff, lastYear }: { diff: number; lastYear: number }) {
  const tone =
    diff > 0
      ? { bg: colors.sageSoft, ink: colors.sageDark }
      : diff < 0
        ? { bg: colors.lilacSoft, ink: "#6c5c85" }
        : { bg: "rgba(15,23,42,0.05)", ink: colors.slate600 };
  const text =
    diff > 0
      ? `↑ ${diff} more than ${lastYear}`
      : diff < 0
        ? `${plural(-diff, "book")} to match ${lastYear}`
        : `Level with ${lastYear}`;
  return (
    <View style={[styles.pill, { backgroundColor: themeBg(tone.bg) }]}>
      <Text style={[styles.footerText, { color: tc(tone.ink) }]}>{text}</Text>
    </View>
  );
}

export default function StatStrip({
  stats,
  year,
}: {
  stats: ShelfStats;
  year: number;
}) {
  const { counts } = stats;
  const lastYearCount =
    stats.byYear.find((y) => y.year === year - 1)?.count ?? 0;
  const ratedBooks = stats.ratingDist.reduce((a, b) => a + b, 0);
  const avgPages = counts.finished
    ? Math.round(stats.pagesRead / counts.finished)
    : 0;
  const pages =
    stats.pagesRead >= 10000
      ? `${(stats.pagesRead / 1000).toFixed(1).replace(/\.0$/, "")}k`
      : stats.pagesRead.toLocaleString();

  return (
    <View style={[ui.card, styles.grid]}>
      <Tile
        right
        bottom
        icon={<Icon name="open" bg={colors.sageSoft} ink={colors.sageDark} />}
        label="Reading now"
        value={String(counts.reading)}
        unit={counts.reading === 1 ? "book" : "books"}
        footer={
          counts.want_to_read
            ? `${plural(counts.want_to_read, "book")} on your to-read pile`
            : "Your to-read pile is empty"
        }
      />
      <Tile
        bottom
        icon={<Icon name="done" bg={colors.navy} ink={colors.cream} />}
        label={`Finished in ${year}`}
        value={String(stats.finishedThisYear)}
        unit={stats.finishedThisYear === 1 ? "book" : "books"}
        footer={
          lastYearCount > 0 ? (
            <Trend
              diff={stats.finishedThisYear - lastYearCount}
              lastYear={year - 1}
            />
          ) : (
            `${plural(counts.finished, "book")} finished all time`
          )
        }
      />
      <Tile
        right
        icon={<Icon name="pages" bg={colors.lilacSoft} ink="#6c5c85" />}
        label="Pages read"
        value={pages}
        unit="pages"
        footer={
          avgPages
            ? `About ${avgPages.toLocaleString()} a book on average`
            : "Counted from the books you finish"
        }
      />
      <Tile
        icon={<Icon name="star" bg="#fbf3df" ink="#a47a25" />}
        label="Average rating"
        value={
          stats.avgRating != null
            ? String(Number(stats.avgRating.toFixed(2)))
            : "—"
        }
        unit={stats.avgRating != null ? "out of 5" : undefined}
        footer={
          stats.avgRating != null ? (
            <View style={{ gap: 4 }}>
              <Stars value={Math.round(stats.avgRating * 4) / 4} size={12} />
              <Text style={styles.footerText}>
                from {plural(ratedBooks, "rating")}
              </Text>
            </View>
          ) : (
            "Rate a book to see your average"
          )
        }
      />
    </View>
  );
}

const LINE = "rgba(15,23,42,0.06)";

const styles = themedStyles(() => ({
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    padding: 0,
    overflow: "hidden",
  },
  tile: { width: "50%", paddingHorizontal: 14, paddingVertical: 16 },
  right: { borderRightWidth: 1, borderRightColor: LINE },
  bottom: { borderBottomWidth: 1, borderBottomColor: LINE },
  labelRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  icon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { flex: 1, fontSize: 12, lineHeight: 16, color: colors.slate500 },
  // The unit drops to its own line when the number needs the room
  valueRow: {
    marginTop: 12,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: 5,
  },
  value: {
    fontFamily: fonts.serif,
    fontSize: 32,
    lineHeight: 38,
    color: colors.navy,
  },
  unit: { fontSize: 11.5, color: colors.slate400 },
  footer: { marginTop: "auto", paddingTop: 8 },
  footerText: { fontSize: 11.5, lineHeight: 16, color: colors.slate500 },
  pill: {
    alignSelf: "flex-start",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
}));
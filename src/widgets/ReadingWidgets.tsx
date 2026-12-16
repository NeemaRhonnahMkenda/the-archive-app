"use no memo"; // The widget library calls these as plain functions, so the React Compiler must skip this file
// src/widgets/ReadingWidgets.tsx
// The Archive's home-screen widgets (Android), with Archie, a little book whose mood
// follows your reading:
//   - StreakWidget  (small)  Archie, your streak, a live message and this week's flames
//   - GoalWidget    (small)  this year's goal ring, your pace and a "Log reading" button
//   - ReadingWidget (wide)   Streak/Goal tabs you can switch on the widget, Archie with a
//                            speech bubble (tap him for a tip), "Log reading" and "Continue"
// The card's colour changes with your day: gold once you've read, amber when your streak
// is at risk, navy while it's sleeping. Light and dark versions follow the phone.

import type { ReactNode } from "react";
import type { ColorProp, WidgetInfo, WidgetRepresentation } from "react-native-android-widget";
import { FlexWidget, OverlapWidget, SvgWidget, TextWidget } from "react-native-android-widget";
import { readSnapshot, readWidgetUi, widgetView, type WidgetName, type WidgetUiState, type WidgetView } from "./snapshot";

// ============================================================
// Moods and themes
// ============================================================

type Mood = "happy" | "celebrate" | "worried" | "sleepy" | "sad";
type Tone = "done" | "risk" | "idle" | "plain";

type Theme = {
  bg: ColorProp;
  bg2: ColorProp; // gradient end
  border: ColorProp;
  text: ColorProp;
  muted: ColorProp;
  accent: ColorProp; // message colour
  chipBg: ColorProp;
  chipText: ColorProp;
  btnBg: ColorProp;
  btnText: ColorProp;
  btn2Border: ColorProp;
  btn2Text: ColorProp;
  track: string;
  ring: string;
  flame: string;
  flameInner: string;
  dotOff: string;
  dotToday: string;
  label: string;
};

const NAVY = "#0f172a";
const CREAM = "#fdfaf3";

const LIGHT: Record<Tone, Theme> = {
  done: {
    bg: "#f7e3a6", bg2: "#ecc96a", border: "#d9b04f", text: NAVY, muted: "#5b4a1f", accent: "#5b4314",
    chipBg: "#fff4d1", chipText: "#5b4314", btnBg: NAVY, btnText: CREAM, btn2Border: "#5b4314", btn2Text: "#5b4314",
    track: "#f3dc9a", ring: "#7a5a17", flame: "#e9772b", flameInner: "#ffd166", dotOff: "#f1d68e", dotToday: "#7a5a17", label: "#5b4a1f",
  },
  risk: {
    bg: "#fffaf0", bg2: "#fbecc9", border: "#e3a94d", text: NAVY, muted: "#64748b", accent: "#b0601a",
    chipBg: "#fde7c2", chipText: "#8a4a10", btnBg: "#c96a1d", btnText: "#ffffff", btn2Border: "#c96a1d", btn2Text: "#8a4a10",
    track: "#f1e6cf", ring: "#c96a1d", flame: "#e9772b", flameInner: "#ffd166", dotOff: "#efe5d2", dotToday: "#c96a1d", label: "#94a3b8",
  },
  idle: {
    bg: "#1e293b", bg2: NAVY, border: "#1e293b", text: "#f3efe6", muted: "#a5b0c2", accent: "#cfe0d0",
    chipBg: "#2b3a52", chipText: "#cfe0d0", btnBg: "#7a947c", btnText: "#ffffff", btn2Border: "#7a947c", btn2Text: "#cfe0d0",
    track: "#2b3a52", ring: "#93ad95", flame: "#f0a15a", flameInner: "#ffd166", dotOff: "#2b3a52", dotToday: "#a9c2ab", label: "#8090a8",
  },
  plain: {
    bg: CREAM, bg2: "#eef3ee", border: "#e6e3d8", text: NAVY, muted: "#64748b", accent: "#4a5c4b",
    chipBg: "#e3ece3", chipText: "#3f5541", btnBg: NAVY, btnText: CREAM, btn2Border: "#7a947c", btn2Text: "#3f5541",
    track: "#e9e4d9", ring: "#7a947c", flame: "#e9772b", flameInner: "#ffd166", dotOff: "#ebe6da", dotToday: "#7a947c", label: "#94a3b8",
  },
};

const DARK: Record<Tone, Theme> = {
  done: {
    bg: "#2a2416", bg2: "#171d2b", border: "#6b5626", text: "#f6edd5", muted: "#c9b88a", accent: "#f0cf72",
    chipBg: "#3a3120", chipText: "#f0cf72", btnBg: "#e8c873", btnText: NAVY, btn2Border: "#e8c873", btn2Text: "#f0cf72",
    track: "#3a3120", ring: "#e8c873", flame: "#f0a15a", flameInner: "#ffd166", dotOff: "#3a3120", dotToday: "#e8c873", label: "#a8996f",
  },
  risk: {
    bg: "#2a1f14", bg2: "#161c2a", border: "#7a4d1c", text: "#f6ecdf", muted: "#c3a98a", accent: "#f0a15a",
    chipBg: "#3b2a18", chipText: "#f0b678", btnBg: "#e08a3c", btnText: NAVY, btn2Border: "#e08a3c", btn2Text: "#f0b678",
    track: "#3b2a18", ring: "#f0a15a", flame: "#f0a15a", flameInner: "#ffd166", dotOff: "#33281b", dotToday: "#f0a15a", label: "#9c8a74",
  },
  idle: {
    bg: "#151c2c", bg2: "#0b1120", border: "#243047", text: "#f3efe6", muted: "#94a3b8", accent: "#cfe0d0",
    chipBg: "#243047", chipText: "#cfe0d0", btnBg: "#93ad95", btnText: NAVY, btn2Border: "#93ad95", btn2Text: "#cfe0d0",
    track: "#243047", ring: "#93ad95", flame: "#f0a15a", flameInner: "#ffd166", dotOff: "#243047", dotToday: "#a9c2ab", label: "#6f7d94",
  },
  plain: {
    bg: "#141b2b", bg2: "#18241f", border: "#243047", text: "#f3efe6", muted: "#94a3b8", accent: "#a9c2ab",
    chipBg: "#243530", chipText: "#cfe0d0", btnBg: "#93ad95", btnText: NAVY, btn2Border: "#93ad95", btn2Text: "#cfe0d0",
    track: "#273146", ring: "#93ad95", flame: "#f0a15a", flameInner: "#ffd166", dotOff: "#243047", dotToday: "#a9c2ab", label: "#6f7d94",
  },
};

const SERIF = "PlayfairDisplay_600SemiBold"; // bundled for widgets in app.json

// ============================================================
// What to say, and how Archie feels
// ============================================================

const TIPS = [
  "A page a day is 365 pages a year.",
  "Keep your book where your phone usually sits.",
  "Stuck? Try a short book or an old favourite.",
  "Ten minutes before bed adds up fast.",
  "Audiobooks count too. Try one on a walk.",
  "Loved a line? Save it in your journal.",
  "Reading with tea is a proven upgrade.",
];

const TIP_MINUTES = 10; // a tapped tip stays on the widget this long

function state(v: WidgetView, ui: WidgetUiState, now = new Date()) {
  const hour = now.getHours();
  const hoursLeft = 24 - hour;
  const milestone = v.streak > 0 && v.streak % 7 === 0;
  const goalDone = !!v.target && v.booksThisYear >= v.target;

  let mood: Mood;
  let tone: Tone;
  let message: string;

  if (!v.signedIn) {
    mood = "sleepy";
    tone = "idle";
    message = "Sign in to wake me up";
  } else if (v.readToday) {
    mood = milestone || goalDone ? "celebrate" : "happy";
    tone = "done";
    message = milestone
      ? `${v.streak}-day streak! Amazing!`
      : goalDone
        ? "Goal reached! Anything more is a bonus"
        : v.todayMinutes
          ? `${v.todayMinutes} min today. Streak safe!`
          : "Streak safe for today!";
  } else if (v.streakAtRisk) {
    tone = "risk";
    if (hour >= 17) {
      mood = "worried";
      message = `Only ${hoursLeft}h left to keep your ${v.streak}-day streak!`;
    } else {
      mood = hour < 11 ? "sleepy" : "happy";
      message = `Read today to keep your ${v.streak}-day streak`;
    }
  } else {
    tone = "idle";
    mood = v.longestStreak > 0 && hour >= 12 ? "sad" : "sleepy";
    message = hour < 12 ? "Morning! 5 minutes starts a streak" : hour < 18 ? "Read a little to start a streak" : "Tonight's a good night to start";
  }

  // A tip from tapping Archie
  const tipFresh = ui.tipAt && Date.now() - ui.tipAt < TIP_MINUTES * 60_000;
  if (tipFresh) message = TIPS[ui.tip % TIPS.length];

  return { mood, tone, message, tipFresh: !!tipFresh };
}

// ============================================================
// Drawings (SVG)
// ============================================================

/** Archie: an original book character whose face follows your reading */
function archieSvg(size: number, mood: Mood) {
  const ink = NAVY;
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
        ? `<text x="49" y="14" font-family="sans-serif" font-weight="bold" font-size="9" fill="${ink}">z</text>
           <text x="55" y="8" font-family="sans-serif" font-weight="bold" font-size="7" fill="${ink}">z</text>`
        : mood === "worried"
          ? `<path d="M52 17q3 4.5 0 6.5q-3-2 0-6.5z" fill="#8cc4e8" stroke="${ink}" stroke-width="1.2"/>`
          : mood === "sad"
            ? `<path d="M23.5 33.5q1 3 0 4" stroke="#8cc4e8" stroke-width="2" fill="none" stroke-linecap="round"/>`
            : "";
  const cheeks =
    mood === "happy" || mood === "celebrate"
      ? `<circle cx="21.5" cy="34" r="2.6" fill="#ef9fa4" opacity="0.75"/><circle cx="44.5" cy="34" r="2.6" fill="#ef9fa4" opacity="0.75"/>`
      : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">
  <ellipse cx="32" cy="59.5" rx="17" ry="2.8" fill="${ink}" opacity="0.14"/>
  <rect x="16" y="9" width="37" height="46" rx="6" fill="#fffaf0" stroke="${ink}" stroke-width="2.4"/>
  <path d="M50 15v34M47 13v38" stroke="${ink}" stroke-opacity="0.18" stroke-width="1.4"/>
  <rect x="11" y="7" width="38" height="46" rx="6" fill="#7a947c" stroke="${ink}" stroke-width="2.4"/>
  <path d="M17.5 8.5v43" stroke="${ink}" stroke-opacity="0.22" stroke-width="2"/>
  <path d="M38 5h7v13l-3.5-2.8L38 18z" fill="#e8c873" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>
  ${cheeks}${eyes}${mouth}${extras}
</svg>`;
}

function flameSvg(size: number, outer: string, inner: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">
  <path d="M12 1.8c.8 3.4-1.3 5.3-3 7.2C7.3 10.9 6 12.8 6 15.3a6 6 0 0 0 12 0c0-2.5-1.1-4.3-2.4-5.7.1 1.8-.6 3-1.8 3.7.5-3.9-.6-7.9-1.8-11.5z" fill="${outer}"/>
  <path d="M12 12.2c-1.6 1.3-2.6 2.6-2.6 4.1a2.6 2.6 0 0 0 5.2 0c0-1.5-1-2.8-2.6-4.1z" fill="${inner}"/>
</svg>`;
}

/** Monday to Sunday: a flame on each day you read */
function weekSvg(width: number, height: number, v: WidgetView, t: Theme) {
  const col = width / 7;
  const r = Math.min(col / 2 - 2, (height - 12) / 2 - 1, 11);
  const cy = r + 1;
  const parts = v.week
    .map((d, i) => {
      const cx = col * i + col / 2;
      const s = r * 1.15;
      const dot = d.read
        ? `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${t.flame}"/>
           <path transform="translate(${cx - s / 2} ${cy - s / 2}) scale(${s / 24})" d="M12 3c.7 2.9-1.1 4.5-2.5 6.1C8 10.8 7 12.4 7 14.5a5 5 0 0 0 10 0c0-2.1-.9-3.6-2-4.8.1 1.5-.5 2.5-1.5 3.1.4-3.3-.5-6.6-1.5-9.8z" fill="${t.flameInner}"/>`
        : d.today
          ? `<circle cx="${cx}" cy="${cy}" r="${r - 1}" fill="none" stroke="${t.dotToday}" stroke-width="2" stroke-dasharray="3 2.4"/>`
          : `<circle cx="${cx}" cy="${cy}" r="${r - 1}" fill="${t.dotOff}" opacity="${d.future ? 0.55 : 1}"/>`;
      const label = `<text x="${cx}" y="${height - 1}" text-anchor="middle" font-family="sans-serif" font-size="8.5" font-weight="${d.today ? "bold" : "normal"}" fill="${d.today ? t.dotToday : t.label}">${d.label}</text>`;
      return dot + label;
    })
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${parts}</svg>`;
}

function ringSvg(size: number, stroke: number, progress: number, color: string, track: string, marker?: number | null) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.min(Math.max(progress, 0), 1);
  const mid = size / 2;
  const tick =
    marker != null && marker > 0 && marker < 1 && p < 1
      ? `<circle cx="${mid}" cy="${mid}" r="${r}" fill="none" stroke="${color}" stroke-opacity="0.5" stroke-width="${stroke + 4}" stroke-dasharray="${c * 0.014} ${c}" stroke-dashoffset="${-c * (marker - 0.007)}" transform="rotate(-90 ${mid} ${mid})"/>`
      : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <circle cx="${mid}" cy="${mid}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
  ${p > 0 ? `<circle cx="${mid}" cy="${mid}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c * p} ${c}" transform="rotate(-90 ${mid} ${mid})"/>` : ""}
  ${tick}
</svg>`;
}

const yearShare = (year: number) =>
  (Date.now() - new Date(year, 0, 1).getTime()) / (new Date(year + 1, 0, 1).getTime() - new Date(year, 0, 1).getTime());

// ============================================================
// Shared pieces
// ============================================================

function Card({ t, uri, children, padding = 12, row = false }: { t: Theme; uri: string; children: ReactNode; padding?: number; row?: boolean }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      style={{
        height: "match_parent",
        width: "match_parent",
        backgroundGradient: { from: t.bg, to: t.bg2, orientation: "TL_BR" },
        borderRadius: 26,
        borderWidth: 1.5,
        borderColor: t.border,
        padding,
        flexDirection: row ? "row" : "column",
        justifyContent: "space-between",
      }}
    >
      {children}
    </FlexWidget>
  );
}

function Archie({ size, mood, tap = true }: { size: number; mood: Mood; tap?: boolean }) {
  return (
    <SvgWidget
      svg={archieSvg(size, mood)}
      style={{ height: size, width: size }}
      {...(tap ? { clickAction: "NEXT_TIP", accessibilityLabel: "Tap for a reading tip" } : {})}
    />
  );
}

function Button({ t, text, uri, secondary = false, grow = true }: { t: Theme; text: string; uri: string; secondary?: boolean; grow?: boolean }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      accessibilityLabel={text}
      style={{
        ...(grow ? { flex: 1 } : {}),
        height: 30,
        borderRadius: 15,
        paddingHorizontal: 10,
        alignItems: "center",
        justifyContent: "center",
        ...(secondary ? { borderWidth: 1.5, borderColor: t.btn2Border } : { backgroundColor: t.btnBg }),
      }}
    >
      <TextWidget text={text} maxLines={1} truncate="END" style={{ fontSize: 12, fontWeight: "700", color: secondary ? t.btn2Text : t.btnText }} />
    </FlexWidget>
  );
}

/** A button that fills the width of a column */
function WideButton(props: { t: Theme; text: string; uri: string; secondary?: boolean }) {
  return (
    <FlexWidget style={{ flexDirection: "row", width: "match_parent" }}>
      <Button {...props} />
    </FlexWidget>
  );
}

function SignedOut({ t, mood }: { t: Theme; mood: Mood }) {
  return (
    <Card t={t} uri="thearchive://">
      <Archie size={46} mood={mood} tap={false} />
      <TextWidget text="The Archive" style={{ fontFamily: SERIF, fontSize: 17, color: t.text }} />
      <TextWidget text="Sign in to see your streak and goal" maxLines={2} style={{ fontSize: 12, color: t.muted }} />
    </Card>
  );
}

const logUri = (v: WidgetView) => `thearchive://diary?log=${v.currentBook ? encodeURIComponent(v.currentBook.id) : "new"}`;

// ============================================================
// Streak (small)
// ============================================================

function StreakWidget({ v, ui, dark, width, height }: { v: WidgetView; ui: WidgetUiState; dark: boolean; width: number; height: number }) {
  const s = state(v, ui);
  const t = (dark ? DARK : LIGHT)[s.tone];
  if (!v.signedIn) return <SignedOut t={t} mood={s.mood} />;
  const archie = height >= 160 ? 52 : 44;
  const showWeek = height >= 140;

  return (
    <Card t={t} uri="thearchive://diary">
      <FlexWidget style={{ flexDirection: "row", alignItems: "center", width: "match_parent", flexGap: 8 }}>
        <Archie size={archie} mood={s.mood} />
        <FlexWidget style={{ flexDirection: "column" }}>
          <FlexWidget style={{ flexDirection: "row", alignItems: "center", flexGap: 2 }}>
            <SvgWidget svg={flameSvg(22, v.streak > 0 ? t.flame : t.dotOff, t.flameInner)} style={{ height: 22, width: 22 }} />
            <TextWidget text={String(v.streak)} style={{ fontFamily: SERIF, fontSize: 30, color: t.text }} />
          </FlexWidget>
          <TextWidget text="day streak" style={{ fontSize: 11, fontWeight: "600", color: t.muted }} />
        </FlexWidget>
      </FlexWidget>

      <TextWidget text={s.message} maxLines={2} truncate="END" style={{ fontSize: 12, fontWeight: "700", color: t.accent }} />

      {showWeek && (
        <SvgWidget svg={weekSvg(Math.max(width - 26, 110), 30, v, t)} style={{ height: 30, width: Math.max(width - 26, 110) }} />
      )}
    </Card>
  );
}

// ============================================================
// Goal (small)
// ============================================================

function GoalWidget({ v, ui, dark, width, height }: { v: WidgetView; ui: WidgetUiState; dark: boolean; width: number; height: number }) {
  const s = state(v, ui);
  const behind = v.status === "behind";
  const done = !!v.target && v.booksThisYear >= v.target;
  const t = (dark ? DARK : LIGHT)[done ? "done" : behind ? "risk" : "plain"];
  if (!v.signedIn) return <SignedOut t={t} mood={s.mood} />;
  const mood: Mood = done ? "celebrate" : behind ? "worried" : v.status === "ahead" ? "celebrate" : "happy";
  // Room left after the top row (30), the button (30), gaps and padding
  const ring = Math.max(52, Math.min(height - 96, width - 86, 80));

  if (!v.target) {
    return (
      <Card t={t} uri="thearchive://goals">
        <FlexWidget style={{ flexDirection: "row", alignItems: "center", width: "match_parent", justifyContent: "space-between" }}>
          <TextWidget text={`${v.year} READING`} style={{ fontSize: 10, fontWeight: "700", letterSpacing: 0.1, color: t.accent }} />
          <Archie size={30} mood="happy" />
        </FlexWidget>
        <FlexWidget style={{ flexDirection: "column" }}>
          <TextWidget text={String(v.booksThisYear)} style={{ fontFamily: SERIF, fontSize: 36, color: t.text }} />
          <TextWidget text={v.booksThisYear === 1 ? "book read this year" : "books read this year"} style={{ fontSize: 11.5, color: t.muted }} />
        </FlexWidget>
        <WideButton t={t} text="Set a goal" uri="thearchive://goals" />
      </Card>
    );
  }

  const left = Math.max(v.target - v.booksThisYear, 0);
  const pace = done ? "Goal reached!" : v.status === "ahead" ? "Ahead of pace" : behind ? "A little behind" : "On track";

  return (
    <Card t={t} uri="thearchive://goals">
      <FlexWidget style={{ flexDirection: "row", alignItems: "center", width: "match_parent", justifyContent: "space-between" }}>
        <FlexWidget style={{ backgroundColor: t.chipBg, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}>
          <TextWidget text={pace} maxLines={1} style={{ fontSize: 10.5, fontWeight: "700", color: t.chipText }} />
        </FlexWidget>
        <Archie size={30} mood={mood} />
      </FlexWidget>

      <FlexWidget style={{ flexDirection: "row", alignItems: "center", width: "match_parent", flexGap: 10 }}>
        <OverlapWidget style={{ height: ring, width: ring }}>
          <SvgWidget svg={ringSvg(ring, 8, v.booksThisYear / v.target, t.ring, t.track, yearShare(v.year))} style={{ height: ring, width: ring }} />
          <FlexWidget style={{ height: ring, width: ring, alignItems: "center", justifyContent: "center" }}>
            <TextWidget text={String(v.booksThisYear)} style={{ fontFamily: SERIF, fontSize: ring >= 76 ? 24 : 20, color: t.text }} />
          </FlexWidget>
        </OverlapWidget>
        <FlexWidget style={{ flexDirection: "column", flex: 1 }}>
          <TextWidget text={`of ${v.target}`} style={{ fontFamily: SERIF, fontSize: 15, color: t.text }} />
          <TextWidget text={done ? "books. Bonus time!" : `${left} to go in ${v.year}`} maxLines={2} style={{ fontSize: 11, color: t.muted }} />
        </FlexWidget>
      </FlexWidget>

      <WideButton t={t} text="+ Log reading" uri={logUri(v)} />
    </Card>
  );
}

// ============================================================
// Reading (wide): tabs, Archie with a speech bubble, actions
// ============================================================

function Tab({ t, text, on, tab }: { t: Theme; text: string; on: boolean; tab: "streak" | "goal" }) {
  return (
    <FlexWidget
      clickAction="TAB"
      clickActionData={{ tab }}
      accessibilityLabel={`Show ${text}`}
      style={{
        height: 24,
        paddingHorizontal: 12,
        borderRadius: 12,
        justifyContent: "center",
        ...(on ? { backgroundColor: t.btnBg } : {}),
      }}
    >
      <TextWidget text={text} style={{ fontSize: 11.5, fontWeight: "700", color: on ? t.btnText : t.muted }} />
    </FlexWidget>
  );
}

function ReadingWidget({ v, ui, dark, width, height }: { v: WidgetView; ui: WidgetUiState; dark: boolean; width: number; height: number }) {
  const s = state(v, ui);
  const t = (dark ? DARK : LIGHT)[s.tone];
  if (!v.signedIn) return <SignedOut t={t} mood={s.mood} />;
  const tab = ui.tab === "goal" ? "goal" : "streak";
  const tall = height >= 200;
  const archie = tall ? 64 : 54;
  const book = v.currentBook;

  return (
    <Card t={t} uri={tab === "goal" ? "thearchive://goals" : "thearchive://diary"} padding={12}>
      {/* Tabs */}
      <FlexWidget style={{ flexDirection: "row", alignItems: "center", width: "match_parent", justifyContent: "space-between" }}>
        <FlexWidget style={{ flexDirection: "row", backgroundColor: t.chipBg, borderRadius: 14, padding: 2, flexGap: 2 }}>
          <Tab t={t} text="Streak" on={tab === "streak"} tab="streak" />
          <Tab t={t} text="Goal" on={tab === "goal"} tab="goal" />
        </FlexWidget>
        <TextWidget text="The Archive" style={{ fontFamily: SERIF, fontSize: 12, color: t.muted }} />
      </FlexWidget>

      {/* Archie, his speech bubble, and the numbers */}
      <FlexWidget style={{ flexDirection: "row", alignItems: "center", width: "match_parent", flexGap: 8 }}>
        <Archie size={archie} mood={s.mood} />
        <FlexWidget
          clickAction="NEXT_TIP"
          style={{ flex: 1, backgroundColor: t.chipBg, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 7 }}
        >
          <TextWidget text={s.message} maxLines={tall ? 3 : 2} truncate="END" style={{ fontSize: 12, fontWeight: "700", color: t.accent }} />
        </FlexWidget>

        {tab === "streak" ? (
          <FlexWidget style={{ flexDirection: "column", alignItems: "center", width: 64 }}>
            <FlexWidget style={{ flexDirection: "row", alignItems: "center" }}>
              <SvgWidget svg={flameSvg(22, v.streak > 0 ? t.flame : t.dotOff, t.flameInner)} style={{ height: 22, width: 22 }} />
              <TextWidget text={String(v.streak)} style={{ fontFamily: SERIF, fontSize: 28, color: t.text }} />
            </FlexWidget>
            <TextWidget text="day streak" style={{ fontSize: 10.5, color: t.muted }} />
          </FlexWidget>
        ) : v.target ? (
          <OverlapWidget style={{ height: 60, width: 60 }}>
            <SvgWidget svg={ringSvg(60, 7, v.booksThisYear / v.target, t.ring, t.track, yearShare(v.year))} style={{ height: 60, width: 60 }} />
            <FlexWidget style={{ height: 60, width: 60, alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
              <TextWidget text={String(v.booksThisYear)} style={{ fontFamily: SERIF, fontSize: 18, color: t.text }} />
              <TextWidget text={`of ${v.target}`} style={{ fontSize: 9.5, color: t.muted }} />
            </FlexWidget>
          </OverlapWidget>
        ) : (
          <FlexWidget style={{ flexDirection: "column", alignItems: "center", width: 64 }}>
            <TextWidget text={String(v.booksThisYear)} style={{ fontFamily: SERIF, fontSize: 28, color: t.text }} />
            <TextWidget text={`books in ${v.year}`} style={{ fontSize: 10.5, color: t.muted }} />
          </FlexWidget>
        )}
      </FlexWidget>

      {/* This week (taller widget) */}
      {tall && tab === "streak" && (
        <SvgWidget svg={weekSvg(Math.max(width - 24, 200), 32, v, t)} style={{ height: 32, width: Math.max(width - 24, 200) }} />
      )}
      {tall && tab === "goal" && book && (
        <TextWidget
          text={`Reading: ${book.title}${v.bookProgress != null ? ` · ${Math.round(v.bookProgress * 100)}%` : ""}`}
          maxLines={1}
          truncate="END"
          style={{ fontSize: 11.5, color: t.muted }}
        />
      )}

      {/* Actions */}
      <FlexWidget style={{ flexDirection: "row", width: "match_parent", flexGap: 8 }}>
        <Button t={t} text="+ Log reading" uri={logUri(v)} />
        {book ? (
          <Button t={t} text={`Continue ${book.title}`} uri={`thearchive://book/${encodeURIComponent(book.id)}`} secondary />
        ) : (
          <Button t={t} text={tab === "goal" ? "See my goal" : "My diary"} uri={tab === "goal" ? "thearchive://goals" : "thearchive://diary"} secondary />
        )}
      </FlexWidget>
    </Card>
  );
}

// ============================================================
// Draw a widget by name (used by the widget task handler and the app)
// ============================================================

export function renderArchiveWidget(
  name: WidgetName | string,
  info: Pick<WidgetInfo, "width" | "height">,
  view?: WidgetView,
  ui: WidgetUiState = readWidgetUi()
): WidgetRepresentation {
  const v = view ?? widgetView(readSnapshot());
  const draw = (dark: boolean) =>
    name === "StreakWidget" ? (
      <StreakWidget v={v} ui={ui} dark={dark} width={info.width} height={info.height} />
    ) : name === "GoalWidget" ? (
      <GoalWidget v={v} ui={ui} dark={dark} width={info.width} height={info.height} />
    ) : (
      <ReadingWidget v={v} ui={ui} dark={dark} width={info.width} height={info.height} />
    );
  return { light: draw(false), dark: draw(true) };
}

/** The light version only (for previews inside the app) */
export function renderArchiveWidgetLight(name: WidgetName | string, info: Pick<WidgetInfo, "width" | "height">, view?: WidgetView) {
  const r = renderArchiveWidget(name, info, view);
  return "light" in r ? r.light : r;
}
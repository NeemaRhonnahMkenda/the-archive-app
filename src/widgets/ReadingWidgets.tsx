"use no memo"; // The widget library calls these as plain functions, so the React Compiler must skip this file
// src/widgets/ReadingWidgets.tsx
// The Archive's home-screen widgets (Android):
//   - StreakWidget  (small)  your reading streak and whether you've read today
//   - GoalWidget    (small)  this year's goal as a ring: 14 of 24 books, and your pace
//   - ReadingWidget (wide)   ring + streak + books this year + today's minutes
// Each has a light and a dark version and follows the phone's dark mode.
// Built from react-native-android-widget parts (not normal React Native views).

import type { ReactNode } from "react";
import type { ColorProp, WidgetInfo, WidgetRepresentation } from "react-native-android-widget";
import { FlexWidget, OverlapWidget, SvgWidget, TextWidget } from "react-native-android-widget";
import { readSnapshot, widgetView, type WidgetName, type WidgetView } from "./snapshot";

// ============================================================
// Colours (light and dark), matching the app
// ============================================================

type Palette = {
  bg: ColorProp;
  border: ColorProp;
  text: ColorProp;
  muted: ColorProp;
  sage: ColorProp;
  gold: ColorProp;
  track: string;
  ring: string;
  ringDone: string;
  flame: string;
  flameOff: string;
};

const LIGHT: Palette = {
  bg: "#fdfaf3",
  border: "#ece7dc",
  text: "#0f172a",
  muted: "#64748b",
  sage: "#4a5c4b",
  gold: "#8a6a22",
  track: "#e9e4d9",
  ring: "#7a947c",
  ringDone: "#c69a3d",
  flame: "#e0893b",
  flameOff: "#cbd5e1",
};

const DARK: Palette = {
  bg: "#141b2b",
  border: "#222b3d",
  text: "#f3efe6",
  muted: "#94a3b8",
  sage: "#a9c2ab",
  gold: "#e8c873",
  track: "#273146",
  ring: "#93ad95",
  ringDone: "#e8c873",
  flame: "#f0a15a",
  flameOff: "#475569",
};

const SERIF = "PlayfairDisplay_600SemiBold"; // bundled for widgets in app.json

// ============================================================
// Drawings (SVG)
// ============================================================

function ringSvg(size: number, stroke: number, progress: number, color: string, track: string, marker?: number | null) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.min(Math.max(progress, 0), 1);
  const tick =
    marker != null && marker > 0 && marker < 1 && p < 1
      ? `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-opacity="0.45" stroke-width="${stroke + 3}" stroke-dasharray="${c * 0.012} ${c}" stroke-dashoffset="${-c * (marker - 0.006)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>`
      : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
  ${p > 0 ? `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c * p} ${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/>` : ""}
  ${tick}
</svg>`;
}

function flameSvg(size: number, color: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24">
  <path d="M12 2.5c.6 3.1-1.2 4.9-2.7 6.6C7.7 10.9 6.5 12.6 6.5 15a5.5 5.5 0 0 0 11 0c0-2.2-1-3.9-2.2-5.2.1 1.6-.5 2.8-1.6 3.4.4-3.5-.6-7.2-1.7-10.7z" fill="${color}"/>
</svg>`;
}

function bookSvg(size: number, color: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
  <path d="M4 19.5V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H19v-3"/>
</svg>`;
}

function clockSvg(size: number, color: string) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round">
  <circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>
</svg>`;
}

// ============================================================
// Wording
// ============================================================

const STATUS_TEXT: Record<string, string> = {
  ahead: "Ahead of pace",
  on_track: "On track",
  behind: "A little behind",
  done: "Goal reached!",
  not_started: "Starts soon",
};

function streakLine(v: WidgetView) {
  if (v.readToday) return "✓ Read today";
  if (v.streakAtRisk) return "Read today to keep it";
  return "Read today to start one";
}

// ============================================================
// Shared pieces
// ============================================================

function Card({ p, uri, children, padding = 14 }: { p: Palette; uri: string; children: ReactNode; padding?: number }) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      style={{
        height: "match_parent",
        width: "match_parent",
        backgroundColor: p.bg,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: p.border,
        padding,
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      {children}
    </FlexWidget>
  );
}

function Label({ p, text }: { p: Palette; text: string }) {
  return <TextWidget text={text.toUpperCase()} style={{ fontSize: 10, fontWeight: "700", letterSpacing: 0.12, color: p.sage }} maxLines={1} />;
}

function SignedOut({ p }: { p: Palette }) {
  return (
    <Card p={p} uri="thearchive://">
      <TextWidget text="The Archive" style={{ fontFamily: SERIF, fontSize: 18, color: p.text }} />
      <TextWidget text="Sign in to see your streak and goal" style={{ fontSize: 12, color: p.muted }} maxLines={3} />
    </Card>
  );
}

// ============================================================
// Streak (small)
// ============================================================

function StreakWidget({ v, p, size }: { v: WidgetView; p: Palette; size: number }) {
  if (!v.signedIn) return <SignedOut p={p} />;
  const big = size >= 150;
  return (
    <Card p={p} uri="thearchive://diary">
      <Label p={p} text="Reading streak" />
      <FlexWidget style={{ flexDirection: "row", alignItems: "center", flexGap: 6 }}>
        <SvgWidget svg={flameSvg(big ? 34 : 28, v.streak > 0 ? p.flame : p.flameOff)} style={{ height: big ? 34 : 28, width: big ? 34 : 28 }} />
        <TextWidget text={String(v.streak)} style={{ fontFamily: SERIF, fontSize: big ? 40 : 34, color: p.text }} />
      </FlexWidget>
      <FlexWidget style={{ flexDirection: "column" }}>
        <TextWidget text={v.streak === 1 ? "day" : "days"} style={{ fontSize: 12, color: p.muted }} />
        <TextWidget
          text={streakLine(v)}
          maxLines={2}
          style={{ marginTop: 2, fontSize: 12, fontWeight: "600", color: v.readToday ? p.sage : v.streakAtRisk ? p.gold : p.muted }}
        />
      </FlexWidget>
    </Card>
  );
}

// ============================================================
// Goal (small)
// ============================================================

function GoalWidget({ v, p, size }: { v: WidgetView; p: Palette; size: number }) {
  if (!v.signedIn) return <SignedOut p={p} />;
  const ring = Math.max(64, Math.min(size - 52, 96));

  if (!v.target) {
    return (
      <Card p={p} uri="thearchive://goals">
        <Label p={p} text={`${v.year} reading`} />
        <FlexWidget style={{ flexDirection: "column" }}>
          <TextWidget text={String(v.booksThisYear)} style={{ fontFamily: SERIF, fontSize: 40, color: p.text }} />
          <TextWidget text={v.booksThisYear === 1 ? "book read" : "books read"} style={{ fontSize: 12, color: p.muted }} />
        </FlexWidget>
        <TextWidget text="Tap to set a goal" style={{ fontSize: 12, fontWeight: "600", color: p.sage }} />
      </Card>
    );
  }

  const done = v.booksThisYear >= v.target;
  const yearShare = (Date.now() - new Date(v.year, 0, 1).getTime()) / (new Date(v.year + 1, 0, 1).getTime() - new Date(v.year, 0, 1).getTime());
  return (
    <Card p={p} uri="thearchive://goals" padding={12}>
      <Label p={p} text={`${v.year} goal`} />
      <FlexWidget style={{ width: "match_parent", alignItems: "center" }}>
        <OverlapWidget style={{ height: ring, width: ring }}>
          <SvgWidget
            svg={ringSvg(ring, 8, v.booksThisYear / v.target, done ? p.ringDone : p.ring, p.track, yearShare)}
            style={{ height: ring, width: ring }}
          />
          <FlexWidget style={{ height: ring, width: ring, flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <TextWidget text={String(v.booksThisYear)} style={{ fontFamily: SERIF, fontSize: ring >= 84 ? 26 : 22, color: p.text }} />
            <TextWidget text={`of ${v.target}`} style={{ fontSize: 10.5, color: p.muted }} />
          </FlexWidget>
        </OverlapWidget>
      </FlexWidget>
      <TextWidget
        text={STATUS_TEXT[v.status ?? "on_track"] ?? ""}
        maxLines={1}
        style={{ width: "match_parent", textAlign: "center", fontSize: 12, fontWeight: "600", color: v.status === "behind" ? p.gold : p.sage }}
      />
    </Card>
  );
}

// ============================================================
// Reading (wide)
// ============================================================

function StatRow({ p, icon, value, label, uri }: { p: Palette; icon: string; value: string; label: string; uri: string }) {
  return (
    <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri }} style={{ flexDirection: "row", alignItems: "center", flexGap: 8 }}>
      <SvgWidget svg={icon} style={{ height: 18, width: 18 }} />
      <TextWidget text={value} style={{ fontFamily: SERIF, fontSize: 17, color: p.text }} />
      <TextWidget text={label} maxLines={1} style={{ fontSize: 12, color: p.muted }} />
    </FlexWidget>
  );
}

function ReadingWidget({ v, p, height }: { v: WidgetView; p: Palette; height: number }) {
  if (!v.signedIn) return <SignedOut p={p} />;
  const ring = Math.max(72, Math.min(height - 36, 104));
  const target = v.target;
  const done = target ? v.booksThisYear >= target : false;
  const yearShare = (Date.now() - new Date(v.year, 0, 1).getTime()) / (new Date(v.year + 1, 0, 1).getTime() - new Date(v.year, 0, 1).getTime());

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: "thearchive://goals" }}
      style={{
        height: "match_parent",
        width: "match_parent",
        backgroundColor: p.bg,
        borderRadius: 24,
        borderWidth: 1,
        borderColor: p.border,
        padding: 14,
        flexDirection: "row",
        alignItems: "center",
        flexGap: 16,
      }}
    >
      {/* Goal ring (or books this year) */}
      <OverlapWidget style={{ height: ring, width: ring }}>
        <SvgWidget
          svg={ringSvg(ring, 9, target ? v.booksThisYear / target : 0, done ? p.ringDone : p.ring, p.track, target ? yearShare : null)}
          style={{ height: ring, width: ring }}
        />
        <FlexWidget style={{ height: ring, width: ring, flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <TextWidget text={String(v.booksThisYear)} style={{ fontFamily: SERIF, fontSize: 28, color: p.text }} />
          <TextWidget text={target ? `of ${target}` : "books"} style={{ fontSize: 11, color: p.muted }} />
        </FlexWidget>
      </OverlapWidget>

      {/* Stats */}
      <FlexWidget style={{ flex: 1, height: "match_parent", flexDirection: "column", justifyContent: "space-between" }}>
        <FlexWidget style={{ flexDirection: "column" }}>
          <Label p={p} text={target ? `${v.year} goal · ${STATUS_TEXT[v.status ?? "on_track"] ?? ""}` : `${v.year} reading`} />
        </FlexWidget>
        <StatRow
          p={p}
          icon={flameSvg(18, v.streak > 0 ? p.flame : p.flameOff)}
          value={String(v.streak)}
          label={`day streak${v.streakAtRisk ? " · read today!" : ""}`}
          uri="thearchive://diary"
        />
        <StatRow
          p={p}
          icon={bookSvg(18, p.ring)}
          value={String(v.booksThisYear)}
          label={`this year · ${v.finishedAllTime} total`}
          uri="thearchive://reading"
        />
        <StatRow
          p={p}
          icon={clockSvg(18, p.ring)}
          value={String(v.todayMinutes)}
          label={v.dailyMinutes ? `of ${v.dailyMinutes} min today` : "min today"}
          uri="thearchive://diary"
        />
      </FlexWidget>
    </FlexWidget>
  );
}

// ============================================================
// Draw a widget by name (used by the widget task handler and the app)
// ============================================================

export function renderArchiveWidget(name: WidgetName | string, info: Pick<WidgetInfo, "width" | "height">, view?: WidgetView): WidgetRepresentation {
  const v = view ?? widgetView(readSnapshot());
  const size = Math.min(info.width, info.height);
  const draw = (p: Palette) =>
    name === "StreakWidget" ? (
      <StreakWidget v={v} p={p} size={size} />
    ) : name === "GoalWidget" ? (
      <GoalWidget v={v} p={p} size={size} />
    ) : (
      <ReadingWidget v={v} p={p} height={info.height} />
    );
  return { light: draw(LIGHT), dark: draw(DARK) };
}

/** The light version only (for previews inside the app) */
export function renderArchiveWidgetLight(name: WidgetName | string, info: Pick<WidgetInfo, "width" | "height">, view?: WidgetView) {
  const r = renderArchiveWidget(name, info, view);
  return "light" in r ? r.light : r;
}
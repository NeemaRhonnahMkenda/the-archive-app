// src/lib/storyCard.ts
// Draws the 1080 × 1920 story card, the same design as the website's storyCard.ts:
//   handwritten "Book Twelve", the year, the cover, a genre label with a hand-drawn
//   arrow on each side, the star rating (quarter stars) and the text underneath.
// Drawn with Skia instead of <canvas>, so the preview is exactly the image you share.

import {
    BlendMode,
    BlurStyle,
    ClipOp,
    ImageFormat,
    PaintStyle,
    Skia,
    StrokeCap,
    StrokeJoin,
    TileMode,
    type SkCanvas,
    type SkFont,
    type SkImage,
    type SkTypeface,
} from "@shopify/react-native-skia";

export const CARD_W = 1080;
export const CARD_H = 1920;

export type CardKind = "about" | "review";

export interface CardFonts {
  heading: SkTypeface; // Homemade Apple
  body: SkTypeface; // Patrick Hand
  year: SkTypeface; // Playfair Display
}

export interface CardData {
  kind: CardKind;
  bookNumber: number | null;
  year: number | null;
  tagLeft: string;
  tagRight: string;
  text: string;
  rating: number | null; // drawn on review cards when set
  cover: SkImage | null;
  title: string;
  author: string | null;
}

export interface CardResult {
  image: SkImage;
  fits: boolean; // false when the text had to be cut off
}

// ------------------------------------------------------------
// Numbers as words: 12 -> "Twelve", 47 -> "Forty-Seven"
// ------------------------------------------------------------

const ONES = [
  "Zero",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

export function numberWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) return String(n);
  if (n < 20) return ONES[n];
  if (n < 100)
    return TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : "");
  const rest = n % 100;
  return `${ONES[Math.floor(n / 100)]} Hundred${rest ? ` and ${numberWords(rest)}` : ""}`;
}

export function cardFileName(
  title: string,
  kind: CardKind,
  bookNumber: number | null,
) {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 50);
  return `${bookNumber ? `book-${bookNumber}-` : ""}${slug || "book"}-${kind === "about" ? "about" : "review"}.png`;
}

// ------------------------------------------------------------
// Small helpers
// ------------------------------------------------------------

const INK = "#141414";
const DEG = 180 / Math.PI;

function paint(color: string, opts: { stroke?: number; alpha?: number } = {}) {
  const p = Skia.Paint();
  p.setAntiAlias(true);
  p.setColor(Skia.Color(color));
  if (opts.alpha != null) p.setAlphaf(opts.alpha);
  if (opts.stroke) {
    p.setStyle(PaintStyle.Stroke);
    p.setStrokeWidth(opts.stroke);
    p.setStrokeCap(StrokeCap.Round);
    p.setStrokeJoin(StrokeJoin.Round);
  }
  return p;
}

// Fonts are cached per typeface and size
const fontCache = new Map<string, SkFont>();
function font(face: SkTypeface, size: number, key: string) {
  const id = `${key}|${size}`;
  let f = fontCache.get(id);
  if (!f) {
    f = Skia.Font(face, size);
    fontCache.set(id, f);
  }
  return f;
}

const advance = (f: SkFont, text: string) => (text ? f.getTextWidth(text) : 0);

/** Width including letters that lean past their advance (script fonts) */
function inkWidth(f: SkFont, text: string) {
  if (!text) return 0;
  const b = f.measureText(text);
  return Math.max(advance(f, text), b.width + Math.max(0, b.x));
}

function drawCentered(
  canvas: SkCanvas,
  text: string,
  cx: number,
  baseline: number,
  f: SkFont,
  p = paint(INK),
) {
  canvas.drawText(text, cx - advance(f, text) / 2, baseline, p, f);
}

function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// ------------------------------------------------------------
// Paper: warm off-white with grain and faint fibres (made once)
// ------------------------------------------------------------

let paper: SkImage | null = null;

function paperTexture(): SkImage {
  if (paper) return paper;
  const surface = Skia.Surface.Make(CARD_W, CARD_H)!;
  const c = surface.getCanvas();
  c.drawColor(Skia.Color("#f1efea"));

  // Grain: fine noise, turned grey and kept very faint
  const grain = Skia.Paint();
  grain.setShader(Skia.Shader.MakeFractalNoise(0.9, 0.9, 2, 7, 0, 0));
  grain.setColorFilter(
    Skia.ColorFilter.MakeMatrix([
      0.33, 0.33, 0.33, 0, 0, 0.33, 0.33, 0.33, 0, 0, 0.31, 0.31, 0.31, 0, 0, 0,
      0, 0, 0, 0.07,
    ]),
  );
  grain.setBlendMode(BlendMode.Multiply);
  c.drawPaint(grain);

  // Fibres
  const rand = seeded(20260412);
  for (let i = 0; i < 170; i++) {
    const x = rand() * CARD_W;
    const y = rand() * CARD_H;
    const len = 40 + rand() * 160;
    const a = rand() * Math.PI * 2;
    const p = paint("#787060", {
      stroke: 0.6 + rand() * 0.8,
      alpha: 0.04 + rand() * 0.06,
    });
    const path = Skia.PathBuilder.Make()
      .moveTo(x, y)
      .quadTo(
        x + Math.cos(a + 0.6) * len * 0.5,
        y + Math.sin(a + 0.6) * len * 0.5,
        x + Math.cos(a) * len,
        y + Math.sin(a) * len,
      )
      .build();
    c.drawPath(path, p);
  }

  // Soft edges
  const edge = Skia.Paint();
  edge.setShader(
    Skia.Shader.MakeTwoPointConicalGradient(
      Skia.Point(CARD_W / 2, CARD_H / 2),
      CARD_H * 0.35,
      Skia.Point(CARD_W / 2, CARD_H / 2),
      CARD_H * 0.75,
      [Skia.Color("rgba(0,0,0,0)"), Skia.Color("rgba(80,70,50,0.07)")],
      null,
      TileMode.Clamp,
    ),
  );
  c.drawPaint(edge);

  surface.flush();
  paper = surface.makeImageSnapshot();
  return paper;
}

// ------------------------------------------------------------
// "Book Twelve": words drawn one by one and spaced by where their ink
// actually starts and ends (the script font's own space is very narrow)
// ------------------------------------------------------------

function inkExtent(f: SkFont, word: string) {
  const b = f.measureText(word);
  if (!b.width) return { left: 0, right: advance(f, word) };
  return { left: Math.max(0, -b.x) + 1, right: b.x + b.width + 1 };
}

function drawHeading(
  canvas: SkCanvas,
  fonts: CardFonts,
  words: string[],
  baseline: number,
) {
  const maxWidth = 900;
  const wordGap = 0.42;
  let size = 78;
  let f = font(fonts.heading, size, "h");
  let inks = words.map((w) => inkExtent(f, w));
  let total = 0;
  for (; size >= 44; size -= 2) {
    f = font(fonts.heading, size, "h");
    inks = words.map((w) => inkExtent(f, w));
    total =
      inks.reduce((sum, k) => sum + k.left + k.right, 0) +
      size * wordGap * (words.length - 1);
    if (total <= maxWidth) break;
  }
  const fill = paint(INK);
  const stroke = paint(INK, { stroke: 2.2 }); // a touch heavier, like a felt-tip pen
  let inkX = (CARD_W - total) / 2;
  words.forEach((word, i) => {
    const x = inkX + inks[i].left;
    canvas.drawText(word, x, baseline, stroke, f);
    canvas.drawText(word, x, baseline, fill, f);
    inkX = x + inks[i].right + size * wordGap;
  });
}

// ------------------------------------------------------------
// Text wrapping
// ------------------------------------------------------------

function wrapLines(
  f: SkFont,
  text: string,
  maxWidth: number,
  measure = (s: string) => advance(f, s),
): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r/g, "").split("\n")) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) {
      out.push("");
      continue;
    }
    let line = "";
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (measure(next) <= maxWidth || !line) {
        if (!line && measure(word) > maxWidth) {
          // A single word wider than the line gets broken up
          let chunk = "";
          for (const ch of word) {
            if (measure(chunk + ch) > maxWidth) {
              out.push(chunk);
              chunk = ch;
            } else chunk += ch;
          }
          line = chunk;
        } else line = next;
      } else {
        out.push(line);
        line = word;
      }
    }
    out.push(line);
  }
  return out;
}

// An empty line (between paragraphs) takes half a line, like a paragraph gap
const textHeight = (lines: string[], lh: number) =>
  lines.reduce((h, l) => h + (l ? lh : lh * 0.5), 0);

// ------------------------------------------------------------
// Cover: always in a book-shaped frame (2:3), whatever shape the image is
// ------------------------------------------------------------

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const COVER_TOP = 302;
const COVER_H = 893;
const COVER_W = Math.round((COVER_H * 2) / 3); // 595

function drawCover(canvas: SkCanvas, fonts: CardFonts, data: CardData): Rect {
  const w = COVER_W;
  const h = COVER_H;
  const x = Math.round((CARD_W - w) / 2);
  const y = COVER_TOP;
  const frame = Skia.XYWHRect(x, y, w, h);

  // Soft shadow under a square-cornered book
  const shadow = paint("#1e190f", { alpha: 0.2 });
  shadow.setMaskFilter(Skia.MaskFilter.MakeBlur(BlurStyle.Normal, 8, true));
  canvas.drawRect(Skia.XYWHRect(x, y + 6, w, h), shadow);
  canvas.drawRect(frame, paint("#0f172a"));

  canvas.save();
  canvas.clipRect(frame, ClipOp.Intersect, true);
  const img = data.cover;
  if (img) {
    // Fill the frame, trimming the edges of images that aren't book-shaped
    const iw = img.width();
    const ih = img.height();
    const scale = Math.max(w / iw, h / ih);
    const sw = w / scale;
    const sh = h / scale;
    const p = Skia.Paint();
    p.setAntiAlias(true);
    canvas.drawImageRectCubic(
      img,
      Skia.XYWHRect((iw - sw) / 2, (ih - sh) / 2, sw, sh),
      frame,
      1 / 3,
      1 / 3,
      p,
    );
  } else {
    // No cover: The Archive's placeholder, with the title
    const titleFont = font(fonts.year, 56, "y");
    const cream = paint("#fdfaf3");
    const lines = wrapLines(titleFont, data.title, w - 90).slice(0, 5);
    lines.forEach((line, i) =>
      drawCentered(
        canvas,
        line,
        CARD_W / 2,
        y + h * 0.42 + i * 68,
        titleFont,
        cream,
      ),
    );
    if (data.author) {
      drawCentered(
        canvas,
        data.author,
        CARD_W / 2,
        y + h * 0.42 + lines.length * 68 + 40,
        font(fonts.year, 32, "y"),
        paint("#fdfaf3", { alpha: 0.7 }),
      );
    }
  }
  canvas.restore();
  return { x, y, w, h };
}

// ------------------------------------------------------------
// Genre labels beside the cover, slanted, with hand-drawn arrows
// ------------------------------------------------------------

const EDGE = 22;
const GAP = 18;

interface TagLayout {
  size: number;
  lines: string[];
  lh: number;
  rotW: number;
  rotH: number;
}

function layoutTag(
  fonts: CardFonts,
  text: string,
  room: number,
  angle: number,
): TagLayout {
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  const measure = (size: number, lines: string[]): TagLayout => {
    const f = font(fonts.heading, size, "h");
    const lh = size * 1.25;
    const blockW = Math.max(...lines.map((l) => inkWidth(f, l))) + 6;
    const blockH = lines.length * lh;
    return {
      size,
      lines,
      lh,
      rotW: blockW * cos + blockH * sin,
      rotH: blockW * sin + blockH * cos,
    };
  };

  const words = text.split(/\s+/).filter(Boolean);
  let last: TagLayout | null = null;
  for (let size = 40; size >= 18; size -= 2) {
    const f = font(fonts.heading, size, "h");
    const total = inkWidth(f, words.join(" "));
    const widest = Math.max(...words.map((w) => inkWidth(f, w)));
    for (let count = 1; count <= 3; count++) {
      // Balanced lines: aim for an even split, never narrower than the longest word
      const target = Math.max(widest, (total / count) * 1.08);
      const lines = wrapLines(f, words.join(" "), target, (s) =>
        inkWidth(f, s),
      );
      if (lines.length > 3) continue;
      const layout = measure(size, lines);
      last = layout;
      if (layout.rotW <= room) return layout;
    }
  }
  // A single word too long even at the smallest size: break it
  const f = font(fonts.heading, 18, "h");
  const broken = wrapLines(f, words.join(" "), (room - 6) / (cos + 0.2), (s) =>
    inkWidth(f, s),
  ).slice(0, 3);
  return broken.length ? measure(18, broken) : (last ?? measure(18, [text]));
}

function drawArrow(canvas: SkCanvas, pts: [number, number][]) {
  const [p0, p1, p2, p3] = pts;
  const p = paint(INK, { stroke: 5 });
  canvas.drawPath(
    Skia.PathBuilder.Make()
      .moveTo(p0[0], p0[1])
      .cubicTo(p1[0], p1[1], p2[0], p2[1], p3[0], p3[1])
      .build(),
    p,
  );
  const angle = Math.atan2(p3[1] - p2[1], p3[0] - p2[0]);
  const len = 24;
  canvas.drawPath(
    Skia.PathBuilder.Make()
      .moveTo(
        p3[0] - Math.cos(angle - 0.55) * len,
        p3[1] - Math.sin(angle - 0.55) * len,
      )
      .lineTo(p3[0], p3[1])
      .lineTo(
        p3[0] - Math.cos(angle + 0.55) * len,
        p3[1] - Math.sin(angle + 0.55) * len,
      )
      .build(),
    p,
  );
}

function drawLabel(
  canvas: SkCanvas,
  fonts: CardFonts,
  text: string,
  side: "left" | "right",
  cover: Rect,
  cy: number,
) {
  const clean = text.trim();
  if (!clean) return;
  const angle = side === "left" ? -0.2 : 0.2;
  const left = side === "left" ? EDGE : cover.x + cover.w + GAP;
  const right = side === "left" ? cover.x - GAP : CARD_W - EDGE;
  const room = Math.max(60, right - left);
  const layout = layoutTag(fonts, clean, room, angle);
  const cx = (left + right) / 2;

  // The label, slanted around its centre
  const f = font(fonts.heading, layout.size, "h");
  const ink = paint(INK);
  canvas.save();
  canvas.rotate(angle * DEG, cx, cy);
  // Centre each line vertically: baseline sits about a third of the size below the middle
  layout.lines.forEach((line, i) =>
    drawCentered(
      canvas,
      line,
      cx,
      cy + (i - (layout.lines.length - 1) / 2) * layout.lh + layout.size * 0.32,
      f,
      ink,
    ),
  );
  canvas.restore();

  // Arrow: from under the label to just short of the cover
  const sy = cy + layout.rotH / 2 + 12;
  const ey = sy + 72;
  if (side === "left") {
    const ex = cover.x - 12;
    const sx = Math.min(cx, ex - 50);
    drawArrow(canvas, [
      [sx, sy],
      [sx - 14, sy + 44],
      [sx + (ex - sx) * 0.3, ey + 4],
      [ex, ey],
    ]);
  } else {
    const ex = cover.x + cover.w + 12;
    const sx = Math.max(cx - 20, ex + 50);
    drawArrow(canvas, [
      [sx, sy],
      [sx + 16, sy + 44],
      [sx - (sx - ex) * 0.3, ey + 6],
      [ex, ey],
    ]);
  }
}

// ------------------------------------------------------------
// Stars: sharp five-pointed stars, filled to the quarter
// ------------------------------------------------------------

const STAR_R = 12;
const STAR_CY = 12.9;
let starPath: ReturnType<typeof makeStar> | null = null;
function makeStar() {
  const b = Skia.PathBuilder.Make();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? STAR_R : STAR_R * 0.38;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = 12 + r * Math.cos(a);
    const py = STAR_CY + r * Math.sin(a);
    if (i === 0) b.moveTo(px, py);
    else b.lineTo(px, py);
  }
  return b.close().build();
}

const STAR_SIZE = 70;
const STAR_GAP_BELOW_COVER = 6;

function drawStars(canvas: SkCanvas, rating: number, coverBottom: number) {
  const star = (starPath ??= makeStar());
  const size = STAR_SIZE;
  const gap = 8;
  const cy = coverBottom + STAR_GAP_BELOW_COVER + size / 2;
  const total = size * 5 + gap * 4;
  const x0 = (CARD_W - total) / 2;
  const scale = size / 24;
  const grey = paint("#d6d6d6");
  const gold = paint("#f6b511");
  for (let i = 0; i < 5; i++) {
    const fill = Math.max(0, Math.min(1, rating - i));
    canvas.save();
    canvas.translate(x0 + i * (size + gap), cy - size / 2);
    canvas.scale(scale, scale);
    canvas.drawPath(star, grey);
    if (fill > 0) {
      canvas.clipRect(
        Skia.XYWHRect(0, 0, 24 * fill, 24),
        ClipOp.Intersect,
        true,
      );
      canvas.drawPath(star, gold);
    }
    canvas.restore();
  }
  return (
    cy - size / 2 + (STAR_CY + STAR_R * Math.sin((54 * Math.PI) / 180)) * scale
  );
}

// ------------------------------------------------------------
// The words underneath: the largest size that fits
// ------------------------------------------------------------

function layoutBody(fonts: CardFonts, data: CardData, aboveBottom: number) {
  const showStars = data.kind === "review" && !!data.rating;
  const area = {
    top: aboveBottom + (showStars ? 14 : 22),
    bottom: CARD_H - 34,
    width: data.kind === "about" ? 1000 : 960,
  };
  const text = data.text.trim();
  for (let size = 40; size >= 25; size -= 1) {
    const lines = wrapLines(font(fonts.body, size, "b"), text, area.width);
    const lh = Math.round(size * 1.42);
    if (textHeight(lines, lh) <= area.bottom - area.top)
      return { size, lh, lines, fits: true, area };
  }
  const size = 25;
  const lh = Math.round(size * 1.42);
  const all = wrapLines(font(fonts.body, size, "b"), text, area.width);
  const lines: string[] = [];
  for (const line of all) {
    if (textHeight([...lines, line], lh) > area.bottom - area.top) break;
    lines.push(line);
  }
  if (all.length > lines.length && lines.length)
    lines[lines.length - 1] =
      `${lines[lines.length - 1].replace(/\s*\S*$/, "")}…`;
  return { size, lh, lines, fits: all.length <= lines.length, area };
}

// ------------------------------------------------------------
// The card
// ------------------------------------------------------------

let surface: ReturnType<typeof Skia.Surface.Make> = null;

/** Draws the card and returns it as an image (reuses one 1080 × 1920 surface). */
export function drawStoryCard(fonts: CardFonts, data: CardData): CardResult {
  surface ??= Skia.Surface.Make(CARD_W, CARD_H);
  if (!surface) throw new Error("Couldn't make the image");
  const canvas = surface.getCanvas();
  canvas.clear(Skia.Color("#f1efea"));
  canvas.drawImage(paperTexture(), 0, 0);

  // "Book Twelve" or "Currently reading"
  drawHeading(
    canvas,
    fonts,
    data.bookNumber
      ? ["Book", numberWords(data.bookNumber)]
      : ["Currently", "reading"],
    178,
  );

  // "2026"
  if (data.year)
    drawCentered(
      canvas,
      String(data.year),
      CARD_W / 2,
      286,
      font(fonts.year, 86, "y"),
    );

  const cover = drawCover(canvas, fonts, data);
  drawLabel(canvas, fonts, data.tagLeft, "left", cover, 545);
  drawLabel(canvas, fonts, data.tagRight, "right", cover, 812);

  const coverBottom = cover.y + cover.h;
  const aboveBody =
    data.kind === "review" && data.rating
      ? drawStars(canvas, data.rating, coverBottom)
      : coverBottom;

  const body = layoutBody(fonts, data, aboveBody);
  const bodyFont = font(fonts.body, body.size, "b");
  const bodyInk = paint("#1c1c1c");
  let y = body.area.top + body.size;
  for (const line of body.lines) {
    if (line) {
      drawCentered(canvas, line, CARD_W / 2, y, bodyFont, bodyInk);
      y += body.lh;
    } else y += body.lh * 0.5;
  }

  surface.flush();
  return { image: surface.makeImageSnapshot(), fits: body.fits };
}

/** PNG bytes of a drawn card */
export const cardPng = (image: SkImage) =>
  image.encodeToBytes(ImageFormat.PNG, 100);

/** Loads a cover image from a URL or local file; null if it can't be read. */
export async function loadCoverImage(
  sources: string[],
): Promise<SkImage | null> {
  for (const src of sources) {
    if (!src) continue;
    try {
      const data = await Skia.Data.fromURI(src);
      const img = Skia.Image.MakeImageFromEncoded(data);
      if (img) return img;
    } catch {
      // try the next source
    }
  }
  return null;
}

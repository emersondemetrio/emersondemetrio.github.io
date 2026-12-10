// Everything an emoji is made of. The preview and the exported file are both
// drawn by `drawFrame`, so what you see is exactly what you upload to Slack.

export const SIZE = 128; // Slack renders custom emoji from a 128x128 square
export const SLACK_MAX_BYTES = 128 * 1024; // Slack rejects emoji files over 128 KB

export type FontId = "bold" | "tall" | "script" | "mono" | "serif";
export type CaseId = "as-typed" | "upper" | "lower" | "title" | "alternate";
export type AnimationId = "none" | "shake" | "pulse" | "rainbow" | "scroll" | "flash";

export type Mode = "text" | "image" | "both";
export type Layout = "below" | "above" | "over" | "side";

export type EmojiOptions = {
  mode: Mode;
  text: string;
  font: FontId;
  color: string;
  background: string; // "none" = transparent
  animation: AnimationId;
  outline: boolean;
  textCase: CaseId;
  bold: boolean;
  italic: boolean;
  shadow: boolean;
  stack: boolean; // one word per line
  speed: number; // animation speed multiplier, 1 = normal
  layout: Layout; // where the text goes in "both" mode
  outlineColor: string; // the picture's sticker outline
};

export const LAYOUTS: { id: Layout; label: string; hint: string }[] = [
  { id: "below", label: "Caption below", hint: "Picture on top, text under it" },
  { id: "above", label: "Caption above", hint: "Text on top, picture under it" },
  { id: "over", label: "On top", hint: "Text across the middle of the picture" },
  { id: "side", label: "Side by side", hint: "Picture left, text right (one short word)" },
];

type Region = { x: number; y: number; w: number; h: number };
const FULL: Region = { x: 0, y: 0, w: 128, h: 128 };

/** Where the picture and the text go in "both" mode, in emoji pixels. */
const layoutRegions = (layout: Layout): { image: Region; text: Region } => {
  switch (layout) {
    case "above":
      return { text: { x: 0, y: 0, w: 128, h: 42 }, image: { x: 0, y: 42, w: 128, h: 86 } };
    case "over":
      return { image: FULL, text: { x: 0, y: 34, w: 128, h: 60 } };
    case "side":
      return { image: { x: 0, y: 0, w: 64, h: 128 }, text: { x: 64, y: 0, w: 64, h: 128 } };
    default:
      return { image: { x: 0, y: 0, w: 128, h: 86 }, text: { x: 0, y: 86, w: 128, h: 42 } };
  }
};

export const CASES: { id: CaseId; label: string; hint: string }[] = [
  { id: "as-typed", label: "As typed", hint: "Keep the text as you typed it" },
  { id: "upper", label: "CAPS", hint: "All caps" },
  { id: "lower", label: "lower", hint: "All lowercase" },
  { id: "title", label: "Title", hint: "Capitalize Each Word" },
  { id: "alternate", label: "aLtErNaTe", hint: "Mocking SpongeBob case" },
];

const applyCase = (text: string, c: CaseId) => {
  switch (c) {
    case "upper":
      return text.toUpperCase();
    case "lower":
      return text.toLowerCase();
    case "title":
      return text.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sep, ch) => sep + ch.toUpperCase());
    case "alternate": {
      let i = 0;
      return [...text].map((ch) => {
        if (!/\p{L}/u.test(ch)) return ch;
        return i++ % 2 ? ch.toUpperCase() : ch.toLowerCase();
      }).join("");
    }
    default:
      return text;
  }
};

/** The text as it is drawn, after case and stacking. */
export const transformText = (o: EmojiOptions) => {
  const text = applyCase(o.text, o.textCase);
  return o.stack ? text.trim().split(/\s+/).join("\n") : text;
};

export const FONTS: { id: FontId; label: string; family: string; weight: string }[] = [
  { id: "bold", label: "Bold", family: "Archivo", weight: "900" },
  { id: "tall", label: "Tall", family: "Anton", weight: "400" },
  { id: "script", label: "Script", family: "Pacifico", weight: "400" },
  { id: "mono", label: "Mono", family: "Space Mono", weight: "700" },
  { id: "serif", label: "Serif", family: "Spectral", weight: "500" },
];

// Fonts not already loaded by index.html. Injected only when this page opens.
export const EXTRA_FONTS_URL =
  "https://fonts.googleapis.com/css2?family=Anton&family=Pacifico&family=Space+Mono:wght@700&display=swap";

export const COLORS = [
  { name: "Red", value: "#ff3b30" },
  { name: "Orange", value: "#ff9500" },
  { name: "Yellow", value: "#ffcc00" },
  { name: "Green", value: "#2eb67d" },
  { name: "Blue", value: "#1d9bd1" },
  { name: "Purple", value: "#8e44ad" },
  { name: "Pink", value: "#ff2d92" },
  { name: "Black", value: "#111111" },
  { name: "White", value: "#ffffff" },
];

export const BACKGROUNDS = [
  { label: "Transparent", value: "none" },
  { label: "White", value: "#ffffff" },
  { label: "Black", value: "#111111" },
  { label: "Yellow", value: "#ffcc00" },
  { label: "Red", value: "#ff3b30" },
];

export const ANIMATIONS: {
  id: AnimationId;
  label: string;
  frames: number;
  delay: number; // ms per frame
}[] = [
  { id: "none", label: "None", frames: 1, delay: 0 },
  { id: "shake", label: "Shake", frames: 8, delay: 40 },
  { id: "pulse", label: "Pulse", frames: 14, delay: 50 },
  { id: "rainbow", label: "Rainbow", frames: 18, delay: 60 },
  { id: "flash", label: "Flash", frames: 2, delay: 250 },
  { id: "scroll", label: "Scroll", frames: 40, delay: 50 },
];

// What a first visit shows: a scrolling "SHIP IT!" in tall white caps.
export const DEFAULT_OPTIONS: EmojiOptions = {
  mode: "text",
  text: "ship it!",
  font: "tall",
  color: "#ffffff",
  background: "none",
  animation: "scroll",
  outline: false,
  textCase: "upper",
  bold: false,
  italic: false,
  shadow: true,
  stack: false,
  speed: 0.75,
  layout: "below",
  outlineColor: "#ffffff",
};

// A shared link that leaves a setting out means "off" (links made before a
// setting existed), so only a link with no settings at all gets the defaults.
export const OFF_OPTIONS: Pick<
  EmojiOptions,
  "mode" | "outline" | "textCase" | "bold" | "italic" | "shadow" | "stack" | "speed" | "layout"
> = {
  mode: "text",
  outline: false,
  textCase: "as-typed",
  bold: false,
  italic: false,
  shadow: false,
  stack: false,
  speed: 1,
  layout: "below",
};

/** An uploaded picture and how it is cropped into the square. */
export type ImageLayer = {
  source: CanvasImageSource;
  width: number;
  height: number;
  fit: "cover" | "contain"; // fill the square (cropping) or show it all
  zoom: number; // 1 = as fitted
  x: number; // pan, in emoji pixels (0-128 scale)
  y: number;
  rotation: number; // degrees; 45 tilts long things (a guitar) corner to corner
};

export const SPEED = { min: 0.25, max: 3, step: 0.25 };
export const SPEED_PRESETS = [
  { label: "Slow", value: 0.5 },
  { label: "Normal", value: 1 },
  { label: "Fast", value: 2 },
];

// GIF delays are stored in 1/100 s, and browsers slow down anything under
// 20 ms to 100 ms, so frames never go faster than 20 ms.
const MIN_GIF_DELAY = 20;

/** Milliseconds per frame for the chosen animation at the chosen speed. */
export const frameDelay = (o: EmojiOptions) => {
  const anim = getAnimation(o.animation);
  const ms = anim.delay / (o.speed || 1);
  return Math.max(MIN_GIF_DELAY, Math.round(ms / 10) * 10);
};

export const getAnimation = (id: AnimationId) =>
  ANIMATIONS.find((a) => a.id === id) ?? ANIMATIONS[0];

const getFont = (id: FontId) => FONTS.find((f) => f.id === id) ?? FONTS[0];

const fontCss = (id: FontId, px: number, italic = false) => {
  const f = getFont(id);
  return `${italic ? "italic " : ""}${f.weight} ${px}px "${f.family}"`;
};

export const loadFonts = async () => {
  await Promise.all(
    FONTS.map((f) => document.fonts.load(fontCss(f.id, 64), "Hg")),
  ).catch(() => undefined);
};

/** ":ship-it:" style name Slack users type to use the emoji. */
export const toSlug = (text: string) => {
  const slug = text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
  return slug || "emoji";
};

const MAX_SLUG = 32;

/**
 * Emoji name from a file name: drops timestamps and hashes
 * ("photo_20260130105716_d72864a3ab7f") and keeps it short.
 */
export const slugFromFileName = (name: string) => {
  const words = toSlug(name)
    .split("-")
    .filter((w) => !/^\d{6,}$/.test(w)) // timestamps, ids
    .filter((w) => !(w.length >= 8 && /\d/.test(w) && /^[0-9a-f]+$/.test(w))); // hashes
  let slug = "";
  for (const w of words) {
    const next = slug ? `${slug}-${w}` : w;
    if (next.length > MAX_SLUG) break;
    slug = next;
  }
  return slug || toSlug(name).slice(0, MAX_SLUG).replace(/-+$/, "") || "emoji";
};

const contrastOf = (hex: string) => {
  const n = parseInt(hex.replace("#", ""), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#111111" : "#ffffff";
};

const roundRect = (ctx: CanvasRenderingContext2D, r: number) => {
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.arcTo(SIZE, 0, SIZE, SIZE, r);
  ctx.arcTo(SIZE, SIZE, 0, SIZE, r);
  ctx.arcTo(0, SIZE, 0, 0, r);
  ctx.arcTo(0, 0, SIZE, 0, r);
  ctx.closePath();
};

// Reusable off-screen canvases for the image effects (one set per size).
const scratchPool = new Map<string, HTMLCanvasElement>();
const scratch = (name: string, w: number, h: number) => {
  const key = `${name}:${w}x${h}`;
  let c = scratchPool.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    scratchPool.set(key, c);
  }
  const ctx = c.getContext("2d")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.filter = "none";
  ctx.clearRect(0, 0, w, h);
  return { canvas: c, ctx };
};

/** Same shape in one flat color: used for the sticker outline and shadow. */
const silhouette = (name: string, from: HTMLCanvasElement, color: string) => {
  const { canvas, ctx } = scratch(name, from.width, from.height);
  ctx.drawImage(from, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
};

/**
 * Moves the origin to the center of `region`, then (if `motion`) applies
 * shake and pulse around it.
 */
const animate = (
  ctx: CanvasRenderingContext2D,
  o: EmojiOptions,
  t: number,
  region: Region = FULL,
  motion = true,
) => {
  ctx.translate(region.x + region.w / 2, region.y + region.h / 2);
  if (!motion) return;
  if (o.animation === "shake") {
    const a = t * Math.PI * 2;
    ctx.translate(Math.sin(a * 2) * 3, Math.cos(a * 3) * 2);
    ctx.rotate(Math.sin(a) * 0.08);
  }
  if (o.animation === "pulse") {
    const s = 1 + 0.14 * (0.5 - 0.5 * Math.cos(t * Math.PI * 2));
    ctx.scale(s, s);
  }
};

const drawImageFrame = (
  ctx: CanvasRenderingContext2D,
  o: EmojiOptions,
  img: ImageLayer,
  frame: number,
  t: number,
  scale: number,
  region: Region = FULL,
  motion = true, // false: "both" mode moves picture and text together instead
) => {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;

  // Leave room for whatever grows past the area.
  let k = 1;
  if (motion && o.animation === "pulse") k *= 0.86;
  if (motion && o.animation === "shake") k *= 0.92;
  if (o.outline) k *= 0.9;
  if (o.shadow) k *= 0.95;
  const boxW = region.w * k;
  const boxH = region.h * k;

  // 1. The cropped picture, moved by the animation.
  const layer = scratch("layer", W, H);
  const l = layer.ctx;
  // save/restore: a clip survives setTransform, so without this every frame
  // would clip inside the last one and the picture would shrink away.
  l.save();
  l.setTransform(scale, 0, 0, scale, 0, 0);
  animate(l, o, t, region, motion);
  if (motion && o.animation === "scroll") {
    // from just off the right edge to just off the left edge
    l.translate(region.w / 2 + boxW / 2 - t * (region.w + boxW), 0);
  }
  l.beginPath();
  l.rect(-boxW / 2, -boxH / 2, boxW, boxH);
  l.clip();
  // Fit measures the picture as rotated, so a tilted picture still fits whole.
  const rad = (img.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
  const rw = img.width * cos + img.height * sin;
  const rh = img.width * sin + img.height * cos;
  const fitScale = img.fit === "cover"
    ? Math.max(region.w / img.width, region.h / img.height)
    : Math.min(region.w / rw, region.h / rh);
  const s = fitScale * img.zoom * k;
  const dw = img.width * s;
  const dh = img.height * s;
  if (o.animation === "rainbow") l.filter = `hue-rotate(${Math.round(t * 360)}deg) saturate(1.6)`;
  if (o.animation === "flash" && frame % 2 === 1) l.filter = "invert(1)";
  l.imageSmoothingQuality = "high";
  l.translate(img.x * k, img.y * k);
  l.rotate(rad);
  l.drawImage(img.source, -dw / 2, -dh / 2, dw, dh);
  l.restore();

  // 2. Sticker outline: the shape, in one color, nudged in every direction.
  const comp = scratch("comp", W, H);
  if (o.outline) {
    const sil = silhouette("outline", layer.canvas, o.outlineColor);
    const r = 3 * scale;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      comp.ctx.drawImage(sil, Math.cos(a) * r, Math.sin(a) * r);
    }
  }
  comp.ctx.drawImage(layer.canvas, 0, 0);

  // 3. Hard shadow under everything, then the result.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (o.shadow) {
    const off = 4 * scale;
    ctx.drawImage(silhouette("shadow", comp.canvas, "#111111"), off, off);
  }
  ctx.drawImage(comp.canvas, 0, 0);
};

/**
 * Draws one frame. `frame` goes from 0 to frames - 1 of the chosen animation.
 */
export const drawFrame = (
  ctx: CanvasRenderingContext2D,
  o: EmojiOptions,
  frame: number,
  scale = 1, // draw at a higher resolution for crisp on-screen previews
  image: ImageLayer | null = null,
) => {
  const anim = getAnimation(o.animation);
  const t = anim.frames > 1 ? frame / anim.frames : 0; // 0..1, loops cleanly

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);

  if (o.background !== "none") {
    ctx.fillStyle = o.background;
    roundRect(ctx, 22);
    ctx.fill();
  }

  if (o.mode === "image") {
    if (image) drawImageFrame(ctx, o, image, frame, t, scale);
    return;
  }

  if (o.mode === "text") {
    drawText(ctx, o, frame, t);
    return;
  }

  // "both": draw the picture and the text into their own areas (each with its
  // own colors and effects), then move the result as one piece.
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const both = scratch("both", W, H);
  const regions = layoutRegions(o.layout);
  if (image) drawImageFrame(both.ctx, o, image, frame, t, scale, regions.image, false);
  both.ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawText(both.ctx, o, frame, t, regions.text, false);

  let k = 1;
  if (o.animation === "pulse") k = 0.86;
  if (o.animation === "shake") k = 0.92;
  const w = SIZE * k;
  ctx.save();
  animate(ctx, o, t);
  if (o.animation === "scroll") ctx.translate(SIZE / 2 + w / 2 - t * (SIZE + w), 0);
  ctx.drawImage(both.canvas, -w / 2, -w / 2, w, w);
  ctx.restore();
};

/** Draws the text into `region` (emoji pixels); `ctx` is already scaled. */
const drawText = (
  ctx: CanvasRenderingContext2D,
  o: EmojiOptions,
  frame: number,
  t: number,
  region: Region = FULL,
  motion = true,
) => {
  const pad = region.w < 100 || region.h < 100 ? 4 : 6;
  const shown = transformText(o);
  const text = shown.trim() ? shown : " ";
  const scroll = motion && o.animation === "scroll";
  const lines = scroll ? [text.replace(/\s*\n\s*/g, " ")] : text.split("\n");

  // Measure at 100px, then scale to fit the square.
  ctx.font = fontCss(o.font, 100, o.italic);
  const ref = ctx.measureText("ÁHgjy|");
  const lineH = ref.actualBoundingBoxAscent + ref.actualBoundingBoxDescent;
  const widths = lines.map((l) => ctx.measureText(l).width || 1);
  const maxW = Math.max(...widths);
  const gap = 0.04 * lineH;
  const blockH = lines.length * lineH + (lines.length - 1) * gap;

  const roomW = region.w - pad * 2;
  const roomH = region.h - pad * 2;
  let px = scroll
    ? (roomH * 0.85 * 100) / lineH
    : Math.min((roomW * 100) / maxW, (roomH * 100) / blockH);
  if (motion && o.animation === "pulse") px *= 0.86; // leave room to grow
  if (o.outline) px *= 0.94;
  if (o.bold) px *= 0.95;
  if (o.shadow) px *= 0.95;
  if (o.italic && !scroll) px *= 0.94; // slanted glyphs lean past their measured width

  const k = px / 100;
  ctx.font = fontCss(o.font, px, o.italic);
  ctx.textAlign = scroll ? "left" : "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";

  ctx.save();
  animate(ctx, o, t, region, motion);

  let fill = o.color;
  if (o.animation === "rainbow") fill = `hsl(${Math.round(t * 360)}, 95%, 55%)`;
  if (o.animation === "flash" && frame % 2 === 1) fill = contrastOf(o.color);
  ctx.fillStyle = fill;
  ctx.strokeStyle = fill.startsWith("#") ? contrastOf(fill) : "#111111";
  ctx.lineWidth = Math.max(2, px * 0.12);

  const top = -(blockH * k) / 2 + ref.actualBoundingBoxAscent * k;
  lines.forEach((line, i) => {
    const y = top + i * (lineH + gap) * k;
    let x = 0;
    if (scroll) {
      const w = widths[i] * k;
      // from fully off the right edge to fully off the left edge
      x = region.w / 2 - t * (region.w + w);
    }
    // Hard shadow (no blur) so it survives GIF's on/off transparency.
    if (o.shadow) {
      const off = Math.max(2, px * 0.06);
      ctx.save();
      ctx.fillStyle = ctx.strokeStyle = fill.startsWith("#") && contrastOf(fill) === "#111111" ? "#555555" : "#111111";
      ctx.lineWidth = o.bold ? px * 0.07 : 0;
      ctx.translate(off, off);
      if (o.outline) {
        ctx.lineWidth = Math.max(2, px * 0.12);
        ctx.strokeText(line, x, y);
      } else if (o.bold) ctx.strokeText(line, x, y);
      ctx.fillText(line, x, y);
      ctx.restore();
    }
    if (o.outline) ctx.strokeText(line, x, y);
    // Faux bold: works on every font, even single-weight ones.
    if (o.bold) {
      ctx.save();
      ctx.strokeStyle = fill;
      ctx.lineWidth = px * 0.07;
      ctx.strokeText(line, x, y);
      ctx.restore();
    }
    ctx.fillText(line, x, y);
  });
  ctx.restore();
};

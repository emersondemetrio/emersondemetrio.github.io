import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { toast } from "react-toastify";
import { Page } from "@/components/page/page";
import { githubBaseUrl } from "@/constants";
import {
  AnimationId,
  ANIMATIONS,
  BACKGROUNDS,
  CASES,
  CaseId,
  COLORS,
  DEFAULT_OPTIONS,
  drawFrame,
  EmojiOptions,
  EXTRA_FONTS_URL,
  FontId,
  FONTS,
  frameDelay,
  getAnimation,
  ImageLayer,
  loadFonts,
  Mode,
  OFF_OPTIONS,
  SIZE,
  SLACK_MAX_BYTES,
  slugFromFileName,
  SPEED,
  SPEED_PRESETS,
  toSlug,
  transformText,
} from "./render";
import { exportEmoji } from "./export";
import { cropToContent, removeSolidBackground, WAND_DEFAULT_STRENGTH } from "@/utils/magic-wand";

const PREVIEW_SCALE = 2;
const MAX_TEXT = 40;

// All settings live in the URL, so a link recreates the exact emoji (the
// picture itself stays in the browser: it is never uploaded anywhere).
const useEmojiOptions = () => {
  const [params, setParams] = useSearchParams();

  const options: EmojiOptions = useMemo(() => {
    // A first visit (no settings) gets the defaults. A shared link that leaves
    // a setting out was made before it existed, so it means "off".
    const fresh = !params.has("t");
    const off = fresh ? DEFAULT_OPTIONS : { ...DEFAULT_OPTIONS, ...OFF_OPTIONS };
    const flag = (key: string, fallback: boolean) =>
      params.has(key) ? params.get(key) === "1" : fallback;
    const font = params.get("f") as FontId;
    const animation = params.get("a") as AnimationId;
    const textCase = params.get("x") as CaseId;
    const hex = (v: string | null) => (v && /^#[0-9a-f]{6}$/i.test(v) ? v : null);
    const speed = Number(params.get("sp"));
    return {
      mode: (params.get("m") === "image" ? "image" : "text") as Mode,
      text: params.get("t") ?? DEFAULT_OPTIONS.text,
      font: FONTS.some((x) => x.id === font) ? font : DEFAULT_OPTIONS.font,
      color: hex(params.get("c")) ?? DEFAULT_OPTIONS.color,
      background: params.get("b") === "none"
        ? "none"
        : hex(params.get("b")) ?? DEFAULT_OPTIONS.background,
      animation: ANIMATIONS.some((x) => x.id === animation)
        ? animation
        : DEFAULT_OPTIONS.animation,
      outline: flag("o", off.outline),
      textCase: CASES.some((x) => x.id === textCase) ? textCase : off.textCase,
      bold: flag("bo", off.bold),
      italic: flag("it", off.italic),
      shadow: flag("sh", off.shadow),
      stack: flag("st", off.stack),
      speed: speed >= SPEED.min && speed <= SPEED.max ? speed : off.speed,
    };
  }, [params]);

  const update = useCallback(
    (patch: Partial<EmojiOptions>) => {
      const next = { ...options, ...patch };
      const bit = (v: boolean) => (v ? "1" : "0");
      // Every setting is written, so links stay exact even if defaults change.
      setParams(
        {
          ...(next.mode === "image" ? { m: "image" } : {}),
          t: next.text,
          f: next.font,
          c: next.color,
          b: next.background,
          a: next.animation,
          x: next.textCase,
          o: bit(next.outline),
          bo: bit(next.bold),
          it: bit(next.italic),
          sh: bit(next.shadow),
          st: bit(next.stack),
          sp: String(next.speed),
        },
        { replace: true },
      );
    },
    [options, setParams],
  );

  return { options, update };
};

type Picture = Pick<ImageLayer, "source" | "width" | "height"> & { name: string };
type Crop = Pick<ImageLayer, "fit" | "zoom" | "x" | "y" | "rotation">;

const DEFAULT_CROP: Crop = { fit: "cover", zoom: 1, x: 0, y: 0, rotation: 0 };
const ROTATIONS = [-45, 0, 45, 90];
const MAX_SOURCE_PX = 1024; // big photos are shrunk once, so every frame draws fast
const ZOOM = { min: 0.5, max: 4, step: 0.05 };

const readPicture = async (file: Blob, fileName: string): Promise<Picture> => {
  const bitmap = await createImageBitmap(file);
  const name = fileName.replace(/\.[^.]+$/, "") || "emoji";
  const longest = Math.max(bitmap.width, bitmap.height);
  if (longest <= MAX_SOURCE_PX) {
    return { source: bitmap, width: bitmap.width, height: bitmap.height, name };
  }
  const k = MAX_SOURCE_PX / longest;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * k);
  canvas.height = Math.round(bitmap.height * k);
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return { source: canvas, width: canvas.width, height: canvas.height, name };
};

const useFonts = () => {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let link = document.querySelector<HTMLLinkElement>(
      `link[href="${EXTRA_FONTS_URL}"]`,
    );
    if (!link) {
      link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = EXTRA_FONTS_URL;
      document.head.appendChild(link);
    }
    const done = () => loadFonts().then(() => setReady(true));
    if (link.sheet) done();
    else link.addEventListener("load", done, { once: true });
  }, []);
  return ready;
};

const Label = ({ children, htmlFor }: { children: React.ReactNode; htmlFor?: string }) =>
  htmlFor
    ? <label htmlFor={htmlFor} className="text-sm font-semibold text-[var(--mx-muted)]">{children}</label>
    : <p className="text-sm font-semibold text-[var(--mx-muted)]">{children}</p>;

const Pill = ({ active, onClick, children, style, title }: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  style?: React.CSSProperties;
  title?: string;
}) => (
  <button
    type="button"
    title={title}
    aria-pressed={active}
    onClick={onClick}
    style={style}
    className={`btn btn-outline min-h-[44px] ${active ? "btn-accent" : ""}`}
  >
    {children}
  </button>
);

const RAINBOW = "conic-gradient(#ff3b30, #ffcc00, #2eb67d, #1d9bd1, #8e44ad, #ff2d92, #ff3b30)";

/**
 * "Any color" swatch: a rainbow ring around the picked color, opening the
 * browser's native color picker. Filled with the color once it's in use.
 */
const CustomColor = ({ label, value, active, onChange }: {
  label: string;
  value: string;
  active: boolean;
  onChange: (hex: string) => void;
}) => (
  <label
    title={label}
    className="relative w-11 h-11 rounded-full cursor-pointer p-[3px] shrink-0 focus-within:outline focus-within:outline-2 focus-within:outline-[var(--mx-accent)]"
    style={{ background: RAINBOW, boxShadow: active ? "0 0 0 3px var(--mx-accent)" : "none" }}
  >
    <span className="sr-only">{label}</span>
    <span
      aria-hidden="true"
      className="flex w-full h-full items-center justify-center rounded-full text-lg font-bold leading-none"
      style={active
        ? { background: value }
        : { background: "var(--mx-bg)", color: "var(--mx-ink)" }}
    >
      {active ? "" : "+"}
    </span>
    <input
      type="color"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
    />
  </label>
);

/** Slack-sized copy of the preview canvas, as it shows in a message or reaction. */
const SlackSample = ({ dark, source, tick }: {
  dark: boolean;
  source: React.RefObject<HTMLCanvasElement>;
  tick: number;
}) => {
  const inline = useRef<HTMLCanvasElement>(null);
  const reaction = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const src = source.current;
    [inline.current, reaction.current].forEach((c) => {
      const ctx = c?.getContext("2d");
      if (!c || !ctx || !src) return;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(src, 0, 0, c.width, c.height);
    });
  }, [tick, source]);

  const bg = dark ? "#1a1d21" : "#ffffff";
  const ink = dark ? "#d1d2d3" : "#1d1c1d";
  return (
    <div className="rounded-xl p-4 flex flex-col gap-3 text-left" style={{ background: bg, color: ink }}>
      <p className="text-xs font-semibold" style={{ color: dark ? "#ababad" : "#616061" }}>
        Slack {dark ? "dark" : "light"}
      </p>
      <p className="flex items-center gap-1 text-[15px]">
        ship it
        <canvas ref={inline} width={44} height={44} className="w-[22px] h-[22px]" />
      </p>
      <span
        className="self-start inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs"
        style={{
          border: "1px solid #1d9bd1",
          background: dark ? "#1d2b35" : "#e8f5fa",
          color: dark ? "#e8e8e8" : "#1264a3",
        }}
      >
        <canvas ref={reaction} width={32} height={32} className="w-4 h-4" />
        3
      </span>
    </div>
  );
};

const ColorSwatches = ({ value, onChange, customLabel }: {
  value: string;
  onChange: (hex: string) => void;
  customLabel: string;
}) => (
  <div className="flex flex-wrap gap-2 items-center">
    {COLORS.map((c) => (
      <button
        key={c.value}
        type="button"
        aria-label={c.name}
        aria-pressed={value === c.value}
        onClick={() => onChange(c.value)}
        className="w-11 h-11 rounded-full cursor-pointer"
        style={{
          background: c.value,
          border: `3px solid ${value === c.value ? "var(--mx-accent)" : "var(--mx-line)"}`,
        }}
      />
    ))}
    <CustomColor
      label={customLabel}
      value={value}
      active={!COLORS.some((c) => c.value === value)}
      onChange={onChange}
    />
  </div>
);

export const EmojiMaker = () => {
  const { options, update } = useEmojiOptions();
  const fontsReady = useFonts();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [lastSize, setLastSize] = useState<number | null>(null);
  const [picture, setPicture] = useState<Picture | null>(null);
  const [crop, setCrop] = useState<Crop>(DEFAULT_CROP);
  const [dragOver, setDragOver] = useState(false);
  // Magic wand background removal. `picture` stays the original, so it can be
  // turned off or re-tuned at any time.
  const [wand, setWand] = useState({ on: false, strength: WAND_DEFAULT_STRENGTH });
  const wandStrength = useDeferredValue(wand.strength); // keeps the slider smooth
  // The cutout is trimmed to the subject, so it fills the emoji instead of
  // sitting small in the middle of the original photo's empty space.
  const cutout = useMemo(() => {
    if (!picture || !wand.on) return picture;
    const trimmed = cropToContent(
      removeSolidBackground(picture.source, picture.width, picture.height, wandStrength),
    );
    return { ...picture, source: trimmed, width: trimmed.width, height: trimmed.height };
  }, [picture, wand.on, wandStrength]);
  const drag = useRef<{ x: number; y: number } | null>(null);

  const isImage = options.mode === "image";
  const image: ImageLayer | null = useMemo(
    () => (isImage && cutout ? { ...cutout, ...crop } : null),
    [isImage, cutout, crop],
  );
  const anim = getAnimation(options.animation);
  const delay = frameDelay(options);
  const slug = isImage ? slugFromFileName(picture?.name ?? "emoji") : toSlug(transformText(options));

  const loadFile = useCallback(async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("That's not an image");
      return;
    }
    try {
      const next = await readPicture(file, file.name);
      setPicture(next);
      setWand({ on: false, strength: WAND_DEFAULT_STRENGTH });
      setCrop(DEFAULT_CROP);
      update({ mode: "image" });
    } catch {
      toast.error("Couldn't read that image. Try PNG, JPG, WebP or GIF.");
    }
  }, [update]);

  // Paste an image from anywhere on the page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith("image/"));
      if (!file) return;
      e.preventDefault();
      loadFile(file);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [loadFile]);

  // Drag the preview to move the picture inside the square.
  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!image) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drag.current) return;
    const k = SIZE / e.currentTarget.getBoundingClientRect().width;
    const dx = (e.clientX - drag.current.x) * k;
    const dy = (e.clientY - drag.current.y) * k;
    drag.current = { x: e.clientX, y: e.clientY };
    setCrop((c) => ({ ...c, x: c.x + dx, y: c.y + dy }));
  };
  const onPointerUp = () => {
    drag.current = null;
  };

  // Draw the preview, frame by frame, at the same timing as the exported GIF.
  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let lastFrame = -1;
    const loop = (now: number) => {
      const frame = anim.frames > 1 ? Math.floor(now / delay) % anim.frames : 0;
      if (frame !== lastFrame) {
        lastFrame = frame;
        drawFrame(ctx, options, frame, PREVIEW_SCALE, image);
        setTick((t) => t + 1);
      }
      if (anim.frames > 1) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    setLastSize(null);
    return () => cancelAnimationFrame(raf);
  }, [options, anim, delay, fontsReady, image]);

  const download = async () => {
    setBusy(true);
    try {
      const { blob, ext } = await exportEmoji(options, image, SLACK_MAX_BYTES);
      setLastSize(blob.size);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slug}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (blob.size > SLACK_MAX_BYTES) {
        toast.warn(
          isImage
            ? "Over Slack's 128 KB limit. Try a simpler animation, or a picture with fewer details."
            : "Over Slack's 128 KB limit. Try shorter text or a simpler animation.",
        );
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Export failed");
    } finally {
      setBusy(false);
    }
  };

  const copySlug = async () => {
    try {
      await navigator.clipboard.writeText(`:${slug}:`);
      toast.success(`Copied :${slug}:`);
    } catch {
      toast.error("Clipboard is blocked here");
    }
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success("Link copied");
    } catch {
      toast.error("Clipboard is blocked here");
    }
  };

  return (
    <Page
      name="Emoji Maker"
      description="Type it or drop a picture. See it. Drop it in Slack."
      repo={`${githubBaseUrl}/pages/emoji-maker/emoji-maker.tsx`}
    >
      <div
        className="w-full max-w-5xl flex flex-wrap gap-6 items-start text-left"
        onDragOver={(e) => {
          if (![...e.dataTransfer.types].includes("Files")) return;
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={(e) => {
          if (e.currentTarget.contains(e.relatedTarget as Node)) return;
          setDragOver(false);
        }}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          loadFile(e.dataTransfer.files[0]);
        }}
      >
        {/* Controls */}
        <section className="flex-[1_1_360px] min-w-0 flex flex-col gap-6 p-6 rounded-2xl border border-[var(--mx-line)]">
          <div className="flex flex-col gap-2">
            <Label>Make it from</Label>
            <div className="flex flex-wrap gap-2">
              <Pill active={!isImage} onClick={() => update({ mode: "text" })}>Text</Pill>
              <Pill active={isImage} onClick={() => update({ mode: "image" })}>Image</Pill>
            </div>
          </div>

          {isImage && (
            <>
              <div className="flex flex-col gap-2">
                <Label>Image</Label>
                <label
                  className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed p-5 text-center cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-[var(--mx-accent)] ${
                    dragOver ? "border-[var(--mx-accent)]" : "border-[var(--mx-line)]"
                  }`}
                >
                  {picture
                    ? (
                      // minmax(0, auto): a long file name gets cut off with "..."
                      // instead of stretching the whole page sideways.
                      <span className="grid w-full grid-cols-[minmax(0,auto)_auto] justify-center items-baseline gap-1 font-semibold" title={picture.name}>
                        <span className="truncate">{picture.name}</span>
                        <span className="font-normal text-[var(--mx-muted)]">
                          {picture.width}×{picture.height}
                        </span>
                      </span>
                    )
                    : <span className="font-semibold">Choose an image</span>}
                  <span className="text-sm text-[var(--mx-muted)]">
                    {picture ? "Click to replace, or drop / paste another" : "or drop it here, or paste it (Ctrl/Cmd + V)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      loadFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {picture && (
                  <div className="flex flex-col gap-2 mt-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Pill
                        active={wand.on}
                        onClick={() => {
                          // Show the whole subject when cutting out; back to Fill when undone.
                          setCrop({ ...DEFAULT_CROP, fit: wand.on ? "cover" : "contain" });
                          setWand((w) => ({ ...w, on: !w.on }));
                        }}
                        title="Erase the background that touches the edges"
                      >
                        Remove background
                      </Pill>
                      <span className="text-sm text-[var(--mx-muted)]">
                        Best on plain backgrounds: white, studio, screenshots.
                      </span>
                    </div>
                    {wand.on && (
                      <>
                        <div className="flex items-center justify-between gap-3">
                          <label htmlFor="emoji-wand" className="text-sm font-semibold text-[var(--mx-muted)]">
                            Strength
                          </label>
                          <span className="text-sm font-mono tabular-nums">{wand.strength}</span>
                        </div>
                        <input
                          id="emoji-wand"
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={wand.strength}
                          onChange={(e) => setWand((w) => ({ ...w, strength: Number(e.target.value) }))}
                          className="w-full h-11 cursor-pointer accent-[var(--mx-accent)]"
                        />
                        <p className="text-sm text-[var(--mx-muted)]">
                          Raise it if bits of background remain, lower it if it eats into the picture.
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>

              {picture && (
                <div className="flex flex-col gap-2">
                  <Label>Crop</Label>
                  <div className="flex flex-wrap gap-2">
                    <Pill active={crop.fit === "cover"} onClick={() => setCrop({ ...DEFAULT_CROP, fit: "cover" })} title="Fill the square, cropping the edges">
                      Fill
                    </Pill>
                    <Pill active={crop.fit === "contain"} onClick={() => setCrop({ ...DEFAULT_CROP, fit: "contain" })} title="Show the whole picture">
                      Fit
                    </Pill>
                    <Pill active={false} onClick={() => setCrop((c) => ({ ...DEFAULT_CROP, fit: c.fit }))}>
                      Reset
                    </Pill>
                  </div>
                  <div className="flex items-center justify-between gap-3 mt-1">
                    <label htmlFor="emoji-zoom" className="text-sm font-semibold text-[var(--mx-muted)]">Zoom</label>
                    <span className="text-sm font-mono tabular-nums">{crop.zoom.toFixed(2)}×</span>
                  </div>
                  <input
                    id="emoji-zoom"
                    type="range"
                    min={ZOOM.min}
                    max={ZOOM.max}
                    step={ZOOM.step}
                    value={crop.zoom}
                    onChange={(e) => setCrop((c) => ({ ...c, zoom: Number(e.target.value) }))}
                    className="w-full h-11 cursor-pointer accent-[var(--mx-accent)]"
                  />
                  <p className="text-sm text-[var(--mx-muted)]">Drag the preview to move the picture around.</p>
                  <div className="flex items-center justify-between gap-3 mt-1">
                    <label htmlFor="emoji-rotate" className="text-sm font-semibold text-[var(--mx-muted)]">Rotate</label>
                    <span className="text-sm font-mono tabular-nums">{crop.rotation}°</span>
                  </div>
                  <input
                    id="emoji-rotate"
                    type="range"
                    min={-180}
                    max={180}
                    step={5}
                    value={crop.rotation}
                    onChange={(e) => setCrop((c) => ({ ...c, rotation: Number(e.target.value) }))}
                    className="w-full h-11 cursor-pointer accent-[var(--mx-accent)]"
                  />
                  <div className="flex flex-wrap gap-2">
                    {ROTATIONS.map((r) => (
                      <Pill key={r} active={crop.rotation === r} onClick={() => setCrop((c) => ({ ...c, rotation: r }))}>
                        {r}°
                      </Pill>
                    ))}
                  </div>
                  <p className="text-sm text-[var(--mx-muted)]">Long things (a guitar, a pen) look bigger at 45°, corner to corner.</p>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <Label>Effects</Label>
                <div className="flex flex-wrap gap-2">
                  <Pill active={options.outline} onClick={() => update({ outline: !options.outline })} title="Sticker-style border around the picture">
                    Outline
                  </Pill>
                  <Pill active={options.shadow} onClick={() => update({ shadow: !options.shadow })} style={{ textShadow: "2px 2px 0 var(--mx-line)" }}>
                    Shadow
                  </Pill>
                </div>
                <p className="text-sm text-[var(--mx-muted)]">Outline follows the shape of transparent PNGs, like a sticker.</p>
              </div>

              {options.outline && (
                <div className="flex flex-col gap-2">
                  <Label>Outline color</Label>
                  <ColorSwatches
                    value={options.color}
                    onChange={(color) => update({ color })}
                    customLabel="Custom outline color"
                  />
                </div>
              )}
            </>
          )}

          {!isImage && (
            <>
              <div className="flex flex-col gap-2">
                <Label htmlFor="emoji-text">Text (Enter for a new line)</Label>
                <textarea
                  id="emoji-text"
                  rows={2}
                  maxLength={MAX_TEXT}
                  value={options.text}
                  onChange={(e) => update({ text: e.target.value })}
                  className="text-xl font-semibold rounded-lg px-3 py-2 resize-y bg-transparent border border-[var(--mx-line)] focus:outline focus:outline-2 focus:outline-[var(--mx-accent)]"
                />
              </div>

              <div className="flex flex-col gap-2">
                <Label>Text style</Label>
                <div className="flex flex-wrap gap-2">
                  {CASES.map((c) => (
                    <Pill key={c.id} active={options.textCase === c.id} onClick={() => update({ textCase: c.id })} title={c.hint}>
                      {c.label}
                    </Pill>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <Pill active={options.bold} onClick={() => update({ bold: !options.bold })} style={{ fontWeight: 900 }}>
                    Bold
                  </Pill>
                  <Pill active={options.italic} onClick={() => update({ italic: !options.italic })} style={{ fontStyle: "italic" }}>
                    Italic
                  </Pill>
                  <Pill active={options.shadow} onClick={() => update({ shadow: !options.shadow })} style={{ textShadow: "2px 2px 0 var(--mx-line)" }}>
                    Shadow
                  </Pill>
                  <Pill active={options.stack} onClick={() => update({ stack: !options.stack })} title="One word per line">
                    Stack words
                  </Pill>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label>Font</Label>
                <div className="flex flex-wrap gap-2">
                  {FONTS.map((f) => (
                    <Pill
                      key={f.id}
                      active={options.font === f.id}
                      onClick={() => update({ font: f.id })}
                      style={{ fontFamily: `"${f.family}"`, fontWeight: Number(f.weight) }}
                    >
                      {f.label}
                    </Pill>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <Label>Text color</Label>
                <ColorSwatches
                  value={options.color}
                  onChange={(color) => update({ color })}
                  customLabel="Custom text color"
                />
                <label className="flex items-center gap-2 text-sm cursor-pointer select-none mt-1">
                  <input
                    type="checkbox"
                    checked={options.outline}
                    onChange={(e) => update({ outline: e.target.checked })}
                    className="w-4 h-4 accent-[var(--mx-accent)]"
                  />
                  Outline (keeps text readable in light and dark Slack)
                </label>
              </div>
            </>
          )}

          <div className="flex flex-col gap-2">
            <Label>Background</Label>
            <div className="flex flex-wrap gap-2">
              {BACKGROUNDS.map((b) => (
                <Pill key={b.value} active={options.background === b.value} onClick={() => update({ background: b.value })}>
                  {b.label}
                </Pill>
              ))}
              <CustomColor
                label="Custom background color"
                value={options.background === "none" ? "#ffffff" : options.background}
                active={!BACKGROUNDS.some((b) => b.value === options.background)}
                onChange={(background) => update({ background })}
              />
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label>Animation (downloads as GIF)</Label>
            <div className="flex flex-wrap gap-2">
              {ANIMATIONS.map((a) => (
                <Pill key={a.id} active={options.animation === a.id} onClick={() => update({ animation: a.id })}>
                  {a.label}
                </Pill>
              ))}
            </div>
            {anim.frames > 1 && (
              <div className="flex flex-col gap-2 mt-2">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="emoji-speed" className="text-sm font-semibold text-[var(--mx-muted)]">
                    Speed
                  </label>
                  <span className="text-sm font-mono tabular-nums">
                    {options.speed}× · {delay} ms/frame
                  </span>
                </div>
                <input
                  id="emoji-speed"
                  type="range"
                  min={SPEED.min}
                  max={SPEED.max}
                  step={SPEED.step}
                  value={options.speed}
                  onChange={(e) => update({ speed: Number(e.target.value) })}
                  className="w-full h-11 cursor-pointer accent-[var(--mx-accent)]"
                />
                <div className="flex flex-wrap gap-2">
                  {SPEED_PRESETS.map((p) => (
                    <Pill key={p.label} active={options.speed === p.value} onClick={() => update({ speed: p.value })}>
                      {p.label}
                    </Pill>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Preview */}
        <section className="flex-[1_1_400px] min-w-0 flex flex-col gap-5">
          <div className="flex flex-col items-center gap-4 p-6 rounded-2xl border border-[var(--mx-line)]">
            <div
              className="relative w-64 h-64 rounded-xl overflow-hidden"
              style={{
                backgroundColor: "#2a2722",
                backgroundImage:
                  "linear-gradient(45deg,#36322b 25%,transparent 25%,transparent 75%,#36322b 75%),linear-gradient(45deg,#36322b 25%,transparent 25%,transparent 75%,#36322b 75%)",
                backgroundSize: "24px 24px",
                backgroundPosition: "0 0,12px 12px",
              }}
            >
              <canvas
                ref={canvasRef}
                width={SIZE * PREVIEW_SCALE}
                height={SIZE * PREVIEW_SCALE}
                className={`w-64 h-64 ${image ? "cursor-grab active:cursor-grabbing touch-none" : ""}`}
                aria-label={isImage ? `Emoji preview: ${picture?.name ?? "no image yet"}` : `Emoji preview: ${options.text}`}
                role="img"
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={onPointerUp}
                onPointerCancel={onPointerUp}
              />
              {isImage && !picture && (
                <label className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center text-[#efeae0] cursor-pointer">
                  <span className="text-lg font-semibold">Drop an image</span>
                  <span className="text-sm opacity-80">or click to choose, or paste it</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      loadFile(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
            </div>
            <p className="text-sm text-[var(--mx-muted)]">
              {SIZE}×{SIZE} px · {options.background === "none" ? "transparent" : "solid"} ·{" "}
              {anim.frames > 1 ? `${anim.frames} frames GIF` : "PNG"}
              {lastSize !== null && ` · ${(lastSize / 1024).toFixed(1)} KB`}
              {lastSize !== null && lastSize > SLACK_MAX_BYTES && " (over 128 KB)"}
            </p>
            <div className="flex max-w-full flex-wrap justify-center gap-3">
              <button type="button" className="btn btn-primary min-h-[44px] px-6" onClick={download} disabled={busy || (isImage && !picture)}>
                {busy ? "Encoding..." : anim.frames > 1 ? "Download GIF" : "Download PNG"}
              </button>
              <button
                type="button"
                className="btn btn-outline min-h-[44px] max-w-full font-mono"
                onClick={copySlug}
                title={`Copy :${slug}:`}
              >
                <span className="min-w-0 truncate">:{slug}:</span>
              </button>
              <button type="button" className="btn btn-outline min-h-[44px]" onClick={copyLink}>
                Copy link
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <SlackSample dark={false} source={canvasRef} tick={tick} />
            <SlackSample dark source={canvasRef} tick={tick} />
          </div>

          <p className="text-sm text-[var(--mx-muted)]">
            Then in Slack: <a className="underline text-[var(--mx-accent)]" href="https://slack.com/customize/emoji" target="_blank" rel="noreferrer">Customize workspace › Add emoji</a>, upload the file and paste <code className="break-all">{slug}</code> as the name. Everything runs in your browser; nothing is uploaded anywhere.
          </p>
        </section>
      </div>
    </Page>
  );
};

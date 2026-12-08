import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  loadFonts,
  SIZE,
  SLACK_MAX_BYTES,
  SPEED,
  SPEED_PRESETS,
  toSlug,
  transformText,
} from "./render";
import { exportEmoji } from "./export";

const PREVIEW_SCALE = 2;
const MAX_TEXT = 40;

// All settings live in the URL, so a link recreates the exact emoji.
const useEmojiOptions = () => {
  const [params, setParams] = useSearchParams();

  const options: EmojiOptions = useMemo(() => {
    const font = params.get("f") as FontId;
    const animation = params.get("a") as AnimationId;
    const textCase = params.get("x") as CaseId;
    const hex = (v: string | null) => (v && /^#[0-9a-f]{6}$/i.test(v) ? v : null);
    return {
      text: params.get("t") ?? DEFAULT_OPTIONS.text,
      font: FONTS.some((x) => x.id === font) ? font : DEFAULT_OPTIONS.font,
      color: hex(params.get("c")) ?? DEFAULT_OPTIONS.color,
      background: params.get("b") === "none"
        ? "none"
        : hex(params.get("b")) ?? DEFAULT_OPTIONS.background,
      animation: ANIMATIONS.some((x) => x.id === animation)
        ? animation
        : DEFAULT_OPTIONS.animation,
      outline: params.get("o") === "1",
      textCase: CASES.some((x) => x.id === textCase) ? textCase : DEFAULT_OPTIONS.textCase,
      bold: params.get("bo") === "1",
      italic: params.get("it") === "1",
      shadow: params.get("sh") === "1",
      stack: params.get("st") === "1",
      speed: (() => {
        const v = Number(params.get("sp"));
        return v >= SPEED.min && v <= SPEED.max ? v : DEFAULT_OPTIONS.speed;
      })(),
    };
  }, [params]);

  const update = useCallback(
    (patch: Partial<EmojiOptions>) => {
      const next = { ...options, ...patch };
      setParams(
        {
          t: next.text,
          f: next.font,
          c: next.color,
          b: next.background,
          a: next.animation,
          ...(next.textCase !== "as-typed" ? { x: next.textCase } : {}),
          ...(next.outline ? { o: "1" } : {}),
          ...(next.bold ? { bo: "1" } : {}),
          ...(next.italic ? { it: "1" } : {}),
          ...(next.shadow ? { sh: "1" } : {}),
          ...(next.stack ? { st: "1" } : {}),
          ...(next.speed !== 1 ? { sp: String(next.speed) } : {}),
        },
        { replace: true },
      );
    },
    [options, setParams],
  );

  return { options, update };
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

export const EmojiMaker = () => {
  const { options, update } = useEmojiOptions();
  const fontsReady = useFonts();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState(false);
  const [lastSize, setLastSize] = useState<number | null>(null);

  const anim = getAnimation(options.animation);
  const delay = frameDelay(options);
  const slug = toSlug(transformText(options));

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
        drawFrame(ctx, options, frame, PREVIEW_SCALE);
        setTick((t) => t + 1);
      }
      if (anim.frames > 1) raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    setLastSize(null);
    return () => cancelAnimationFrame(raf);
  }, [options, anim, delay, fontsReady]);

  const download = async () => {
    setBusy(true);
    try {
      const { blob, ext } = await exportEmoji(options, SLACK_MAX_BYTES);
      setLastSize(blob.size);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slug}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (blob.size > SLACK_MAX_BYTES) {
        toast.warn("Over Slack's 128 KB limit. Try shorter text or a simpler animation.");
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
      description="Type it. See it. Drop it in Slack."
      repo={`${githubBaseUrl}/pages/emoji-maker/emoji-maker.tsx`}
    >
      <div className="w-full max-w-5xl flex flex-wrap gap-6 items-start text-left">
        {/* Controls */}
        <section className="flex-[1_1_360px] min-w-0 flex flex-col gap-6 p-6 rounded-2xl border border-[var(--mx-line)]">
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
            <div className="flex flex-wrap gap-2 items-center">
              {COLORS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  aria-label={c.name}
                  aria-pressed={options.color === c.value}
                  onClick={() => update({ color: c.value })}
                  className="w-11 h-11 rounded-full cursor-pointer"
                  style={{
                    background: c.value,
                    border: `3px solid ${options.color === c.value ? "var(--mx-accent)" : "var(--mx-line)"}`,
                  }}
                />
              ))}
              <CustomColor
                label="Custom text color"
                value={options.color}
                active={!COLORS.some((c) => c.value === options.color)}
                onChange={(color) => update({ color })}
              />
            </div>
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
              className="w-64 h-64 rounded-xl overflow-hidden"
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
                className="w-64 h-64"
                aria-label={`Emoji preview: ${options.text}`}
                role="img"
              />
            </div>
            <p className="text-sm text-[var(--mx-muted)]">
              {SIZE}×{SIZE} px · {options.background === "none" ? "transparent" : "solid"} ·{" "}
              {anim.frames > 1 ? `${anim.frames} frames GIF` : "PNG"}
              {lastSize !== null && ` · ${(lastSize / 1024).toFixed(1)} KB`}
              {lastSize !== null && lastSize > SLACK_MAX_BYTES && " (over 128 KB)"}
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <button type="button" className="btn btn-primary min-h-[44px] px-6" onClick={download} disabled={busy}>
                {busy ? "Encoding..." : anim.frames > 1 ? "Download GIF" : "Download PNG"}
              </button>
              <button type="button" className="btn btn-outline min-h-[44px] font-mono" onClick={copySlug}>
                :{slug}:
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
            Then in Slack: <a className="underline text-[var(--mx-accent)]" href="https://slack.com/customize/emoji" target="_blank" rel="noreferrer">Customize workspace › Add emoji</a>, upload the file and paste <code>{slug}</code> as the name. Everything runs in your browser; nothing is uploaded anywhere.
          </p>
        </section>
      </div>
    </Page>
  );
};

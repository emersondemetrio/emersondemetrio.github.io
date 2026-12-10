import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-toastify";
import { Page } from "@/components/page/page";
import { Modal } from "@/components/modal/modal";
import { githubBaseUrl } from "@/constants";
import { randomUUID } from "@/utils/utils";
import { removeSolidBackground, WAND_DEFAULT_STRENGTH } from "@/utils/magic-wand";

// Big photos are scaled down once when loaded: plenty for a cutout, and the
// magic wand stays fast while you drag the Strength slider.
const MAX_PX = 2048;

type Item = {
  id: string;
  name: string; // file name without extension
  source: HTMLCanvasElement | ImageBitmap;
  width: number;
  height: number;
  strength: number;
};

type Backdrop = "checker" | "white" | "black";

const BACKDROPS: { id: Backdrop; label: string }[] = [
  { id: "checker", label: "Checker" },
  { id: "white", label: "White" },
  { id: "black", label: "Black" },
];

const CHECKER = {
  backgroundColor: "#2a2722",
  backgroundImage:
    "linear-gradient(45deg,#36322b 25%,transparent 25%,transparent 75%,#36322b 75%),linear-gradient(45deg,#36322b 25%,transparent 25%,transparent 75%,#36322b 75%)",
  backgroundSize: "20px 20px",
  backgroundPosition: "0 0,10px 10px",
};

const backdropStyle = (b: Backdrop): React.CSSProperties =>
  b === "checker" ? CHECKER : { background: b === "white" ? "#ffffff" : "#111111" };

const loadImage = async (file: File): Promise<Item> => {
  const bitmap = await createImageBitmap(file);
  const name = file.name.replace(/\.[^.]+$/, "") || "image";
  const k = Math.min(1, MAX_PX / Math.max(bitmap.width, bitmap.height));
  let source: Item["source"] = bitmap;
  if (k < 1) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * k);
    canvas.height = Math.round(bitmap.height * k);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    source = canvas;
  }
  return {
    id: randomUUID(),
    name,
    source,
    width: source.width,
    height: source.height,
    strength: WAND_DEFAULT_STRENGTH,
  };
};

const toPngBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG export failed"))), "image/png")
  );

const downloadBlob = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const imageFiles = (files: FileList | File[] | null | undefined) =>
  [...(files ?? [])].filter((f) => f.type.startsWith("image/"));

const FilePicker = ({ onFiles, big }: { onFiles: (files: File[]) => void; big: boolean }) => {
  const [over, setOver] = useState(false);
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onFiles(imageFiles(e.dataTransfer.files));
      }}
      className={`flex w-full cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed text-center transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-[var(--mx-accent)] ${
        big ? "px-6 py-16" : "px-4 py-5"
      } ${over ? "border-[var(--mx-accent)] bg-[var(--mx-accent)]/10" : "border-[var(--mx-line)]"}`}
    >
      <span className={`font-semibold ${big ? "text-xl" : ""}`}>
        {big ? "Drop images here" : "Add more images"}
      </span>
      <span className="text-sm text-[var(--mx-muted)]">
        or click to choose, or paste (Ctrl/Cmd + V)
      </span>
      <input
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        onChange={(e) => {
          onFiles(imageFiles(e.target.files));
          e.target.value = "";
        }}
      />
    </label>
  );
};

const ImageCard = ({ item, backdrop, onStrength, onRemove, onOpen, register }: {
  item: Item;
  backdrop: Backdrop;
  onStrength: (value: number) => void;
  onRemove: () => void;
  onOpen: () => void;
  register: (id: string, canvas: HTMLCanvasElement | null) => void;
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [comparing, setComparing] = useState(false);
  const strength = useDeferredValue(item.strength); // keeps the slider smooth

  const cutout = useMemo(
    () => removeSolidBackground(item.source, item.width, item.height, strength),
    [item.source, item.width, item.height, strength],
  );

  useEffect(() => {
    register(item.id, cutout);
    return () => register(item.id, null);
  }, [item.id, cutout, register]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, item.width, item.height);
    ctx.drawImage(comparing ? item.source : cutout, 0, 0);
  }, [cutout, comparing, item]);

  const download = async () => {
    try {
      downloadBlob(await toPngBlob(cutout), `${item.name}-no-bg.png`);
    } catch {
      toast.error("Couldn't save the PNG");
    }
  };

  const hold = {
    onPointerDown: () => setComparing(true),
    onPointerUp: () => setComparing(false),
    onPointerLeave: () => setComparing(false),
    onPointerCancel: () => setComparing(false),
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === " " || e.key === "Enter") setComparing(true);
    },
    onKeyUp: () => setComparing(false),
  };

  return (
    <article className="flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[var(--mx-line)] text-left">
      <div className="relative flex aspect-square items-center justify-center p-3" style={backdropStyle(backdrop)}>
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open ${item.name} larger, to compare and zoom`}
          className="absolute inset-0 cursor-zoom-in focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-[var(--mx-accent)]"
        />
        <canvas
          ref={canvasRef}
          width={item.width}
          height={item.height}
          role="img"
          aria-label={comparing ? `${item.name}, original` : `${item.name}, background removed`}
          className="pointer-events-none max-h-full max-w-full object-contain"
        />
        {comparing && (
          <span className="absolute left-3 top-3 rounded-full bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">
            Original
          </span>
        )}
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${item.name}`}
          title="Remove"
          className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--mx-accent)]"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      <div className="flex flex-col gap-3 p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-2">
          <p className="truncate font-semibold" title={item.name}>{item.name}</p>
          <span className="text-xs text-[var(--mx-muted)] tabular-nums">{item.width}×{item.height}</span>
        </div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <label htmlFor={`strength-${item.id}`} className="text-sm font-semibold text-[var(--mx-muted)]">
              Strength
            </label>
            <span className="font-mono text-sm tabular-nums">{item.strength}</span>
          </div>
          <input
            id={`strength-${item.id}`}
            type="range"
            min={0}
            max={100}
            value={item.strength}
            onChange={(e) => onStrength(Number(e.target.value))}
            className="h-11 w-full cursor-pointer accent-[var(--mx-accent)]"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-primary min-h-[44px] whitespace-nowrap" onClick={download}>
            Download PNG
          </button>
          <button
            type="button"
            className="btn btn-outline min-h-[44px] whitespace-nowrap select-none touch-none"
            title="Hold to see the original"
            {...hold}
          >
            Compare
          </button>
        </div>
        <p className="-mt-1 text-xs text-[var(--mx-muted)]">Hold Compare to see the original, or click the image to look closer.</p>
      </div>
    </article>
  );
};

const ZOOMS = [1, 2, 4];

/** Big before/after view: drag the divider, zoom in to check the edges. */
const CompareModal = ({ item, cutout, backdrop, onBackdrop, onStrength, onClose }: {
  item: Item | null;
  cutout: HTMLCanvasElement | null;
  backdrop: Backdrop;
  onBackdrop: (b: Backdrop) => void;
  onStrength: (value: number) => void;
  onClose: () => void;
}) => {
  const beforeRef = useRef<HTMLCanvasElement>(null);
  const afterRef = useRef<HTMLCanvasElement>(null);
  const [split, setSplit] = useState(50); // % of the width showing the original
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    setSplit(50);
    setZoom(1);
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const draw = (c: HTMLCanvasElement | null, src: CanvasImageSource | null) => {
      const ctx = c?.getContext("2d");
      if (!c || !ctx || !src) return;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(src, 0, 0);
    };
    draw(beforeRef.current, item.source);
    draw(afterRef.current, cutout);
  }, [item, cutout]);

  const download = async () => {
    if (!item || !cutout) return;
    downloadBlob(await toPngBlob(cutout), `${item.name}-no-bg.png`);
  };

  return (
    <Modal title={item ? item.name : ""} visible={!!item} onClose={onClose} wide>
      {item && (
        <div className="mt-3 flex flex-col gap-3 text-left">
          <div className="max-h-[60vh] overflow-auto rounded-xl" style={backdropStyle(backdrop)}>
            <div
              className="relative mx-auto"
              style={{
                // 1× fits the whole picture in the box; 2× and 4× scroll.
                width: `min(${zoom * 100}%, calc(60vh * ${item.width / item.height} * ${zoom}))`,
                aspectRatio: `${item.width} / ${item.height}`,
              }}
            >
              <canvas ref={afterRef} width={item.width} height={item.height} className="absolute inset-0 h-full w-full" aria-hidden="true" />
              <canvas
                ref={beforeRef}
                width={item.width}
                height={item.height}
                className="absolute inset-0 h-full w-full"
                style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
                aria-hidden="true"
              />
              <div
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-[var(--mx-accent)]"
                style={{ left: `${split}%` }}
                aria-hidden="true"
              />
              <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">Original</span>
              <span className="absolute right-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">Result</span>
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="compare-split" className="text-sm font-semibold text-[var(--mx-muted)]">
              Original ← drag → Result
            </label>
            <input
              id="compare-split"
              type="range"
              min={0}
              max={100}
              value={split}
              onChange={(e) => setSplit(Number(e.target.value))}
              className="h-11 w-full cursor-pointer accent-[var(--mx-accent)]"
            />
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between">
              <label htmlFor="compare-strength" className="text-sm font-semibold text-[var(--mx-muted)]">Strength</label>
              <span className="font-mono text-sm tabular-nums">{item.strength}</span>
            </div>
            <input
              id="compare-strength"
              type="range"
              min={0}
              max={100}
              value={item.strength}
              onChange={(e) => onStrength(Number(e.target.value))}
              className="h-11 w-full cursor-pointer accent-[var(--mx-accent)]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex gap-1" role="group" aria-label="Zoom">
                {ZOOMS.map((z) => (
                  <button
                    key={z}
                    type="button"
                    aria-pressed={zoom === z}
                    onClick={() => setZoom(z)}
                    className={`btn btn-outline min-h-[44px] ${zoom === z ? "btn-accent" : ""}`}
                  >
                    {z}×
                  </button>
                ))}
              </div>
              <div className="flex gap-1" role="group" aria-label="Preview background">
                {BACKDROPS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={backdrop === b.id}
                    onClick={() => onBackdrop(b.id)}
                    className={`btn btn-outline min-h-[44px] ${backdrop === b.id ? "btn-accent" : ""}`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>
            <button type="button" className="btn btn-primary min-h-[44px]" onClick={download} disabled={!cutout}>
              Download PNG
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
};

export const RemoveBackground = () => {
  const [items, setItems] = useState<Item[]>([]);
  const [backdrop, setBackdrop] = useState<Backdrop>("checker");
  const [cutouts, setCutouts] = useState<Record<string, HTMLCanvasElement>>({});
  const [openId, setOpenId] = useState<string | null>(null);

  const register = useCallback((id: string, canvas: HTMLCanvasElement | null) => {
    setCutouts((prev) => {
      if (canvas) return prev[id] === canvas ? prev : { ...prev, [id]: canvas };
      if (!(id in prev)) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const addFiles = useCallback(async (files: File[]) => {
    if (!files.length) return;
    const loaded = await Promise.allSettled(files.map(loadImage));
    const ok = loaded.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const failed = loaded.length - ok.length;
    if (failed) toast.error(`Couldn't read ${failed} file${failed > 1 ? "s" : ""}. Try PNG, JPG or WebP.`);
    setItems((prev) => [...ok, ...prev]);
  }, []);

  // Paste images from anywhere on the page (works on mobile too).
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = imageFiles(e.clipboardData?.files);
      if (!files.length) return;
      e.preventDefault();
      addFiles(files);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [addFiles]);

  const setStrength = (id: string, strength: number) =>
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, strength } : it)));

  const downloadAll = async () => {
    for (const item of items) {
      const canvas = cutouts[item.id];
      if (!canvas) continue;
      downloadBlob(await toPngBlob(canvas), `${item.name}-no-bg.png`);
      await new Promise((r) => setTimeout(r, 250)); // browsers block rapid-fire downloads
    }
  };

  return (
    <Page
      name="Remove Background"
      description="Plain backgrounds out in one click. No AI, no uploads: it all runs in your browser."
      repo={`${githubBaseUrl}/pages/remove-background/remove-background.tsx`}
    >
      <div className="flex w-full max-w-5xl flex-col gap-6">
        <FilePicker onFiles={addFiles} big={items.length === 0} />

        {items.length === 0 && (
          <p className="text-sm text-[var(--mx-muted)]">
            Works best on product photos, studio shots and screenshots with a plain background. It erases the
            background color from the edges inward, so white parts inside the subject stay.
          </p>
        )}

        {items.length > 0 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Preview background">
                <span className="text-sm font-semibold text-[var(--mx-muted)]">Preview on</span>
                {BACKDROPS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    aria-pressed={backdrop === b.id}
                    onClick={() => setBackdrop(b.id)}
                    className={`btn btn-outline min-h-[44px] ${backdrop === b.id ? "btn-accent" : ""}`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {items.length > 1 && (
                  <button type="button" className="btn btn-primary min-h-[44px]" onClick={downloadAll}>
                    Download all ({items.length})
                  </button>
                )}
                <button type="button" className="btn btn-outline min-h-[44px]" onClick={() => setItems([])}>
                  Clear
                </button>
              </div>
            </div>

            <div className="grid gap-4 grid-cols-[repeat(auto-fill,minmax(min(100%,280px),1fr))]">
              {items.map((item) => (
                <ImageCard
                  key={item.id}
                  item={item}
                  backdrop={backdrop}
                  register={register}
                  onStrength={(v) => setStrength(item.id, v)}
                  onRemove={() => setItems((prev) => prev.filter((it) => it.id !== item.id))}
                  onOpen={() => setOpenId(item.id)}
                />
              ))}
            </div>
          </>
        )}
      </div>

      <CompareModal
        item={items.find((it) => it.id === openId) ?? null}
        cutout={openId ? cutouts[openId] ?? null : null}
        backdrop={backdrop}
        onBackdrop={setBackdrop}
        onStrength={(v) => openId && setStrength(openId, v)}
        onClose={() => setOpenId(null)}
      />
    </Page>
  );
};

import { applyPalette, GIFEncoder, quantize } from "gifenc";
import { drawFrame, EmojiOptions, frameDelay, getAnimation, ImageLayer, SIZE } from "./render";

const newCanvas = () => {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D is not available in this browser");
  return { canvas, ctx };
};

const toPng = (o: EmojiOptions, image: ImageLayer | null): Promise<Blob> => {
  const { canvas, ctx } = newCanvas();
  drawFrame(ctx, o, 0, 1, image);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("PNG export failed"))),
      "image/png",
    )
  );
};

const toGif = (
  o: EmojiOptions,
  image: ImageLayer | null,
  maxColors: number,
  step: number, // 2 = keep every other frame, each shown twice as long
): Blob => {
  const { ctx } = newCanvas();
  const anim = getAnimation(o.animation);
  const transparent = o.background === "none";
  const gif = GIFEncoder();

  for (let i = 0; i < anim.frames; i += step) {
    drawFrame(ctx, o, i, 1, image);
    const { data } = ctx.getImageData(0, 0, SIZE, SIZE);
    // GIF only has on/off transparency: pixels under 50% alpha become clear.
    const format = transparent ? "rgba4444" : "rgb565";
    const palette = quantize(data, maxColors, {
      format,
      oneBitAlpha: transparent,
    });
    const index = applyPalette(data, palette, format);
    const transparentIndex = transparent
      ? Math.max(0, palette.findIndex((c) => c[3] === 0))
      : 0;
    gif.writeFrame(index, SIZE, SIZE, {
      palette,
      delay: frameDelay(o) * step,
      transparent,
      transparentIndex,
      dispose: transparent ? 2 : 1, // clear between frames so they don't pile up
    });
  }
  gif.finish();
  return new Blob([gif.bytes()], { type: "image/gif" });
};

export const exportEmoji = async (
  o: EmojiOptions,
  image: ImageLayer | null,
  maxBytes: number,
): Promise<{ blob: Blob; ext: "png" | "gif" }> => {
  if (o.animation === "none") return { blob: await toPng(o, image), ext: "png" };

  // Photos make big GIFs. Until it fits Slack's limit, use fewer colors, then
  // fewer frames (only for animations with enough frames to spare).
  const canSkip = getAnimation(o.animation).frames >= 8;
  const tries: [number, number][] = [[128, 1], [64, 1], [32, 1]];
  if (canSkip) tries.push([32, 2], [16, 2]);
  else tries.push([16, 1]);

  let blob = toGif(o, image, ...tries[0]);
  for (const t of tries.slice(1)) {
    if (blob.size <= maxBytes) break;
    blob = toGif(o, image, ...t);
  }
  return { blob, ext: "gif" };
};

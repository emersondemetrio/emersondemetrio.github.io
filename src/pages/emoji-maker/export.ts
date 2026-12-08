import { applyPalette, GIFEncoder, quantize } from "gifenc";
import { drawFrame, EmojiOptions, frameDelay, getAnimation, SIZE } from "./render";

const newCanvas = () => {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D is not available in this browser");
  return { canvas, ctx };
};

const toPng = (o: EmojiOptions): Promise<Blob> => {
  const { canvas, ctx } = newCanvas();
  drawFrame(ctx, o, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("PNG export failed"))),
      "image/png",
    )
  );
};

const toGif = (o: EmojiOptions, maxColors: number): Blob => {
  const { ctx } = newCanvas();
  const anim = getAnimation(o.animation);
  const transparent = o.background === "none";
  const gif = GIFEncoder();

  for (let i = 0; i < anim.frames; i++) {
    drawFrame(ctx, o, i);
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
      delay: frameDelay(o),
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
  maxBytes: number,
): Promise<{ blob: Blob; ext: "png" | "gif" }> => {
  if (o.animation === "none") return { blob: await toPng(o), ext: "png" };

  // Fewer colors = smaller file. Step down until it fits Slack's limit.
  let blob = toGif(o, 128);
  for (const colors of [64, 32, 16]) {
    if (blob.size <= maxBytes) break;
    blob = toGif(o, colors);
  }
  return { blob, ext: "gif" };
};

// "Magic wand" background removal: no AI, no download.
//
// 1. Look at the pixels around the image's edge and find its most common color
//    (the background, for product photos, screenshots, studio shots...).
// 2. Flood fill from the edges: every pixel connected to the edge whose color
//    is close enough to that background color becomes transparent.
// 3. Soften the cut by a pixel so edges don't look jagged.
//
// Because it only spreads from the edges, a white logo inside a white-backed
// photo stays: only background that touches the border is removed.

/** 0-100. Higher removes colors further from the background color. */
export const WAND_DEFAULT_STRENGTH = 30;

const MAX_DISTANCE = Math.sqrt(3 * 255 * 255); // black to white

/** Most common edge color, using 4-bit buckets to group near-identical shades. */
const edgeColor = (d: Uint8ClampedArray, w: number, h: number) => {
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  const add = (i: number) => {
    const p = i * 4;
    if (d[p + 3] < 128) return; // already transparent
    const key = ((d[p] >> 4) << 8) | ((d[p + 1] >> 4) << 4) | (d[p + 2] >> 4);
    const s = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    s.n++;
    s.r += d[p];
    s.g += d[p + 1];
    s.b += d[p + 2];
    buckets.set(key, s);
  };
  for (let x = 0; x < w; x++) {
    add(x);
    add((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    add(y * w);
    add(y * w + w - 1);
  }
  let best: { n: number; r: number; g: number; b: number } | null = null;
  for (const s of buckets.values()) if (!best || s.n > best.n) best = s;
  return best ? [best.r / best.n, best.g / best.n, best.b / best.n] : null;
};

/**
 * Returns a copy of the picture with its edge-connected background removed.
 * `strength` is 0-100.
 */
export const removeSolidBackground = (
  source: CanvasImageSource,
  w: number,
  h: number,
  strength: number,
): HTMLCanvasElement => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(source, 0, 0, w, h);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;

  const bg = edgeColor(d, w, h);
  if (!bg) return canvas; // edges are already transparent: nothing to do

  // 0-100 -> up to 40% of the black-to-white distance.
  const tolerance = (strength / 100) * MAX_DISTANCE * 0.4;
  const distance = (i: number) => {
    const p = i * 4;
    const dr = d[p] - bg[0], dg = d[p + 1] - bg[1], db = d[p + 2] - bg[2];
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };
  const isBackground = (i: number) => d[i * 4 + 3] < 128 || distance(i) <= tolerance;

  // Flood fill from every edge pixel (iterative, so big images can't overflow the stack).
  const removed = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0, tail = 0;
  const seed = (i: number) => {
    if (!removed[i] && isBackground(i)) {
      removed[i] = 1;
      queue[tail++] = i;
    }
  };
  for (let x = 0; x < w; x++) {
    seed(x);
    seed((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    seed(y * w);
    seed(y * w + w - 1);
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % w;
    if (x > 0) seed(i - 1);
    if (x < w - 1) seed(i + 1);
    if (i >= w) seed(i - w);
    if (i < w * (h - 1)) seed(i + w);
  }

  // Soft edge: each kept pixel's alpha is scaled by how many of its 8
  // neighbors were kept too, so the outline is anti-aliased.
  const out = new Uint8ClampedArray(d);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (removed[i]) {
        out[i * 4 + 3] = 0;
        continue;
      }
      let kept = 0, total = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          total++;
          if (!removed[ny * w + nx]) kept++;
        }
      }
      if (kept < total) out[i * 4 + 3] = Math.round(d[i * 4 + 3] * (0.35 + 0.65 * (kept / total)));
    }
  }
  ctx.putImageData(new ImageData(out, w, h), 0, 0);
  return canvas;
};

/**
 * Crops away the fully transparent border around the subject, so a cutout
 * fills its frame instead of floating in the original photo's empty space.
 * `padding` keeps a little room (in pixels) for soft edges.
 */
export const cropToContent = (canvas: HTMLCanvasElement, padding = 2): HTMLCanvasElement => {
  const { width: w, height: h } = canvas;
  const d = canvas.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, w, h).data;
  let top = h, left = w, right = -1, bottom = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (d[(y * w + x) * 4 + 3] > 16) {
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right < 0) return canvas; // nothing left: keep as is
  left = Math.max(0, left - padding);
  top = Math.max(0, top - padding);
  right = Math.min(w - 1, right + padding);
  bottom = Math.min(h - 1, bottom + padding);
  const out = document.createElement("canvas");
  out.width = right - left + 1;
  out.height = bottom - top + 1;
  out.getContext("2d")!.drawImage(canvas, left, top, out.width, out.height, 0, 0, out.width, out.height);
  return out;
};

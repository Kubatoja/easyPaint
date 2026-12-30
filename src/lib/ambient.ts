import type { PaintDoc } from '../types';
import { createCanvas, get2d } from './assets';
import { renderDoc } from './render';

/** Resolution of the color grid; everything finer gets blurred away anyway. */
const GRID = { w: 64, h: 40 };

const DESK = [38, 38, 40];
/** Strongest tint in color levels, so even vivid images stay a quiet backdrop. */
const MAX_TINT = 20;

/** RGB values of the grid as floats: 8 bits would show bands in dark gradients. */
export type ColorGrid = Float32Array;

export function plainDesk(): ColorGrid {
  return new Float32Array(GRID.w * GRID.h * 3).map((_, i) => DESK[i % 3]);
}

/** Dark, heavily blurred version of the colors on the canvas. */
export function computeAmbient(doc: PaintDoc): ColorGrid {
  const canvas = createCanvas(GRID.w, GRID.h);
  const ctx = get2d(canvas, { willReadFrequently: true });
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(GRID.w / doc.w, GRID.h / doc.h);
  renderDoc(ctx, doc);
  const { data } = ctx.getImageData(0, 0, GRID.w, GRID.h);

  // Blur the raw colors with alpha as weight, so transparent parts do not add black.
  let rgba: Float32Array = new Float32Array(data.length);
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3] / 255;
    for (let c = 0; c < 3; c++) rgba[i + c] = data[i + c] * alpha;
    rgba[i + 3] = alpha;
  }
  for (let pass = 0; pass < 3; pass++) rgba = blurAxis(blurAxis(rgba, 1, 0, 11), 0, 1, 8);

  const grid = plainDesk();
  for (let i = 0, o = 0; i < rgba.length; i += 4, o += 3) {
    const alpha = rgba[i + 3];
    if (alpha < 0.01) continue;
    const [r, g, b] = [rgba[i] / alpha, rgba[i + 1] / alpha, rgba[i + 2] / alpha];
    const light = 0.3 * r + 0.59 * g + 0.11 * b;
    const chroma = Math.hypot(r - light, g - light, b - light);
    // Averages are mostly grey: lift weak tints, hold back strong ones.
    const gain = chroma ? (MAX_TINT * (1 - Math.exp(-chroma / 20))) / chroma : 0;
    const lift = (light / 255 - 0.5) * 8;
    grid[o] += ((r - light) * gain + lift) * alpha;
    grid[o + 1] += ((g - light) * gain + lift) * alpha;
    grid[o + 2] += ((b - light) * gain + lift) * alpha;
  }
  return grid;
}

function blurAxis(source: Float32Array, dx: number, dy: number, radius: number) {
  const { w, h } = GRID;
  const result = new Float32Array(source.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let k = -radius; k <= radius; k++) {
        const sx = Math.min(w - 1, Math.max(0, x + k * dx));
        const sy = Math.min(h - 1, Math.max(0, y + k * dy));
        for (let c = 0; c < 4; c++) {
          result[(y * w + x) * 4 + c] += source[(sy * w + sx) * 4 + c] / (radius * 2 + 1);
        }
      }
    }
  }
  return result;
}

/**
 * Paints the grid over the whole canvas, which has to match the screen 1:1.
 * Dark gradients need dithering against banding, and dither only stays invisible
 * at the size of a single pixel: stretched by CSS it turns into visible grain.
 */
export function paintAmbient(ctx: CanvasRenderingContext2D, grid: ColorGrid) {
  const { width, height } = ctx.canvas;
  const image = ctx.createImageData(width, height);
  const { data } = image;
  const row = new Float32Array(GRID.w * 3);
  const stride = GRID.w * 3;

  for (let y = 0; y < height; y++) {
    const gy = (y / Math.max(1, height - 1)) * (GRID.h - 1);
    const y0 = Math.min(GRID.h - 2, Math.floor(gy));
    const fy = gy - y0;
    for (let i = 0; i < stride; i++) {
      const top = grid[y0 * stride + i];
      row[i] = top + (grid[(y0 + 1) * stride + i] - top) * fy;
    }
    for (let x = 0, o = y * width * 4; x < width; x++, o += 4) {
      const gx = (x / Math.max(1, width - 1)) * (GRID.w - 1);
      const x0 = Math.min(GRID.w - 2, Math.floor(gx));
      const fx = gx - x0;
      const a = x0 * 3;
      const noise = ditherAt(x, y);
      // Canvas data rounds to the nearest level, so +-0.5 is exactly one step.
      data[o] = row[a] + (row[a + 3] - row[a]) * fx + noise;
      data[o + 1] = row[a + 1] + (row[a + 4] - row[a + 1]) * fx + noise;
      data[o + 2] = row[a + 2] + (row[a + 5] - row[a + 2]) * fx + noise;
      data[o + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
}

/** Interleaved gradient noise: even, fixed in place and without clumps, unlike random(). */
function ditherAt(x: number, y: number) {
  const inner = 0.06711056 * x + 0.00583715 * y;
  const value = 52.9829189 * (inner - Math.floor(inner));
  return value - Math.floor(value) - 0.5;
}

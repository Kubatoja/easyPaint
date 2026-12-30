import type { Rect } from '../types';
import { createCanvas, get2d } from './assets';
import { hexToRgb } from './color';

// Low on purpose: app screenshots are full of nearly identical light greys.
const TOLERANCE = 8;

/** Scanline flood fill. Returns the filled region as its own bitmap. */
export function floodFill(source: HTMLCanvasElement, startX: number, startY: number, color: string) {
  const { width, height } = source;
  const data = get2d(source).getImageData(0, 0, width, height).data;
  const filled = new Uint8Array(width * height);
  const origin = (startY * width + startX) * 4;
  const target = [data[origin], data[origin + 1], data[origin + 2], data[origin + 3]];

  function matches(index: number) {
    if (filled[index]) return false;
    const p = index * 4;
    return (
      Math.abs(data[p] - target[0]) <= TOLERANCE &&
      Math.abs(data[p + 1] - target[1]) <= TOLERANCE &&
      Math.abs(data[p + 2] - target[2]) <= TOLERANCE &&
      Math.abs(data[p + 3] - target[3]) <= TOLERANCE
    );
  }

  let left = startX;
  let right = startX;
  let top = startY;
  let bottom = startY;
  const stack = [startY * width + startX];

  while (stack.length) {
    const seed = stack.pop() as number;
    if (!matches(seed)) continue;
    const y = Math.floor(seed / width);
    const row = y * width;
    let x1 = seed - row;
    let x2 = x1;
    while (x1 > 0 && matches(row + x1 - 1)) x1--;
    while (x2 < width - 1 && matches(row + x2 + 1)) x2++;
    filled.fill(1, row + x1, row + x2 + 1);
    left = Math.min(left, x1);
    right = Math.max(right, x2);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    for (const next of [row - width, row + width]) {
      if (next < 0 || next >= width * height) continue;
      let inSpan = false;
      for (let x = x1; x <= x2; x++) {
        const hit = matches(next + x);
        if (hit && !inSpan) stack.push(next + x);
        inSpan = hit;
      }
    }
  }

  // One soft pixel around the region hides the fringe of antialiased outlines.
  left = Math.max(0, left - 1);
  top = Math.max(0, top - 1);
  right = Math.min(width - 1, right + 1);
  bottom = Math.min(height - 1, bottom + 1);
  const region: Rect = { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
  const canvas = createCanvas(region.w, region.h);
  const ctx = get2d(canvas);
  const image = ctx.createImageData(region.w, region.h);
  const [r, g, b] = hexToRgb(color);

  for (let y = top; y <= bottom; y++) {
    for (let x = left; x <= right; x++) {
      const i = y * width + x;
      const isEdge =
        !filled[i] &&
        ((x > 0 && filled[i - 1]) ||
          (x < width - 1 && filled[i + 1]) ||
          (y > 0 && filled[i - width]) ||
          (y < height - 1 && filled[i + width]));
      if (!filled[i] && !isEdge) continue;
      const o = ((y - top) * region.w + (x - left)) * 4;
      image.data[o] = r;
      image.data[o + 1] = g;
      image.data[o + 2] = b;
      image.data[o + 3] = isEdge ? 130 : 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return { canvas, region };
}

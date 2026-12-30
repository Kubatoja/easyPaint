import type { HandleId, PaintElement, Point, Points, Rect } from '../types';

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function rectFromPoints(a: Point, b: Point): Rect {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    w: Math.abs(a.x - b.x),
    h: Math.abs(a.y - b.y),
  };
}

export function rectContains(rect: Rect, p: Point, pad = 0) {
  return (
    p.x >= rect.x - pad && p.x <= rect.x + rect.w + pad && p.y >= rect.y - pad && p.y <= rect.y + rect.h + pad
  );
}

export function rectInside(inner: Rect, outer: Rect, tolerance = 0.5) {
  return (
    inner.x >= outer.x - tolerance &&
    inner.y >= outer.y - tolerance &&
    inner.x + inner.w <= outer.x + outer.w + tolerance &&
    inner.y + inner.h <= outer.y + outer.h + tolerance
  );
}

export function rectsIntersect(a: Rect, b: Rect) {
  return a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
}

export function intersectRects(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const h = Math.min(a.y + a.h, b.y + b.h) - y;
  return w > 0 && h > 0 ? { x, y, w, h } : null;
}

export function unionRects(rects: Rect[]): Rect | null {
  if (!rects.length) return null;
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const r of rects) {
    left = Math.min(left, r.x);
    top = Math.min(top, r.y);
    right = Math.max(right, r.x + r.w);
    bottom = Math.max(bottom, r.y + r.h);
  }
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export function roundRect(rect: Rect): Rect {
  const x = Math.round(rect.x);
  const y = Math.round(rect.y);
  return { x, y, w: Math.round(rect.x + rect.w) - x, h: Math.round(rect.y + rect.h) - y };
}

export function pointsBounds(points: Points, pad: number): Rect {
  let left = Infinity;
  let top = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (let i = 0; i < points.length; i += 2) {
    left = Math.min(left, points[i]);
    right = Math.max(right, points[i]);
    top = Math.min(top, points[i + 1]);
    bottom = Math.max(bottom, points[i + 1]);
  }
  return { x: left - pad, y: top - pad, w: right - left + pad * 2, h: bottom - top + pad * 2 };
}

export function translatePoints(points: Points, dx: number, dy: number): Points {
  return points.map(function shift(value, i) {
    return value + (i % 2 ? dy : dx);
  });
}

export function rectGap(a: Rect, b: Rect) {
  const dx = Math.max(0, a.x - (b.x + b.w), b.x - (a.x + a.w));
  const dy = Math.max(0, a.y - (b.y + b.h), b.y - (a.y + a.h));
  return Math.hypot(dx, dy);
}

/** Shift-drag for lines: snap the endpoint to 45 degree steps around the origin. */
export function snapAngle(origin: Point, p: Point): Point {
  const angle = Math.round(Math.atan2(p.y - origin.y, p.x - origin.x) / (Math.PI / 4)) * (Math.PI / 4);
  const length = Math.hypot(p.x - origin.x, p.y - origin.y);
  return { x: origin.x + Math.cos(angle) * length, y: origin.y + Math.sin(angle) * length };
}

interface ResizeOptions {
  keepRatio?: boolean;
  fromCenter?: boolean;
  min?: number;
}

export function resizeRect(start: Rect, handle: HandleId, dx: number, dy: number, options: ResizeOptions = {}): Rect {
  const min = options.min ?? 1;
  const hx = handle.includes('w') ? -1 : handle.includes('e') ? 1 : 0;
  const hy = handle.includes('n') ? -1 : handle.includes('s') ? 1 : 0;
  const gain = options.fromCenter ? 2 : 1;
  let w = hx ? Math.max(min, start.w + hx * dx * gain) : start.w;
  let h = hy ? Math.max(min, start.h + hy * dy * gain) : start.h;

  if (options.keepRatio && start.w > 0 && start.h > 0) {
    const s = hx && hy ? Math.max(w / start.w, h / start.h) : hx ? w / start.w : h / start.h;
    w = start.w * s;
    h = start.h * s;
  }

  function place(origin: number, size: number, next: number, side: number) {
    if (options.fromCenter || side === 0) return origin + size / 2 - next / 2;
    return side === -1 ? origin + size - next : origin;
  }

  return { x: place(start.x, start.w, w, hx), y: place(start.y, start.h, h, hy), w, h };
}

export function lineEndpoints(el: Rect & { flipX?: boolean; flipY?: boolean }): [Point, Point] {
  return [
    { x: el.flipX ? el.x + el.w : el.x, y: el.flipY ? el.y + el.h : el.y },
    { x: el.flipX ? el.x : el.x + el.w, y: el.flipY ? el.y : el.y + el.h },
  ];
}

export function isLine(el: PaintElement) {
  return el.type === 'shape' && (el.shape === 'line' || el.shape === 'arrow');
}

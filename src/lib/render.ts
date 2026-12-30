import type { EraseOp, PaintDoc, PaintElement, Point, Points, Rect, ShapeElement, Stroke, TextElement } from '../types';
import { createCanvas, get2d, getAsset } from './assets';
import { contrastPlate } from './color';
import { isLine, rectContains } from './geometry';
import { buildShape, type ShapePath } from './shapes';
import { fontString, LINE_HEIGHT, PAD_X, PAD_Y } from './text';

/** Eraser stroke still being drawn, in document coordinates. */
export interface LiveErase {
  points: Points;
  size: number;
  ids: Set<string>;
}

interface RenderOptions {
  skipId?: string | null;
  liveErase?: LiveErase | null;
  background?: boolean;
}

// Elements are immutable, so paths can be cached against the object itself.
const strokePaths = new WeakMap<Points, Path2D>();
const shapePaths = new WeakMap<ShapeElement, ShapePath>();

export function strokePath(points: Points): Path2D {
  const cached = strokePaths.get(points);
  if (cached) return cached;
  const path = new Path2D();
  path.moveTo(points[0], points[1]);
  if (points.length === 2) {
    path.lineTo(points[0] + 0.01, points[1]);
  } else {
    // Quadratic curves through midpoints turn raw samples into a smooth line.
    for (let i = 2; i < points.length - 2; i += 2) {
      const midX = (points[i] + points[i + 2]) / 2;
      const midY = (points[i + 1] + points[i + 3]) / 2;
      path.quadraticCurveTo(points[i], points[i + 1], midX, midY);
    }
    path.lineTo(points[points.length - 2], points[points.length - 1]);
  }
  strokePaths.set(points, path);
  return path;
}

function shapePath(el: ShapeElement) {
  let path = shapePaths.get(el);
  if (!path) {
    path = buildShape(el);
    shapePaths.set(el, path);
  }
  return path;
}

export function paintStroke(ctx: CanvasRenderingContext2D, stroke: Pick<Stroke, 'points' | 'size' | 'color'>) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = stroke.size;
  ctx.strokeStyle = stroke.color;
  ctx.stroke(strokePath(stroke.points));
}

function paintClipped(ctx: CanvasRenderingContext2D, stroke: Stroke) {
  if (!stroke.clip) {
    paintStroke(ctx, stroke);
    return;
  }
  const { x, y, w, h } = stroke.clip;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  paintStroke(ctx, stroke);
  ctx.restore();
}

function resolveFill(el: ShapeElement) {
  if (!el.fill || isLine(el)) return null;
  if (el.fill === 'tint') return el.color + '38';
  return el.fill === 'solid' ? el.color : el.fill;
}

function paintShape(ctx: CanvasRenderingContext2D, el: ShapeElement) {
  const { outline, head } = shapePath(el);
  const fill = resolveFill(el);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill(outline);
  }
  ctx.strokeStyle = el.color;
  ctx.lineWidth = el.strokeWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = el.shape === 'rect' ? 'miter' : 'round';
  ctx.stroke(outline);
  if (head) {
    ctx.fillStyle = el.color;
    ctx.fill(head);
    ctx.lineWidth = Math.min(el.strokeWidth, 3) * 0.6;
    ctx.stroke(head);
  }
}

function paintText(ctx: CanvasRenderingContext2D, el: TextElement) {
  if (el.background) {
    ctx.fillStyle = contrastPlate(el.color);
    ctx.beginPath();
    ctx.roundRect(el.x, el.y, el.w, el.h, el.fontSize * 0.22);
    ctx.fill();
  }
  ctx.font = fontString(el);
  ctx.fillStyle = el.color;
  ctx.textBaseline = 'alphabetic';
  const metrics = ctx.measureText('x');
  const ascent = metrics.fontBoundingBoxAscent;
  const lineHeight = el.fontSize * LINE_HEIGHT;
  // Same math as a CSS line box, so nothing jumps when editing ends.
  const baseline = (lineHeight - (ascent + metrics.fontBoundingBoxDescent)) / 2 + ascent;
  el.text.split('\n').forEach(function paintLine(line, i) {
    ctx.fillText(line, el.x + el.fontSize * PAD_X, el.y + el.fontSize * PAD_Y + baseline + i * lineHeight);
  });
}

function paintElement(ctx: CanvasRenderingContext2D, el: PaintElement) {
  switch (el.type) {
    case 'image': {
      const asset = getAsset(el.assetId);
      if (asset) ctx.drawImage(asset.canvas, el.x, el.y, el.w, el.h);
      break;
    }
    case 'drawing':
      ctx.save();
      ctx.translate(el.x, el.y);
      ctx.scale(el.w / el.refW, el.h / el.refH);
      for (const stroke of el.strokes) paintClipped(ctx, stroke);
      ctx.restore();
      break;
    case 'shape':
      paintShape(ctx, el);
      break;
    case 'text':
      paintText(ctx, el);
      break;
  }
}

function applyErase(ctx: CanvasRenderingContext2D, el: PaintElement, op: EraseOp) {
  ctx.save();
  ctx.translate(el.x, el.y);
  ctx.scale(el.w / (op.refW || 1), el.h / (op.refH || 1));
  if (op.kind === 'rect') {
    ctx.fillStyle = '#000';
    ctx.fillRect(op.x, op.y, op.w, op.h);
  } else {
    paintStroke(ctx, { points: op.points, size: op.size, color: '#000' });
  }
  ctx.restore();
}

let scratch: HTMLCanvasElement | null = null;

export function renderElement(ctx: CanvasRenderingContext2D, el: PaintElement, liveErase?: LiveErase | null) {
  const live = liveErase?.ids.has(el.id) ? liveErase : null;
  const needsGroup = !!el.erase?.length || !!live || (el.opacity < 1 && el.type !== 'image');

  if (!needsGroup) {
    ctx.save();
    ctx.globalAlpha = el.opacity;
    paintElement(ctx, el);
    ctx.restore();
    return;
  }

  // Holes and group opacity need the element composed on its own first.
  const { width, height } = ctx.canvas;
  scratch ??= createCanvas(width, height);
  if (scratch.width !== width || scratch.height !== height) {
    scratch.width = width;
    scratch.height = height;
  }
  const layer = get2d(scratch);
  layer.setTransform(1, 0, 0, 1, 0, 0);
  layer.globalCompositeOperation = 'source-over';
  layer.clearRect(0, 0, width, height);
  layer.imageSmoothingEnabled = ctx.imageSmoothingEnabled;
  layer.imageSmoothingQuality = 'high';
  layer.setTransform(ctx.getTransform());
  paintElement(layer, el);
  layer.globalCompositeOperation = 'destination-out';
  for (const op of el.erase ?? []) applyErase(layer, el, op);
  if (live) paintStroke(layer, { points: live.points, size: live.size, color: '#000' });

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = el.opacity;
  ctx.drawImage(scratch, 0, 0);
  ctx.restore();
}

export function renderDoc(ctx: CanvasRenderingContext2D, doc: PaintDoc, options: RenderOptions = {}) {
  if (options.background !== false && doc.background.visible) {
    ctx.fillStyle = doc.background.color;
    ctx.fillRect(0, 0, doc.w, doc.h);
  }
  for (const el of doc.elements) {
    if (!el.hidden && el.id !== options.skipId) renderElement(ctx, el, options.liveErase);
  }
}

/** Renders a region of the document 1:1 to a new canvas. */
export function rasterize(doc: PaintDoc, region: Rect, options: RenderOptions = {}) {
  const canvas = createCanvas(region.w, region.h);
  const ctx = get2d(canvas, { willReadFrequently: false });
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(-region.x, -region.y);
  ctx.beginPath();
  ctx.rect(0, 0, doc.w, doc.h);
  ctx.clip();
  renderDoc(ctx, doc, options);
  return canvas;
}

export function rasterizeElements(elements: PaintElement[], region: Rect) {
  const canvas = createCanvas(region.w, region.h);
  const ctx = get2d(canvas);
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(-region.x, -region.y);
  for (const el of elements) renderElement(ctx, el);
  return canvas;
}

const hitCtx = get2d(createCanvas(1, 1));

/**
 * `interior` also counts the inside of unfilled shapes (used by the bucket);
 * normally only their outline can be grabbed, so what is below stays reachable.
 */
export function hitElement(el: PaintElement, p: Point, tolerance: number, interior = false): boolean {
  if (!rectContains(el, p, tolerance + 1)) return false;
  hitCtx.setTransform(1, 0, 0, 1, 0, 0);
  hitCtx.lineCap = 'round';
  hitCtx.lineJoin = 'round';

  if (el.type === 'drawing') {
    const sx = el.w / el.refW || 1;
    const sy = el.h / el.refH || 1;
    const x = (p.x - el.x) / sx;
    const y = (p.y - el.y) / sy;
    return el.strokes.some(function hitsStroke(stroke) {
      if (stroke.clip && !rectContains(stroke.clip, { x, y }, tolerance)) return false;
      hitCtx.lineWidth = stroke.size + (tolerance * 2) / Math.min(sx, sy);
      return hitCtx.isPointInStroke(strokePath(stroke.points), x, y);
    });
  }
  if (el.type === 'shape') {
    const { outline, head } = shapePath(el);
    hitCtx.lineWidth = el.strokeWidth + tolerance * 2;
    if (hitCtx.isPointInStroke(outline, p.x, p.y)) return true;
    if (head) return hitCtx.isPointInPath(head, p.x, p.y);
    return (interior || !!el.fill) && !isLine(el) && hitCtx.isPointInPath(outline, p.x, p.y);
  }
  return rectContains(el, p);
}

export function hitTest(doc: PaintDoc, p: Point, tolerance: number, includeLocked = false): PaintElement | null {
  for (let i = doc.elements.length - 1; i >= 0; i--) {
    const el = doc.elements[i];
    if (el.hidden || (el.locked && !includeLocked)) continue;
    if (hitElement(el, p, tolerance)) return el;
  }
  return null;
}

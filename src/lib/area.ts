import type { EraseOp, PaintDoc, PaintElement, Rect } from '../types';
import { addCanvasAsset, createCanvas, createId, get2d } from './assets';
import { rectInside, rectsIntersect } from './geometry';
import { rasterizeElements, renderElement } from './render';

function punchHole(el: PaintElement, area: Rect): PaintElement {
  const op: EraseOp = {
    kind: 'rect',
    x: area.x - el.x,
    y: area.y - el.y,
    w: area.w,
    h: area.h,
    refW: el.w,
    refH: el.h,
  };
  return { ...el, erase: [...(el.erase ?? []), op] };
}

/** Removes everything inside the area; elements sticking out only get a hole. */
export function clearArea(doc: PaintDoc, area: Rect): PaintDoc {
  const everything = rectInside({ x: 0, y: 0, w: doc.w, h: doc.h }, area);
  if (everything) return { ...doc, elements: doc.elements.filter((el) => el.hidden) };

  const elements: PaintElement[] = [];
  for (const el of doc.elements) {
    if (el.hidden || el.locked || !rectsIntersect(el, area)) elements.push(el);
    else if (!rectInside(el, area)) elements.push(punchHole(el, area));
  }
  return { ...doc, elements };
}

/**
 * Turns an area selection into movable elements: whatever fits inside stays
 * editable, whatever is cut by the edge becomes a bitmap clipped to the area.
 */
export function liftArea(doc: PaintDoc, area: Rect): { doc: PaintDoc; ids: string[] } {
  const elements: PaintElement[] = [];
  const ids: string[] = [];
  let run: PaintElement[] = [];
  let runEnd = 0;

  // Neighbouring cut elements share one bitmap. A run ends at the first whole
  // element, so the bitmap never covers something that used to be on top of it.
  function flushRun() {
    if (!run.length) return;
    const canvas = rasterizeElements(run, area);
    run = [];
    if (!hasPixels(canvas)) return;
    const id = createId();
    const asset = addCanvasAsset(canvas);
    elements.splice(runEnd, 0, { id, type: 'image', assetId: asset.id, opacity: 1, ...area });
    ids.push(id);
  }

  for (const el of doc.elements) {
    if (el.hidden || el.locked || !rectsIntersect(el, area)) {
      elements.push(el);
    } else if (rectInside(el, area)) {
      flushRun();
      elements.push(el);
      ids.push(el.id);
    } else {
      run.push(el);
      elements.push(punchHole(el, area));
      runEnd = elements.length;
    }
  }
  flushRun();
  return { doc: ids.length ? { ...doc, elements } : doc, ids };
}

export function hasPixels(canvas: HTMLCanvasElement) {
  // A reduced copy is enough to tell whether anything is left.
  const scale = Math.min(1, 256 / Math.max(canvas.width, canvas.height));
  const small = createCanvas(Math.ceil(canvas.width * scale), Math.ceil(canvas.height * scale));
  const ctx = get2d(small);
  ctx.drawImage(canvas, 0, 0, small.width, small.height);
  const { data } = ctx.getImageData(0, 0, small.width, small.height);
  for (let i = 3; i < data.length; i += 4) if (data[i] > 6) return true;
  return false;
}

/** True when the eraser has removed every visible pixel of the element. */
export function isErased(el: PaintElement) {
  if (!el.erase?.length) return false;
  const scale = Math.min(1, 512 / Math.max(el.w, el.h, 1));
  const canvas = createCanvas(Math.ceil(el.w * scale), Math.ceil(el.h * scale));
  const ctx = get2d(canvas);
  ctx.scale(scale, scale);
  ctx.translate(-el.x, -el.y);
  renderElement(ctx, { ...el, opacity: 1 });
  return !hasPixels(canvas);
}

import { clearArea } from './area';
import { canvasToBlob, createCanvas, get2d } from './assets';
import { rectContains, unionRects } from './geometry';
import {
  cloneElements,
  createText,
  finishText,
  insertImages,
  makeSignature,
  renderSelection,
} from '../store/actions';
import { addElements, getState, selectedElements, setState, showToast, update } from '../store/editor';
import type { PaintElement, Point } from '../types';

/**
 * The system clipboard only carries a flat PNG. To paste our own elements back
 * as editable ones, we remember what we copied and recognize the picture.
 */
let ownCopy: { w: number; h: number; signature: Uint8ClampedArray; elements: PaintElement[] } | null = null;

async function writePng(canvas: HTMLCanvasElement) {
  if (!navigator.clipboard?.write) {
    showToast('The clipboard only works on https or localhost');
    return false;
  }
  try {
    // Safari insists on getting a promise, not an already awaited blob.
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': canvasToBlob(canvas) })]);
    return true;
  } catch {
    showToast('The browser blocked the clipboard. Click the canvas and try again');
    return false;
  }
}

async function copyToClipboard() {
  finishText();
  const { area } = getState();
  const elements = area ? [] : selectedElements();
  const canvas = renderSelection();
  const ok = await writePng(canvas);
  if (ok) {
    ownCopy = elements.length
      ? { w: canvas.width, h: canvas.height, signature: makeSignature(canvas), elements }
      : null;
  }
  return ok;
}

export async function copy() {
  const whole = !getState().area && !getState().selection.length;
  if (await copyToClipboard()) showToast(whole ? 'Whole canvas copied' : 'Copied');
}

export async function cut() {
  finishText();
  const { area, selection, doc } = getState();
  if (!(await copyToClipboard())) return;
  if (selection.length && !area) {
    update((d) => ({ ...d, elements: d.elements.filter((el) => !selection.includes(el.id)) }));
  } else {
    update((d) => clearArea(d, area ?? { x: 0, y: 0, w: doc.w, h: doc.h }));
  }
  setState({ area: null, selection: [] });
  showToast(area || selection.length ? 'Cut' : 'Whole canvas cut');
}

async function matchesOwnCopy(blob: Blob) {
  if (!ownCopy) return false;
  const bitmap = await createImageBitmap(blob).catch(() => null);
  if (!bitmap || bitmap.width !== ownCopy.w || bitmap.height !== ownCopy.h) return false;
  const canvas = createCanvas(bitmap.width, bitmap.height);
  get2d(canvas).drawImage(bitmap, 0, 0);
  const signature = makeSignature(canvas);
  let difference = 0;
  for (let i = 0; i < signature.length; i++) difference += Math.abs(signature[i] - ownCopy.signature[i]);
  return difference / signature.length < 3;
}

function pasteOwnCopy(at?: Point) {
  if (!ownCopy) return;
  finishText();
  const { doc } = getState();
  const bounds = unionRects(ownCopy.elements);
  if (!bounds) return;
  let dx = 0;
  let dy = 0;
  if (at) {
    dx = Math.round(at.x - bounds.x - bounds.w / 2);
    dy = Math.round(at.y - bounds.y - bounds.h / 2);
  } else {
    // Step aside while something already sits in exactly the same place.
    const step = 16 * doc.scale;
    const isTaken = (d: number) =>
      doc.elements.some((el) => ownCopy?.elements.some((own) => own.x + d === el.x && own.y + d === el.y));
    while (isTaken(dx)) dx += step;
    dy = dx;
  }
  const copies = cloneElements(ownCopy.elements, dx, dy);
  addElements(...copies);
  setState({ selection: copies.map((el) => el.id), area: null, tool: 'select' });
}

async function pasteBlobs(blobs: Blob[], at?: Point) {
  if (blobs.length === 1 && (await matchesOwnCopy(blobs[0]))) pasteOwnCopy(at);
  else await insertImages(blobs, at);
}

function pasteText(text: string, at?: Point) {
  const { doc } = getState();
  createText(at ?? { x: doc.w * 0.1, y: doc.h * 0.15 }, text.replace(/\r\n?/g, '\n').trimEnd());
  finishText();
}

export function handlePasteEvent(e: ClipboardEvent) {
  const target = e.target as HTMLElement;
  if (target.closest?.('input, textarea')) return;
  const data = e.clipboardData;
  if (!data) return;
  const images = [...data.files].filter((file) => file.type.startsWith('image/'));
  const text = data.getData('text/plain');
  if (!images.length && !text) return;
  e.preventDefault();
  if (images.length) void pasteBlobs(images);
  else pasteText(text);
}

/** Paste from the context menu; the browser may ask for permission first. */
export async function pasteFromMenu(at: Point) {
  const { doc } = getState();
  const point = rectContains({ x: 0, y: 0, w: doc.w, h: doc.h }, at) ? at : undefined;
  try {
    const items = await navigator.clipboard.read();
    const blobs: Blob[] = [];
    for (const item of items) {
      const type = item.types.find((t) => t.startsWith('image/'));
      if (type) blobs.push(await item.getType(type));
    }
    if (blobs.length) {
      await pasteBlobs(blobs, point);
      return;
    }
    const text = await navigator.clipboard.readText();
    if (text) pasteText(text, point);
    else showToast('There is no image or text in the clipboard');
  } catch {
    showToast('The browser denied access to the clipboard. Use the keyboard shortcut instead');
  }
}

import { addBlobAsset, addCanvasAsset, canvasToBlob, createCanvas, createId, get2d } from '../lib/assets';
import { clearArea, isErased } from '../lib/area';
import { floodFill } from '../lib/floodfill';
import { intersectRects, isLine, roundRect, unionRects } from '../lib/geometry';
import { hitElement, rasterize, rasterizeElements, type LiveErase } from '../lib/render';
import { patchText } from '../lib/text';
import { formatShortcut } from '../lib/platform';
import { canPickLocation, downloadFile, pickPngFile, writeFile } from '../lib/saveFile';
import type { ImageElement, PaintDoc, PaintElement, Point, Rect, ShapeKind, TextElement, ToolId } from '../types';
import {
  addElements,
  begin,
  commit,
  DEFAULT_SIZE,
  emptyDoc,
  findElement,
  focusedElement,
  getState,
  selectedElements,
  setState,
  showToast,
  stepBack,
  stepForward,
  update,
  updateElements,
  type EditorState,
  type SizeKey,
} from './editor';
import { fitView, screenToDoc } from './view';

/* ---------- Undo ---------- */

/** Crops, pastes and extensions change the sheet, so the view has to follow. */
function refitIfResized(step: () => void) {
  const before = getState().doc;
  step();
  const after = getState().doc;
  if (before.w !== after.w || before.h !== after.h) fitView();
}

export function undo() {
  refitIfResized(stepBack);
}

export function redo() {
  refitIfResized(stepForward);
}

/* ---------- Tools and their settings ---------- */

export function setTool(tool: ToolId, shape?: ShapeKind) {
  finishText();
  setState((s) => ({
    tool,
    shape: shape ?? s.shape,
    previousTool: s.tool === 'pipette' ? s.previousTool : s.tool,
    selection: tool === 'select' ? s.selection : [],
    area: tool === 'area' ? s.area : null,
    popover: null,
    menu: null,
  }));
}

export function activeColor(s: EditorState) {
  const el = focusedElement(s);
  if (el?.type === 'text' || el?.type === 'shape') return el.color;
  if (el?.type === 'drawing') return el.strokes[0].color;
  return s.tool === 'highlighter' ? s.highlighterColor : s.color;
}

export function setColor(color: string) {
  setState((s) => (s.tool === 'highlighter' && !s.selection.length ? { highlighterColor: color } : { color }));
  const { editingId, selection } = getState();
  const ids = editingId ? [editingId] : selection;
  const paintable = ids.filter((id) => findElement(id)?.type !== 'image');
  if (!paintable.length) return;
  updateElements(paintable, function recolor(el): PaintElement {
    if (el.type === 'drawing') return { ...el, strokes: el.strokes.map((stroke) => ({ ...stroke, color })) };
    return el.type === 'image' ? el : { ...el, color };
  });
}

/** Which size the slider edits right now, or null when size makes no sense. */
export function activeSizeKey(s: EditorState): SizeKey | null {
  const el = focusedElement(s);
  if (el) return el.type === 'text' || el.type === 'shape' ? el.type : null;
  if (s.selection.length) return null;
  switch (s.tool) {
    case 'pencil':
    case 'highlighter':
    case 'eraser':
    case 'shape':
    case 'text':
      return s.tool;
    default:
      return null;
  }
}

export function activeSize(s: EditorState): number {
  const key = activeSizeKey(s);
  if (!key) return 0;
  const el = focusedElement(s);
  if (el?.type === 'text') return Math.round(el.fontSize / s.doc.scale);
  if (el?.type === 'shape') return Math.round(el.strokeWidth / s.doc.scale);
  return s.sizes[key];
}

export function setSize(size: number) {
  const s = getState();
  const key = activeSizeKey(s);
  if (!key) return;
  setState({ sizes: { ...s.sizes, [key]: size } });
  const el = focusedElement(s);
  if (el?.type === 'text') updateElements([el.id], (t) => patchText(t as TextElement, { fontSize: size * s.doc.scale }));
  if (el?.type === 'shape') updateElements([el.id], (t) => ({ ...t, strokeWidth: size * s.doc.scale }) as PaintElement);
}

type OpacityKey = keyof EditorState['strokeOpacity'];

function opacityKey(s: EditorState): OpacityKey | null {
  return s.tool in s.strokeOpacity ? (s.tool as OpacityKey) : null;
}

export function activeOpacity(s: EditorState): number | null {
  const ids = s.editingId ? [s.editingId] : s.selection;
  if (ids.length) return s.doc.elements.find((el) => el.id === ids[0])?.opacity ?? null;
  const key = opacityKey(s);
  return key && s.strokeOpacity[key];
}

export function setOpacity(opacity: number) {
  const s = getState();
  const ids = s.editingId ? [s.editingId] : s.selection;
  if (ids.length) {
    updateElements(ids, (el) => ({ ...el, opacity }));
    return;
  }
  const key = opacityKey(s);
  if (key) setState({ strokeOpacity: { ...s.strokeOpacity, [key]: opacity } });
}

export function setTextStyle(patch: Partial<EditorState['textStyle']>) {
  const s = getState();
  setState({ textStyle: { ...s.textStyle, ...patch } });
  const el = focusedElement(s);
  if (el?.type === 'text') updateElements([el.id], (t) => patchText(t as TextElement, patch));
}

export function setShapeFill(fill: EditorState['shapeFill']) {
  const s = getState();
  setState({ shapeFill: fill });
  const el = focusedElement(s);
  if (el?.type === 'shape') updateElements([el.id], (t) => ({ ...t, fill }) as PaintElement);
}

/* ---------- Text ---------- */

export function createText(at: Point, text = '') {
  const s = getState();
  begin();
  const base: TextElement = {
    id: createId(),
    type: 'text',
    text,
    color: s.color,
    fontSize: s.sizes.text * s.doc.scale,
    opacity: s.strokeOpacity.text,
    x: 0,
    y: 0,
    w: 0,
    h: 0,
    ...s.textStyle,
  };
  const el = patchText(base, {});
  // The click lands where the first line will be written, not on the box corner.
  addElements({ ...el, x: Math.round(at.x - el.fontSize * 0.3), y: Math.round(at.y - el.h / 2) });
  setState({ editingId: el.id, selection: [], area: null });
}

export function editText(id: string) {
  finishText();
  begin();
  setState({ editingId: id, selection: [], area: null });
}

/** Ends editing; the text stays selected so it can be dragged right away. */
export function finishText() {
  const { editingId } = getState();
  if (!editingId) return;
  const el = findElement(editingId);
  const isEmpty = el?.type === 'text' && !el.text.trim();
  if (isEmpty) update((doc) => ({ ...doc, elements: doc.elements.filter((other) => other.id !== editingId) }));
  setState({ editingId: null, selection: isEmpty || !el ? [] : [editingId], tool: 'select', previousTool: 'text' });
  commit();
}

/* ---------- Selection ---------- */

export function selectAll() {
  finishText();
  const { doc } = getState();
  setState({ area: { x: 0, y: 0, w: doc.w, h: doc.h }, selection: [] });
}

export function clearSelection() {
  setState({ area: null, selection: [] });
}

export function deleteSelection() {
  const { area, selection } = getState();
  if (area) update((doc) => clearArea(doc, area));
  else if (selection.length) {
    update((doc) => ({ ...doc, elements: doc.elements.filter((el) => !selection.includes(el.id)) }));
  }
  clearSelection();
}

export function cloneElements(elements: PaintElement[], dx = 0, dy = 0): PaintElement[] {
  return elements.map((el) => ({ ...el, id: createId(), x: el.x + dx, y: el.y + dy, locked: false }));
}

export function duplicateSelection() {
  const { doc } = getState();
  const offset = 16 * doc.scale;
  const copies = cloneElements(selectedElements(), offset, offset);
  if (!copies.length) return;
  addElements(...copies);
  setState({ selection: copies.map((el) => el.id) });
}

export function nudgeSelection(dx: number, dy: number) {
  const { selection } = getState();
  if (selection.length) updateElements(selection, (el) => ({ ...el, x: el.x + dx, y: el.y + dy }));
}

export type OrderMove = 'front' | 'forward' | 'backward' | 'back';

export function reorderSelection(move: OrderMove) {
  const { selection } = getState();
  if (!selection.length) return;
  update(function reorder(doc) {
    const picked = doc.elements.filter((el) => selection.includes(el.id));
    const rest = doc.elements.filter((el) => !selection.includes(el.id));
    if (move === 'front') return { ...doc, elements: [...rest, ...picked] };
    if (move === 'back') return { ...doc, elements: [...picked, ...rest] };
    const edge = move === 'forward' ? picked[picked.length - 1] : picked[0];
    const index = doc.elements.indexOf(edge);
    const neighbor = doc.elements[index + (move === 'forward' ? 1 : -1)];
    if (!neighbor) return doc;
    const at = rest.indexOf(neighbor) + (move === 'forward' ? 1 : 0);
    return { ...doc, elements: [...rest.slice(0, at), ...picked, ...rest.slice(at)] };
  });
}

/** Flattens the visible selected elements into one image, in place of the topmost. */
export function mergeSelection() {
  const picked = selectedElements().filter((el) => !el.hidden);
  const bounds = unionRects(picked);
  if (picked.length < 2 || !bounds) return;
  const region = roundOut(bounds);
  const asset = addCanvasAsset(rasterizeElements(picked, region));
  const merged: ImageElement = { id: createId(), type: 'image', assetId: asset.id, opacity: 1, ...region };
  const top = picked[picked.length - 1];
  update((doc) => ({
    ...doc,
    elements: doc.elements.flatMap((el) => (el === top ? [merged] : picked.includes(el) ? [] : [el])),
  }));
  setState({ selection: [merged.id] });
  showToast(`Merged ${picked.length} layers`);
}

/** Moves one layer to a position counted from the bottom of the stack. */
export function moveLayer(id: string, index: number) {
  update(function move(doc) {
    const from = doc.elements.findIndex((el) => el.id === id);
    if (from < 0 || from === index) return doc;
    const elements = [...doc.elements];
    const [el] = elements.splice(from, 1);
    elements.splice(index, 0, el);
    return { ...doc, elements };
  });
}

export function toggleHidden(ids: string[]) {
  const hide = ids.some((id) => !findElement(id)?.hidden);
  updateElements(ids, (el) => ({ ...el, hidden: hide }));
  if (hide) setState((s) => ({ selection: s.selection.filter((id) => !ids.includes(id)) }));
}

export function toggleLocked(ids: string[]) {
  const lock = ids.some((id) => !findElement(id)?.locked);
  updateElements(ids, (el) => ({ ...el, locked: lock }));
  if (lock) setState({ selection: [] });
}

export function toggleBackground() {
  update((doc) => ({ ...doc, background: { ...doc.background, visible: !doc.background.visible } }));
}

/* ---------- Canvas ---------- */

/** Crops or extends the canvas; `rect` is given in current document coordinates. */
export function reframe(doc: PaintDoc, rect: Rect): PaintDoc {
  const r = roundRect(rect);
  return {
    ...doc,
    w: Math.max(1, r.w),
    h: Math.max(1, r.h),
    elements: r.x || r.y ? doc.elements.map((el) => ({ ...el, x: el.x - r.x, y: el.y - r.y })) : doc.elements,
  };
}

export function cropTo(rect: Rect | null) {
  if (!rect || rect.w < 1 || rect.h < 1) return;
  update((doc) => reframe(doc, rect));
  clearSelection();
  fitView();
}

export function cropToSelection() {
  const { area } = getState();
  cropTo(area ?? unionRects(selectedElements()));
}

export function fitCanvasToContent() {
  cropTo(unionRects(getState().doc.elements.filter((el) => !el.hidden)));
}

export function setCanvasSize(w: number, h: number) {
  update((doc) => (doc.w === w && doc.h === h ? doc : { ...doc, w, h }));
  fitView();
}

export function newCanvas() {
  finishText();
  const { doc } = getState();
  const isPristine = !doc.elements.length && doc.w === DEFAULT_SIZE.w && doc.h === DEFAULT_SIZE.h;
  if (isPristine && doc.background.visible && doc.background.color === '#ffffff') return;
  update(() => emptyDoc());
  clearSelection();
  fitView();
  showToast(`New canvas. ${formatShortcut('mod+Z')} brings the old one back`);
}

/* ---------- Bucket, eraser, pipette ---------- */

export function fillAt(p: Point) {
  const { doc, color } = getState();
  if (p.x < 0 || p.y < 0 || p.x >= doc.w || p.y >= doc.h) return;
  if (!doc.elements.some((el) => !el.hidden)) {
    update((d) => ({ ...d, background: { color, visible: true } }));
    return;
  }

  // A shape on top simply gets a fill, so it stays one editable object.
  const top = doc.elements.findLast((el) => !el.hidden && !el.locked && hitElement(el, p, 0, true));
  if (top?.type === 'shape' && !isLine(top) && !top.erase?.length) {
    updateElements([top.id], (el) => ({ ...el, fill: color }) as PaintElement);
    return;
  }

  const source = rasterize(doc, { x: 0, y: 0, w: doc.w, h: doc.h });
  const { canvas, region } = floodFill(source, Math.floor(p.x), Math.floor(p.y), color);
  const asset = addCanvasAsset(canvas);
  addElements({ id: createId(), type: 'image', assetId: asset.id, opacity: 1, ...region });
}

export function applyEraser(erase: LiveErase) {
  if (!erase.ids.size) return;
  update(function punch(doc) {
    const elements = doc.elements.flatMap(function eraseFrom(el): PaintElement[] {
      if (!erase.ids.has(el.id)) return [el];
      const next: PaintElement = {
        ...el,
        erase: [
          ...(el.erase ?? []),
          {
            kind: 'stroke',
            points: erase.points.map((v, i) => v - (i % 2 ? el.y : el.x)),
            size: erase.size,
            refW: el.w,
            refH: el.h,
          },
        ],
      };
      return isErased(next) ? [] : [next];
    });
    return { ...doc, elements };
  });
}

export function sampleColor(p: Point) {
  const { doc } = getState();
  if (p.x < 0 || p.y < 0 || p.x >= doc.w || p.y >= doc.h) return null;
  const pixel = rasterize(doc, { x: Math.floor(p.x), y: Math.floor(p.y), w: 1, h: 1 });
  const [r, g, b, a] = get2d(pixel).getImageData(0, 0, 1, 1).data;
  if (!a) return null;
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

/* ---------- Images in ---------- */

export async function insertImages(blobs: Blob[], at?: Point) {
  const loaded = await Promise.all(blobs.map((blob) => addBlobAsset(blob).catch(() => null)));
  const assets = loaded.filter((asset) => asset !== null);
  if (assets.length < blobs.length) showToast('Some files could not be opened as images');
  if (!assets.length) return;
  finishText();
  begin();
  const ids = assets.map((asset, i) => placeImage(asset.id, asset.canvas.width, asset.canvas.height, at, i));
  commit();
  setState({ selection: ids, area: null, tool: 'select' });
}

function placeImage(assetId: string, w: number, h: number, at: Point | undefined, index: number) {
  const el: ImageElement = { id: createId(), type: 'image', assetId, opacity: 1, x: 0, y: 0, w, h };
  const { doc, stage } = getState();

  // The first image becomes the canvas: no white margins to trim before sending.
  if (!doc.elements.length) {
    const scale = window.devicePixelRatio >= 1.5 && w >= 1400 ? 2 : 1;
    update((d) => ({ ...d, w, h, scale, elements: [el] }));
    fitView();
    return el.id;
  }

  const grow = w > doc.w || h > doc.h;
  if (!grow) {
    const topLeft = screenToDoc({ x: 0, y: 0 });
    const bottomRight = screenToDoc({ x: stage.w, y: stage.h });
    const canvas = { x: 0, y: 0, w: doc.w, h: doc.h };
    const seen =
      intersectRects(canvas, {
        ...topLeft,
        w: bottomRight.x - topLeft.x,
        h: bottomRight.y - topLeft.y,
      }) ?? canvas;
    const center = at ?? { x: seen.x + seen.w / 2, y: seen.y + seen.h / 2 };
    const shift = index * 24 * doc.scale;
    el.x = Math.round(Math.min(Math.max(0, center.x - w / 2 + shift), doc.w - w));
    el.y = Math.round(Math.min(Math.max(0, center.y - h / 2 + shift), doc.h - h));
  }
  update((d) => ({ ...d, w: Math.max(d.w, w), h: Math.max(d.h, h), elements: [...d.elements, el] }));
  if (grow) fitView();
  return el.id;
}

export function openFiles() {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/*';
  input.multiple = true;
  input.onchange = () => insertImages([...(input.files ?? [])]);
  input.click();
}

/* ---------- Images out ---------- */

/** What "copy" means right now: the area, the selected elements or everything. */
export function renderSelection(): HTMLCanvasElement {
  const { doc, area } = getState();
  if (area) return rasterize(doc, area);
  const elements = selectedElements();
  const bounds = unionRects(elements);
  if (bounds) return rasterizeElements(elements, roundOut(bounds));
  return rasterize(doc, { x: 0, y: 0, w: doc.w, h: doc.h });
}

function roundOut(r: Rect): Rect {
  const x = Math.floor(r.x);
  const y = Math.floor(r.y);
  return { x, y, w: Math.ceil(r.x + r.w) - x, h: Math.ceil(r.y + r.h) - y };
}

function renderPng() {
  const { doc } = getState();
  return canvasToBlob(rasterize(doc, { x: 0, y: 0, w: doc.w, h: doc.h }));
}

export function defaultFileName() {
  const now = new Date();
  const parts = [now.getFullYear(), now.getMonth() + 1, now.getDate(), now.getHours(), now.getMinutes()];
  return `easypaint-${parts.map((n) => String(n).padStart(2, '0')).join('-')}`;
}

/** Always asks where and under what name to save. */
export async function saveAs() {
  finishText();
  if (!canPickLocation()) {
    // Pages cannot open the system window here, so at least ask for the name.
    setState({ popover: 'saveAs', menu: null });
    return;
  }
  try {
    // The window has to open before anything slow, while the click still counts.
    const handle = await pickPngFile(defaultFileName());
    if (!handle) return;
    await writeFile(handle, await renderPng());
    showToast(`Saved as ${handle.name}`);
  } catch {
    showToast('The file could not be saved. Try another folder');
  }
}

export async function downloadAs(name: string) {
  const clean = name.trim().replace(/\.png$/i, '').replace(/[\\/:*?"<>|]/g, '-') || defaultFileName();
  setState({ popover: null });
  downloadFile(await renderPng(), `${clean}.png`);
}

export function makeSignature(canvas: HTMLCanvasElement) {
  const small = createCanvas(24, 24);
  const ctx = get2d(small);
  // Flattened on grey: colors of nearly transparent pixels do not survive PNG encoding.
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 24, 24);
  ctx.drawImage(canvas, 0, 0, 24, 24);
  return ctx.getImageData(0, 0, 24, 24).data;
}


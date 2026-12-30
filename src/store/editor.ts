import { create } from 'zustand';
import { PALETTE } from '../lib/color';
import type { LiveErase } from '../lib/render';
import type { FontId, PaintDoc, PaintElement, Point, Rect, ShapeFill, ShapeKind, Stroke, ToolId } from '../types';

export type SizeKey = 'pencil' | 'highlighter' | 'eraser' | 'shape' | 'text';

export const SIZE_RANGE: Record<SizeKey, [number, number]> = {
  pencil: [1, 60],
  highlighter: [6, 100],
  eraser: [4, 200],
  shape: [1, 40],
  text: [8, 200],
};

export interface View extends Point {
  zoom: number;
}

export type Draft =
  | { kind: 'stroke'; stroke: Stroke; opacity: number }
  | { kind: 'erase'; erase: LiveErase }
  | { kind: 'marquee'; rect: Rect }
  | null;

export interface MenuState extends Point {
  target: 'element' | 'area' | 'canvas';
}

export interface EditorState {
  doc: PaintDoc;
  past: PaintDoc[];
  future: PaintDoc[];

  /** Ids of selected elements. */
  selection: string[];
  /** Rectangular pixel selection, as in Paint. */
  area: Rect | null;
  editingId: string | null;

  tool: ToolId;
  previousTool: ToolId;
  shape: ShapeKind;
  color: string;
  highlighterColor: string;
  sizes: Record<SizeKey, number>;
  strokeOpacity: { pencil: number; highlighter: number; shape: number; text: number };
  shapeFill: ShapeFill;
  textStyle: { font: FontId; bold: boolean; background: boolean };
  eraseEverything: boolean;

  view: View;
  stage: { w: number; h: number };
  draft: Draft;
  canvasResizing: boolean;
  spaceHeld: boolean;

  menu: MenuState | null;
  popover: 'shapes' | 'color' | 'canvasSize' | 'shortcuts' | 'saveAs' | null;
  layersOpen: boolean;
  toast: { id: number; text: string } | null;
}

export const DEFAULT_SIZE = { w: 1280, h: 800 };

export function emptyDoc(size = DEFAULT_SIZE): PaintDoc {
  return { ...size, background: { color: '#ffffff', visible: true }, elements: [], scale: 1 };
}

export const useEditor = create<EditorState>()(function init() {
  return {
    doc: emptyDoc(),
    past: [],
    future: [],
    selection: [],
    area: null,
    editingId: null,
    tool: 'pencil',
    previousTool: 'pencil',
    shape: 'arrow',
    color: PALETTE[0].value,
    highlighterColor: '#ffcc00',
    sizes: { pencil: 5, highlighter: 26, eraser: 36, shape: 5, text: 32 },
    strokeOpacity: { pencil: 1, highlighter: 0.45, shape: 1, text: 1 },
    shapeFill: null,
    textStyle: { font: 'system', bold: false, background: false },
    eraseEverything: false,
    view: { x: 0, y: 0, zoom: 1 },
    stage: { w: 0, h: 0 },
    draft: null,
    canvasResizing: false,
    spaceHeld: false,
    menu: null,
    popover: null,
    layersOpen: true,
    toast: null,
  };
});

export const getState = useEditor.getState;
export const setState = useEditor.setState;

/* ---------- History ---------- */

const HISTORY_LIMIT = 200;
let pending: PaintDoc | null = null;
let depth = 0;

function pushHistory(before: PaintDoc) {
  setState(({ past }) => ({ past: [...past.slice(1 - HISTORY_LIMIT), before], future: [] }));
}

/** Opens a transaction: everything until commit() becomes one undo step. */
export function begin() {
  if (depth === 0) pending = getState().doc;
  depth++;
}

export function commit() {
  if (depth === 0) return;
  depth--;
  if (depth > 0) return;
  if (pending && pending !== getState().doc) pushHistory(pending);
  pending = null;
}

export function rollback() {
  if (pending) setState({ doc: pending });
  pending = null;
  depth = 0;
}

/** Changes the document; outside a transaction it is an undo step of its own. */
export function update(change: (doc: PaintDoc) => PaintDoc) {
  const before = getState().doc;
  const after = change(before);
  if (after === before) return;
  if (depth === 0) pushHistory(before);
  setState({ doc: after });
}

function keepExisting(ids: string[], doc: PaintDoc) {
  return ids.filter((id) => doc.elements.some((el) => el.id === id));
}

export function stepBack() {
  const { past, future, doc, selection } = getState();
  if (!past.length || depth > 0) return;
  const target = past[past.length - 1];
  setState({
    doc: target,
    past: past.slice(0, -1),
    future: [doc, ...future],
    selection: keepExisting(selection, target),
    area: null,
  });
}

export function stepForward() {
  const { past, future, doc, selection } = getState();
  if (!future.length || depth > 0) return;
  setState({
    doc: future[0],
    past: [...past, doc],
    future: future.slice(1),
    selection: keepExisting(selection, future[0]),
    area: null,
  });
}

/* ---------- Element helpers ---------- */

export function updateElements(ids: string[], change: (el: PaintElement) => PaintElement) {
  update((doc) => ({ ...doc, elements: doc.elements.map((el) => (ids.includes(el.id) ? change(el) : el)) }));
}

export function addElements(...elements: PaintElement[]) {
  update((doc) => ({ ...doc, elements: [...doc.elements, ...elements] }));
}

export function findElement(id: string | null) {
  return getState().doc.elements.find((el) => el.id === id);
}

export function selectedElements(state: EditorState = getState()) {
  return state.doc.elements.filter((el) => state.selection.includes(el.id));
}

/** The element whose properties the side sliders and the options bar edit. */
export function focusedElement(state: EditorState): PaintElement | undefined {
  const id = state.editingId ?? (state.selection.length === 1 ? state.selection[0] : null);
  return id ? state.doc.elements.find((el) => el.id === id) : undefined;
}

let toastId = 0;

export function showToast(text: string) {
  setState({ toast: { id: ++toastId, text } });
}

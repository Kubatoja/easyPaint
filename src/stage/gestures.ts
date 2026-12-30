import type { PointerEvent } from 'react';
import { hasPixels, liftArea } from '../lib/area';
import { createCanvas, createId, get2d } from '../lib/assets';
import {
  clamp,
  isLine,
  lineEndpoints,
  pointsBounds,
  rectContains,
  rectFromPoints,
  rectGap,
  rectInside,
  rectsIntersect,
  intersectRects,
  resizeRect,
  roundRect,
  snapAngle,
  translatePoints,
  unionRects,
} from '../lib/geometry';
import { isMac } from '../lib/platform';
import { hitElement, hitTest, paintStroke } from '../lib/render';
import { patchText } from '../lib/text';
import {
  applyEraser,
  cloneElements,
  createText,
  editText,
  fillAt,
  finishText,
  reframe,
  sampleColor,
  setTool,
} from '../store/actions';
import {
  addElements,
  begin,
  commit,
  getState,
  rollback,
  selectedElements,
  setState,
  update,
  updateElements,
} from '../store/editor';
import { screenToDoc, setView } from '../store/view';
import type { HandleId, PaintElement, Point, Points, Rect, ShapeElement, Stroke } from '../types';

/** One press-drag-release interaction. Only one can be active at a time. */
interface Gesture {
  move?: (p: Point, e: PointerEvent) => void;
  end?: (p: Point, e: PointerEvent) => void;
  cancel?: () => void;
}

let gesture: Gesture | null = null;
let lastStroke = { id: '', time: 0 };

function screenPoint(e: { clientX: number; clientY: number }): Point {
  // The stage fills the window, so client coordinates are stage coordinates.
  return { x: e.clientX, y: e.clientY };
}

function docPoint(e: { clientX: number; clientY: number }) {
  return screenToDoc(screenPoint(e));
}

/** Converts a distance on the screen to document pixels. */
function px(distance: number) {
  return distance / getState().view.zoom;
}

export function isGestureActive() {
  return gesture !== null;
}

export function cancelGesture() {
  if (!gesture) return false;
  gesture.cancel?.();
  gesture = null;
  rollback();
  setState({ draft: null, canvasResizing: false });
  return true;
}

export function onPointerDown(e: PointerEvent<HTMLElement>) {
  const target = e.target as HTMLElement;
  if (target.closest('textarea')) return;
  if (gesture) return;
  const s = getState();
  setState({ menu: null, popover: null });

  const isPan = e.button === 1 || (e.button === 0 && s.spaceHeld);
  // Ctrl+click is a right click on a Mac.
  if (!isPan && (e.button !== 0 || (isMac && e.ctrlKey))) return;
  e.preventDefault();
  (document.activeElement as HTMLElement | null)?.blur?.();
  e.currentTarget.setPointerCapture(e.pointerId);

  if (isPan) {
    gesture = pan(e);
    return;
  }
  const p = docPoint(e);
  const canvasHandle = target.dataset.canvasHandle as HandleId | undefined;
  const handle = target.dataset.handle as HandleId | undefined;
  if (canvasHandle) {
    finishText();
    gesture = resizeCanvas(canvasHandle, p);
  } else if (handle) {
    gesture = handle === 'p1' || handle === 'p2' ? dragEndpoint(handle) : resizeSelection(handle, p);
  } else if (s.editingId) {
    // The first click outside only confirms the text.
    finishText();
  } else {
    gesture = startTool(p, e);
  }
}

export function onPointerMove(e: PointerEvent) {
  gesture?.move?.(docPoint(e), e);
}

export function onPointerUp(e: PointerEvent) {
  const active = gesture;
  gesture = null;
  active?.end?.(docPoint(e), e);
}

export function onDoubleClick(e: { clientX: number; clientY: number }) {
  const s = getState();
  if (s.tool !== 'select' || s.editingId) return;
  const el = hitTest(s.doc, docPoint(e), px(5));
  if (el?.type === 'text') editText(el.id);
}

function startTool(p: Point, e: PointerEvent): Gesture | null {
  const s = getState();

  if (s.area && (s.tool === 'area' || s.tool === 'select') && rectContains(s.area, p)) return moveArea(p);
  if (s.area) setState({ area: null });

  switch (s.tool) {
    case 'select':
      return selectOrMove(p, e);
    case 'area': {
      // A piece that was just lifted keeps floating until something else is selected.
      const bounds = unionRects(selectedElements());
      if (bounds && rectContains(bounds, p)) return moveSelection(p, e);
      setState({ selection: [] });
      return drawArea(p);
    }
    case 'pencil':
    case 'highlighter':
      return drawStroke(p, s.tool === 'highlighter');
    case 'eraser':
      return erase(p);
    case 'shape': {
      const last = selectedElements()[0];
      if (last && hitElement(last, p, px(5))) return moveSelection(p, e);
      return drawShape(p);
    }
    case 'text': {
      const el = hitTest(s.doc, p, 0);
      if (el?.type === 'text') editText(el.id);
      else if (rectContains({ x: 0, y: 0, w: s.doc.w, h: s.doc.h }, p)) createText(p);
      return null;
    }
    case 'fill':
      fillAt(p);
      return null;
    case 'pipette': {
      const color = sampleColor(p);
      setTool(s.previousTool === 'pipette' ? 'pencil' : s.previousTool);
      if (color) setState(getState().tool === 'highlighter' ? { highlighterColor: color } : { color });
      return null;
    }
  }
}

/* ---------- View ---------- */

function pan(e: PointerEvent): Gesture {
  const start = screenPoint(e);
  const { view } = getState();
  return {
    move(_p, ev) {
      setView({ ...view, x: view.x + ev.clientX - start.x, y: view.y + ev.clientY - start.y });
    },
  };
}

/* ---------- Drawing ---------- */

function samples(e: PointerEvent) {
  const events = e.nativeEvent.getCoalescedEvents?.() ?? [];
  return (events.length ? events : [e]).map(docPoint);
}

function appendSamples(points: Points, e: PointerEvent): Points {
  const next = [...points];
  const gap = px(1.2);
  for (const p of samples(e)) {
    if (Math.hypot(p.x - next[next.length - 2], p.y - next[next.length - 1]) >= gap) next.push(p.x, p.y);
  }
  return next.length === points.length ? points : next;
}

function straight(start: Point, p: Point): Points {
  const end = snapAngle(start, p);
  return [start.x, start.y, end.x, end.y];
}

function drawStroke(start: Point, highlighter: boolean): Gesture {
  const s = getState();
  const tool = highlighter ? 'highlighter' : 'pencil';
  const color = highlighter ? s.highlighterColor : s.color;
  const size = s.sizes[tool] * s.doc.scale;
  const opacity = s.strokeOpacity[tool];
  let points: Points = [start.x, start.y];

  function show() {
    setState({ draft: { kind: 'stroke', stroke: { points, size, color }, opacity } });
  }
  show();

  return {
    move(p, e) {
      points = e.shiftKey ? straight(start, p) : appendSamples(points, e);
      show();
    },
    end() {
      setState({ draft: null });
      addStroke({ points, size, color }, opacity, highlighter);
    },
    cancel() {
      setState({ draft: null });
    },
  };
}

function translateStroke(stroke: Stroke, dx: number, dy: number): Stroke {
  const moved = { ...stroke, points: translatePoints(stroke.points, dx, dy) };
  if (stroke.clip) moved.clip = { ...stroke.clip, x: stroke.clip.x + dx, y: stroke.clip.y + dy };
  return moved;
}

function leavesInk(stroke: Stroke, bounds: Rect) {
  const canvas = createCanvas(Math.ceil(bounds.w), Math.ceil(bounds.h));
  const ctx = get2d(canvas);
  ctx.translate(-bounds.x, -bounds.y);
  paintStroke(ctx, stroke);
  return hasPixels(canvas);
}

/**
 * Strokes drawn quickly next to each other form one object, so a handwritten
 * word moves as a whole instead of falling apart into letters.
 */
function addStroke(stroke: Stroke, opacity: number, highlighter: boolean) {
  const { doc } = getState();
  const sheet = { x: 0, y: 0, w: doc.w, h: doc.h };
  const inked = pointsBounds(stroke.points, stroke.size / 2);
  const bounds = intersectRects(inked, sheet);
  if (!bounds) return;
  if (!rectInside(inked, sheet, 0)) {
    stroke = { ...stroke, clip: sheet };
    // The box can touch the sheet while the line itself only goes around its corner.
    if (!leavesInk(stroke, bounds)) return;
  }
  const last = doc.elements[doc.elements.length - 1];
  const now = performance.now();

  const canMerge =
    last?.type === 'drawing' &&
    last.id === lastStroke.id &&
    now - lastStroke.time < 3000 &&
    last.highlighter === highlighter &&
    last.opacity === opacity &&
    !last.erase &&
    last.w === last.refW &&
    last.h === last.refH &&
    rectGap(last, bounds) < px(40);

  if (canMerge) {
    const box = unionRects([last, bounds]) as Rect;
    const strokes = [
      ...last.strokes.map((old) => translateStroke(old, last.x - box.x, last.y - box.y)),
      translateStroke(stroke, -box.x, -box.y),
    ];
    updateElements([last.id], (el) => ({ ...el, ...box, refW: box.w, refH: box.h, strokes }) as PaintElement);
  } else {
    const id = createId();
    addElements({
      id,
      type: 'drawing',
      highlighter,
      opacity,
      ...bounds,
      refW: bounds.w,
      refH: bounds.h,
      strokes: [translateStroke(stroke, -bounds.x, -bounds.y)],
    });
    lastStroke.id = id;
  }
  lastStroke.time = now;
}

function erase(start: Point): Gesture {
  const s = getState();
  const size = s.sizes.eraser * s.doc.scale;
  let points: Points = [start.x, start.y];
  const ids = new Set<string>();

  function show() {
    const reach = pointsBounds(points.slice(-4), size / 2);
    for (const el of getState().doc.elements) {
      if (el.hidden || el.locked || (!s.eraseEverything && el.type !== 'drawing')) continue;
      if (rectsIntersect(el, reach)) ids.add(el.id);
    }
    setState({ draft: { kind: 'erase', erase: { points, size, ids } } });
  }
  show();

  return {
    move(p, e) {
      points = e.shiftKey ? straight(start, p) : appendSamples(points, e);
      show();
    },
    end() {
      setState({ draft: null });
      applyEraser({ points, size, ids });
    },
    cancel() {
      setState({ draft: null });
    },
  };
}

function drawShape(start: Point): Gesture {
  const s = getState();
  const id = createId();
  const line = s.shape === 'line' || s.shape === 'arrow';
  let created = false;
  begin();

  return {
    move(p, e) {
      if (!created && Math.hypot(p.x - start.x, p.y - start.y) < px(3)) return;
      const box = line ? lineBox(start, e.shiftKey ? snapAngle(start, p) : p) : shapeBox(start, p, e);
      if (created) {
        updateElements([id], (el) => ({ ...el, ...box }) as PaintElement);
        return;
      }
      created = true;
      const el: ShapeElement = {
        id,
        type: 'shape',
        shape: s.shape,
        color: s.color,
        strokeWidth: s.sizes.shape * s.doc.scale,
        fill: s.shapeFill,
        opacity: s.strokeOpacity.shape,
        ...box,
      };
      addElements(el);
      setState({ selection: [id] });
    },
    end() {
      const { doc } = getState();
      const shape = doc.elements.find((el) => el.id === id);
      // A shape drawn entirely next to the sheet would only be an invisible layer.
      if (shape && !rectsIntersect(shape, { x: 0, y: 0, w: doc.w, h: doc.h })) {
        rollback();
        setState({ selection: [] });
        return;
      }
      commit();
      if (!created) setState({ selection: [] });
    },
  };
}

function shapeBox(start: Point, p: Point, e: PointerEvent): Rect {
  let dx = p.x - start.x;
  let dy = p.y - start.y;
  if (e.shiftKey) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    dx = side * (Math.sign(dx) || 1);
    dy = side * (Math.sign(dy) || 1);
  }
  const from = e.altKey ? { x: start.x - dx, y: start.y - dy } : start;
  return rectFromPoints(from, { x: start.x + dx, y: start.y + dy });
}

function lineBox(a: Point, b: Point) {
  return { ...rectFromPoints(a, b), flipX: a.x > b.x, flipY: a.y > b.y };
}

/* ---------- Selecting and moving ---------- */

function selectOrMove(p: Point, e: PointerEvent): Gesture {
  const s = getState();
  const hit = hitTest(s.doc, p, px(5));

  if (e.shiftKey) {
    if (!hit) return marquee(p, s.selection);
    const selection = s.selection.includes(hit.id)
      ? s.selection.filter((id) => id !== hit.id)
      : [...s.selection, hit.id];
    setState({ selection });
    return selection.length ? moveSelection(p, e) : {};
  }

  const bounds = unionRects(selectedElements());
  const insideSelection = bounds !== null && rectContains(bounds, p);
  if (insideSelection && !(hit && !s.selection.includes(hit.id) && isAboveSelection(hit))) {
    // A plain click still reaches what lies under the current selection.
    return moveSelection(p, e, () => setState({ selection: hit ? [hit.id] : [] }));
  }
  if (hit) {
    setState({ selection: [hit.id] });
    return moveSelection(p, e);
  }
  setState({ selection: [] });
  return marquee(p, []);
}

function isAboveSelection(el: PaintElement) {
  const { doc, selection } = getState();
  return doc.elements.indexOf(el) > Math.max(...selection.map((id) => doc.elements.findIndex((o) => o.id === id)));
}

function moveSelection(start: Point, down: PointerEvent, onClick?: () => void): Gesture {
  const duplicate = down.altKey;
  let origin: PaintElement[] | null = null;

  return {
    move(p, e) {
      if (!origin) {
        if (Math.hypot(p.x - start.x, p.y - start.y) < px(3)) return;
        begin();
        if (duplicate) {
          const copies = cloneElements(selectedElements());
          addElements(...copies);
          setState({ selection: copies.map((el) => el.id) });
        }
        origin = selectedElements();
      }
      let dx = p.x - start.x;
      let dy = p.y - start.y;
      if (e.shiftKey) {
        if (Math.abs(dx) > Math.abs(dy)) dy = 0;
        else dx = 0;
      }
      translateFrom(origin, Math.round(dx), Math.round(dy));
    },
    end() {
      if (origin) commit();
      else onClick?.();
    },
  };
}

function translateFrom(origin: PaintElement[], dx: number, dy: number) {
  const starts = new Map(origin.map((el) => [el.id, el]));
  updateElements([...starts.keys()], function translate(el) {
    const from = starts.get(el.id) as PaintElement;
    return { ...el, x: from.x + dx, y: from.y + dy };
  });
}

function marquee(start: Point, keep: string[]): Gesture {
  return {
    move(p) {
      const rect = rectFromPoints(start, p);
      const inside = getState().doc.elements.filter((el) => !el.hidden && !el.locked && rectsIntersect(el, rect));
      setState({
        draft: { kind: 'marquee', rect },
        selection: [...new Set([...keep, ...inside.map((el) => el.id)])],
      });
    },
    end() {
      setState({ draft: null });
    },
    cancel() {
      setState({ draft: null });
    },
  };
}

function drawArea(start: Point): Gesture {
  return {
    move(p, e) {
      const { doc } = getState();
      const raw = shapeBox(start, p, e);
      const inside = intersectRects(raw, { x: 0, y: 0, w: doc.w, h: doc.h });
      const rect = inside && roundRect(inside);
      setState({ area: rect && rect.w > 0 && rect.h > 0 ? rect : null });
    },
    end() {
      const { area } = getState();
      if (area && (area.w < px(3) || area.h < px(3))) setState({ area: null });
    },
    cancel() {
      setState({ area: null });
    },
  };
}

function moveArea(start: Point): Gesture {
  let origin: PaintElement[] | null = null;
  const { area } = getState();
  return {
    move(p) {
      if (!origin) {
        if (!area || Math.hypot(p.x - start.x, p.y - start.y) < px(3)) return;
        begin();
        const lifted = liftArea(getState().doc, area);
        update(() => lifted.doc);
        setState({ area: null, selection: lifted.ids });
        origin = selectedElements();
      }
      translateFrom(origin, Math.round(p.x - start.x), Math.round(p.y - start.y));
    },
    end() {
      if (origin) commit();
      else setState({ area: null });
    },
    cancel() {
      if (origin) setState({ area, selection: [] });
    },
  };
}

/* ---------- Resizing ---------- */

function resizeSelection(handle: HandleId, start: Point): Gesture {
  const origin = selectedElements();
  const box = unionRects(origin) as Rect;
  const isCorner = handle.length === 2;
  const single = origin.length === 1 ? origin[0] : null;
  begin();

  return {
    move(p, e) {
      const alwaysRatio = !single || single.type === 'text';
      // Images keep proportions unless Shift is held; shapes work the other way round.
      const ratio = isCorner && (alwaysRatio || (single.type === 'image' ? !e.shiftKey : e.shiftKey));
      const next = resizeRect(box, handle, p.x - start.x, p.y - start.y, {
        keepRatio: ratio,
        fromCenter: e.altKey,
        min: Math.max(1, px(4)),
      });
      const starts = new Map(origin.map((el) => [el.id, el]));
      updateElements([...starts.keys()], (el) => scaleElement(starts.get(el.id) as PaintElement, box, next));
    },
    end() {
      commit();
    },
  };
}

function scaleElement(el: PaintElement, from: Rect, to: Rect): PaintElement {
  const sx = to.w / (from.w || 1);
  const sy = to.h / (from.h || 1);
  const x = to.x + (el.x - from.x) * sx;
  const y = to.y + (el.y - from.y) * sy;
  if (el.type === 'text') return patchText(el, { x, y, fontSize: clamp(el.fontSize * sx, 4, 2000) });
  return { ...el, x, y, w: el.w * sx, h: el.h * sy };
}

function dragEndpoint(handle: 'p1' | 'p2'): Gesture {
  const el = selectedElements()[0];
  if (!el || !isLine(el)) return {};
  const [a, b] = lineEndpoints(el);
  begin();
  return {
    move(p, e) {
      const fixed = handle === 'p1' ? b : a;
      const moved = e.shiftKey ? snapAngle(fixed, p) : p;
      const box = handle === 'p1' ? lineBox(moved, fixed) : lineBox(fixed, moved);
      updateElements([el.id], (old) => ({ ...old, ...box }) as PaintElement);
    },
    end() {
      commit();
    },
  };
}

function resizeCanvas(handle: HandleId, start: Point): Gesture {
  const { doc, view } = getState();
  const box = { x: 0, y: 0, w: doc.w, h: doc.h };
  const from = { x: start.x * view.zoom + view.x, y: start.y * view.zoom + view.y };
  begin();
  setState({ canvasResizing: true, area: null });

  return {
    move(_p, e) {
      const dx = (e.clientX - from.x) / view.zoom;
      const dy = (e.clientY - from.y) / view.zoom;
      const next = roundRect(resizeRect(box, handle, dx, dy, { keepRatio: e.shiftKey, min: 1 }));
      update(() => reframe(doc, next));
      // Extending to the left or up must not make the picture jump on screen.
      setState({ view: { ...view, x: view.x + next.x * view.zoom, y: view.y + next.y * view.zoom } });
    },
    end() {
      commit();
      setState({ canvasResizing: false });
    },
    cancel() {
      setState({ canvasResizing: false, view });
    },
  };
}

import { useEffect, useRef, type DragEvent, type MouseEvent } from 'react';
import { createCanvas, get2d } from '../lib/assets';
import { formatShortcut } from '../lib/platform';
import { rectContains, unionRects } from '../lib/geometry';
import { hitTest, paintStroke, renderDoc } from '../lib/render';
import { finishText, insertImages } from '../store/actions';
import { getState, selectedElements, setState, useEditor } from '../store/editor';
import { fitView, glideBy, isInsideFrame, screenToDoc, setView, sheetRect } from '../store/view';
import { Ambient } from './Ambient';
import { BrushCursor } from './BrushCursor';
import { onDoubleClick, onPointerDown, onPointerMove, onPointerUp, cancelGesture } from './gestures';
import { Overlay } from './Overlay';
import { TextEditor } from './TextEditor';

const CHECKER = 8;
let checkerTile: HTMLCanvasElement | null = null;

/** Checkerboard behind a hidden background, in screen pixels so zoom does not scale it. */
function paintChecker(ctx: CanvasRenderingContext2D, dpr: number) {
  const { doc, view } = getState();
  const sheet = sheetRect(view, doc);
  const cell = Math.round(CHECKER * dpr);
  if (checkerTile?.width !== cell * 2) {
    checkerTile = createCanvas(cell * 2, cell * 2);
    const tile = get2d(checkerTile);
    tile.fillStyle = '#fff';
    tile.fillRect(0, 0, cell * 2, cell * 2);
    tile.fillStyle = '#d9d9dc';
    tile.fillRect(0, 0, cell, cell);
    tile.fillRect(cell, cell, cell, cell);
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, Math.round(dpr * sheet.x), Math.round(dpr * sheet.y));
  ctx.fillStyle = ctx.createPattern(checkerTile, 'repeat') as CanvasPattern;
  ctx.fillRect(0, 0, Math.round(dpr * sheet.w), Math.round(dpr * sheet.h));
  ctx.restore();
}

function draw(canvas: HTMLCanvasElement) {
  const { doc, view, draft, editingId } = getState();
  const dpr = window.devicePixelRatio || 1;
  const ctx = get2d(canvas);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const sheet = sheetRect(view, doc);
  ctx.setTransform(
    Math.round(dpr * sheet.w) / doc.w,
    0,
    0,
    Math.round(dpr * sheet.h) / doc.h,
    Math.round(dpr * sheet.x),
    Math.round(dpr * sheet.y),
  );
  // Zoomed in, show real pixels like Paint does; zoomed out, scale smoothly.
  ctx.imageSmoothingEnabled = view.zoom < 3;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, doc.w, doc.h);
  ctx.clip();
  if (!doc.background.visible) paintChecker(ctx, dpr);
  renderDoc(ctx, doc, { skipId: editingId, liveErase: draft?.kind === 'erase' ? draft.erase : null });
  if (draft?.kind === 'stroke') {
    ctx.globalAlpha = draft.opacity;
    paintStroke(ctx, draft.stroke);
  }
  ctx.restore();
}

/** Zoom change for one notch of a mouse wheel. */
const NOTCH = 1.08;

/**
 * Browsers report a trackpad pinch as a wheel event with a made-up ctrlKey.
 * Watching the real key tells a pinch from Ctrl + mouse wheel.
 */
let isCtrlDown = false;

function trackCtrl(e: KeyboardEvent) {
  isCtrlDown = e.ctrlKey;
}

function wheelZoomFactor(e: WheelEvent) {
  const isPinch = e.ctrlKey && !isCtrlDown && e.deltaMode === 0 && Math.abs(e.deltaY) < 40;
  if (isPinch) return Math.exp(-e.deltaY * 0.01);
  // A notch is about 100 pixels or 3 lines, depending on the browser.
  const notches = e.deltaY / (e.deltaMode === 1 ? 3 : 100);
  return Math.pow(NOTCH, -Math.max(-2, Math.min(2, notches)));
}

function handleWheel(e: WheelEvent) {
  e.preventDefault();
  if ((e.target as HTMLElement).closest('textarea')) return;
  const { view } = getState();
  if (e.ctrlKey || e.metaKey) {
    glideBy(wheelZoomFactor(e), { x: e.clientX, y: e.clientY });
    return;
  }
  const step = e.deltaMode === 1 ? 24 : 1;
  const [dx, dy] = e.shiftKey && !e.deltaX ? [e.deltaY, 0] : [e.deltaX, e.deltaY];
  setView({ ...view, x: view.x - dx * step, y: view.y - dy * step });
}

function openMenu(e: MouseEvent) {
  // The text field keeps the native menu with spelling and dictation.
  if ((e.target as HTMLElement).closest('textarea')) return;
  e.preventDefault();
  if (cancelGesture()) return;
  finishText();
  const s = getState();
  const p = screenToDoc({ x: e.clientX, y: e.clientY });
  const at = { x: e.clientX, y: e.clientY };
  if (s.area && rectContains(s.area, p)) {
    setState({ menu: { ...at, target: 'area' }, popover: null });
    return;
  }
  const bounds = unionRects(selectedElements());
  if (bounds && rectContains(bounds, p)) {
    setState({ menu: { ...at, target: 'element' }, popover: null });
    return;
  }
  // Locked layers stay reachable here, otherwise there would be no way to unlock them.
  const hit = hitTest(s.doc, p, 5 / s.view.zoom, true);
  if (hit) setState({ selection: [hit.id], area: null, tool: 'select', menu: { ...at, target: 'element' }, popover: null });
  else setState({ selection: [], menu: { ...at, target: 'canvas' }, popover: null });
}

function handleDrop(e: DragEvent) {
  e.preventDefault();
  const files = [...e.dataTransfer.files].filter((file) => file.type.startsWith('image/'));
  if (files.length) void insertImages(files, screenToDoc({ x: e.clientX, y: e.clientY }));
}

function useStageCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(function mount() {
    const canvas = ref.current as HTMLCanvasElement;
    let frame = 0;

    function schedule() {
      // A change made inside a frame must be painted in that same frame. Waiting
      // for the next one would leave the canvas a step behind the sheet and handles.
      if (isInsideFrame()) {
        cancelAnimationFrame(frame);
        frame = 0;
        draw(canvas);
        return;
      }
      frame ||= requestAnimationFrame(function paint() {
        frame = 0;
        draw(canvas);
      });
    }

    function resize() {
      const { innerWidth: w, innerHeight: h, devicePixelRatio: dpr } = window;
      const before = getState().stage;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      // Exact size even at 125% display scaling, otherwise the browser resamples everything.
      canvas.style.width = `${canvas.width / dpr}px`;
      canvas.style.height = `${canvas.height / dpr}px`;
      setState({ stage: { w, h } });
      if (!before.w) fitView();
      else {
        const { view } = getState();
        setView({ ...view, x: view.x + (w - before.w) / 2, y: view.y + (h - before.h) / 2 });
      }
      draw(canvas);
    }

    resize();
    const unsubscribe = useEditor.subscribe(schedule);
    window.addEventListener('resize', resize);
    return function unmount() {
      unsubscribe();
      window.removeEventListener('resize', resize);
      cancelAnimationFrame(frame);
    };
  }, []);
  return ref;
}

function cursorFor(tool: string) {
  if (tool === 'text') return 'text';
  if (tool === 'select') return 'default';
  return 'crosshair';
}

export function Stage() {
  const canvasRef = useStageCanvas();
  const rootRef = useRef<HTMLDivElement>(null);
  const tool = useEditor((s) => s.tool);
  const spaceHeld = useEditor((s) => s.spaceHeld);

  useEffect(function listenToWheel() {
    // React attaches passive wheel listeners, which cannot stop page zoom.
    const root = rootRef.current as HTMLDivElement;
    root.addEventListener('wheel', handleWheel, { passive: false });
    window.addEventListener('keydown', trackCtrl);
    window.addEventListener('keyup', trackCtrl);
    return function stop() {
      root.removeEventListener('wheel', handleWheel);
      window.removeEventListener('keydown', trackCtrl);
      window.removeEventListener('keyup', trackCtrl);
    };
  }, []);

  return (
    <div
      ref={rootRef}
      className="stage"
      style={{ cursor: spaceHeld ? 'grab' : cursorFor(tool) }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => cancelGesture()}
      onDoubleClick={onDoubleClick}
      onContextMenu={openMenu}
      onDragOver={(e: DragEvent) => e.preventDefault()}
      onDrop={handleDrop}
    >
      <Ambient />
      <Page />
      <canvas ref={canvasRef} className="stage__canvas" />
      <Hint />
      <Overlay />
      <TextEditor />
      <BrushCursor />
    </div>
  );
}

/** Only the shadow of the sheet; everything on it is painted on the canvas. */
function Page() {
  const view = useEditor((s) => s.view);
  const w = useEditor((s) => s.doc.w);
  const h = useEditor((s) => s.doc.h);
  const sheet = sheetRect(view, { w, h });
  return (
    <div
      className="stage__page"
      style={{ transform: `translate(${sheet.x}px, ${sheet.y}px)`, width: sheet.w, height: sheet.h }}
    />
  );
}

function Hint() {
  const isEmpty = useEditor((s) => !s.doc.elements.length && !s.draft && !s.editingId && s.doc.background.visible);
  const isWhite = useEditor((s) => s.doc.background.color === '#ffffff');
  const view = useEditor((s) => s.view);
  const doc = useEditor((s) => s.doc);
  if (!isEmpty || !isWhite || doc.w * view.zoom < 380 || doc.h * view.zoom < 160) return null;
  return (
    <div
      className="stage__hint"
      style={{ left: view.x + (doc.w * view.zoom) / 2, top: view.y + (doc.h * view.zoom) / 2 }}
    >
      <p>
        Paste a screenshot <kbd>{formatShortcut('mod+V')}</kbd>
      </p>
      <p>or just start drawing</p>
    </div>
  );
}


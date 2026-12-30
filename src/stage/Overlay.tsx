import { isLine, lineEndpoints, unionRects } from '../lib/geometry';
import { useEditor, type View } from '../store/editor';
import type { HandleId, PaintElement, Point, Rect } from '../types';

const CORNERS: HandleId[] = ['nw', 'ne', 'se', 'sw'];
const EDGES: HandleId[] = ['n', 'e', 's', 'w'];
const CURSORS: Record<string, string> = {
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize',
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
};

function toScreen(view: View, r: Rect): Rect {
  return { x: view.x + r.x * view.zoom, y: view.y + r.y * view.zoom, w: r.w * view.zoom, h: r.h * view.zoom };
}

function boxStyle(r: Rect) {
  return { transform: `translate(${r.x}px, ${r.y}px)`, width: r.w, height: r.h };
}

function handlePosition(r: Rect, handle: HandleId): Point {
  return {
    x: handle.includes('w') ? r.x : handle.includes('e') ? r.x + r.w : r.x + r.w / 2,
    y: handle.includes('n') ? r.y : handle.includes('s') ? r.y + r.h : r.y + r.h / 2,
  };
}

export function Overlay() {
  return (
    <div className="overlay">
      <CanvasHandles />
      <SelectionBox />
      <AreaBox />
    </div>
  );
}

/** Paint-style grips just outside the sheet that extend or trim the canvas. */
function CanvasHandles() {
  const view = useEditor((s) => s.view);
  const w = useEditor((s) => s.doc.w);
  const h = useEditor((s) => s.doc.h);
  const resizing = useEditor((s) => s.canvasResizing);
  const sheet = toScreen(view, { x: 0, y: 0, w, h });
  const stage = useEditor((s) => s.stage);
  // The badge follows the corner, but never leaves the window.
  const badge = { x: Math.min(sheet.x + sheet.w, stage.w - 110), y: Math.min(sheet.y + sheet.h, stage.h - 90) };
  const gap = 11;
  const outer = { x: sheet.x - gap, y: sheet.y - gap, w: sheet.w + gap * 2, h: sheet.h + gap * 2 };

  return (
    <>
      {[...EDGES, ...CORNERS].map(function renderHandle(handle) {
        const p = handlePosition(outer, handle);
        return (
          <div
            key={handle}
            data-canvas-handle={handle}
            className={`canvas-handle canvas-handle--${handle.length === 2 ? 'corner' : handle}`}
            style={{ transform: `translate(${p.x}px, ${p.y}px)`, cursor: CURSORS[handle] }}
          />
        );
      })}
      {resizing && (
        <div className="size-badge" style={{ transform: `translate(${badge.x}px, ${badge.y}px)` }}>
          {w} × {h}
        </div>
      )}
    </>
  );
}

function SelectionBox() {
  const view = useEditor((s) => s.view);
  const selection = useEditor((s) => s.selection);
  const elements = useEditor((s) => s.doc.elements);
  const draft = useEditor((s) => s.draft);
  const picked = elements.filter((el) => selection.includes(el.id) && !el.hidden);
  const bounds = unionRects(picked);
  const isMarquee = draft?.kind === 'marquee';

  return (
    <>
      {bounds && picked.length === 1 && isLine(picked[0]) ? (
        <LineHandles el={picked[0]} view={view} />
      ) : (
        <>
          {picked.length > 1 &&
            picked.map((el) => <div key={el.id} className="outline outline--thin" style={boxStyle(toScreen(view, el))} />)}
          {bounds && <ResizeBox rect={toScreen(view, bounds)} picked={picked} hideHandles={isMarquee} />}
        </>
      )}
      {isMarquee && <div className="marquee" style={boxStyle(toScreen(view, draft.rect))} />}
    </>
  );
}

function ResizeBox({ rect, picked, hideHandles }: { rect: Rect; picked: PaintElement[]; hideHandles: boolean }) {
  const isLocked = picked.some((el) => el.locked);
  const cornersOnly = picked.length > 1 || picked[0].type === 'text';
  const handles: HandleId[] = [];
  if (!isLocked && !hideHandles) {
    if (!cornersOnly) {
      if (rect.w > 44) handles.push('n', 's');
      if (rect.h > 44) handles.push('e', 'w');
    }
    handles.push(...CORNERS);
  }
  return (
    <>
      <div className={`outline${isLocked ? ' outline--locked' : ''}`} style={boxStyle(rect)} />
      {handles.map(function renderHandle(handle) {
        const p = handlePosition(rect, handle);
        return (
          <div
            key={handle}
            data-handle={handle}
            className="handle"
            style={{ transform: `translate(${p.x}px, ${p.y}px)`, cursor: CURSORS[handle] }}
          />
        );
      })}
    </>
  );
}

function LineHandles({ el, view }: { el: PaintElement; view: View }) {
  if (el.locked) return null;
  return lineEndpoints(el).map(function renderHandle(p, i) {
    return (
      <div
        key={i}
        data-handle={i ? 'p2' : 'p1'}
        className="handle handle--round"
        style={{
          transform: `translate(${view.x + p.x * view.zoom}px, ${view.y + p.y * view.zoom}px)`,
          cursor: 'move',
        }}
      />
    );
  });
}

function AreaBox() {
  const view = useEditor((s) => s.view);
  const area = useEditor((s) => s.area);
  if (!area) return null;
  const r = toScreen(view, area);
  return (
    <svg className="area" style={boxStyle(r)} width={r.w} height={r.h}>
      <rect className="area__back" x="0.5" y="0.5" width={Math.max(0, r.w - 1)} height={Math.max(0, r.h - 1)} />
      <rect className="area__dash" x="0.5" y="0.5" width={Math.max(0, r.w - 1)} height={Math.max(0, r.h - 1)} />
    </svg>
  );
}

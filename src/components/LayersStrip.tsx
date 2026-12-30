import { Eye, EyeOff, Lock, Plus } from 'lucide-react';
import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { get2d } from '../lib/assets';
import { renderElement } from '../lib/render';
import { SHAPES } from '../lib/shapes';
import { finishText, moveLayer, openFiles, toggleBackground, toggleHidden } from '../store/actions';
import { getState, setState, useEditor } from '../store/editor';
import type { PaintElement } from '../types';
import { IconButton } from './IconButton';

const THUMB = { w: 60, h: 44 };
const ROW = 52;

function layerName(el: PaintElement) {
  if (el.type === 'image') return 'Image';
  if (el.type === 'drawing') return el.highlighter ? 'Highlight' : 'Drawing';
  if (el.type === 'text') return el.text.split('\n')[0].slice(0, 24) || 'Text';
  return SHAPES.find((shape) => shape.id === el.shape)?.name ?? 'Shape';
}

type PickMode = 'single' | 'toggle' | 'range';

/** Where a Shift+click range starts: the last layer picked without Shift. */
let anchorId: string | null = null;

function pickLayer(id: string, mode: PickMode) {
  finishText();
  const { selection, doc } = getState();
  let next = [id];
  if (mode === 'toggle') {
    next = selection.includes(id) ? selection.filter((other) => other !== id) : [...selection, id];
  } else if (mode === 'range') {
    const ids = doc.elements.map((el) => el.id);
    // A selection made on the canvas has no anchor of its own yet.
    const start = anchorId && selection.includes(anchorId) ? anchorId : (selection[0] ?? id);
    const [from, to] = [ids.indexOf(start), ids.indexOf(id)].sort((x, y) => x - y);
    next = ids.slice(from, to + 1);
    anchorId = start;
  }
  if (mode !== 'range') anchorId = id;
  setState({ tool: 'select', area: null, selection: next });
}

function pickMode(e: MouseEvent): PickMode {
  if (e.shiftKey) return 'range';
  return e.metaKey || e.ctrlKey ? 'toggle' : 'single';
}

export function LayersStrip() {
  const isOpen = useEditor((s) => s.layersOpen);
  const elements = useEditor((s) => s.doc.elements);
  const selection = useEditor((s) => s.selection);
  const [drag, setDrag] = useState<{ id: string; dy: number; index: number } | null>(null);
  if (!isOpen) return null;

  const topDown = [...elements].reverse();

  function startDrag(e: PointerEvent, el: PaintElement, row: number) {
    if (e.button !== 0 || (e.target as HTMLElement).closest('.layer__eye')) return;
    const startY = e.clientY;
    const target = e.currentTarget as HTMLElement;
    let index = row;
    let moved = false;

    function move(ev: globalThis.PointerEvent) {
      const dy = ev.clientY - startY;
      if (!moved) {
        if (Math.abs(dy) < 5) return;
        moved = true;
        // Capturing sooner would swallow plain clicks on the thumbnail.
        target.setPointerCapture(ev.pointerId);
      }
      index = Math.max(0, Math.min(topDown.length - 1, row + Math.round(dy / ROW)));
      setDrag({ id: el.id, dy, index });
    }
    function end() {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      setDrag(null);
      if (moved && index !== row) moveLayer(el.id, topDown.length - 1 - index);
    }
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  function rowOffset(id: string, row: number) {
    if (!drag) return 0;
    if (drag.id === id) return drag.dy;
    const from = topDown.findIndex((el) => el.id === drag.id);
    if (row > from && row <= drag.index) return -ROW;
    if (row < from && row >= drag.index) return ROW;
    return 0;
  }

  return (
    <aside className="panel layers" aria-label="Layers">
      <IconButton label="Add image" tip="left" onClick={openFiles} className="layers__add">
        <Plus size={18} strokeWidth={1.75} />
      </IconButton>
      <div className="layers__list">
        {topDown.map((el, row) => (
          <Layer
            key={el.id}
            el={el}
            isSelected={selection.includes(el.id)}
            isDragged={drag?.id === el.id}
            offset={rowOffset(el.id, row)}
            isSettling={!drag}
            onPointerDown={(e) => startDrag(e, el, row)}
          />
        ))}
      </div>
      <BackgroundLayer />
    </aside>
  );
}

interface LayerProps {
  el: PaintElement;
  isSelected: boolean;
  isDragged: boolean;
  isSettling: boolean;
  offset: number;
  onPointerDown: (e: PointerEvent) => void;
}

function Layer({ el, isSelected, isDragged, isSettling, offset, onPointerDown }: LayerProps) {
  const name = layerName(el);

  function openMenu(e: MouseEvent) {
    e.preventDefault();
    if (!getState().selection.includes(el.id)) pickLayer(el.id, 'single');
    setState({ menu: { x: e.clientX, y: e.clientY, target: 'element' }, popover: null });
  }

  return (
    <div
      className={`layer ${isSelected ? 'is-selected' : ''} ${el.hidden ? 'is-hidden' : ''} ${isDragged ? 'is-dragged' : ''}`}
      style={{ transform: `translateY(${offset}px)`, transition: isDragged || isSettling ? 'none' : undefined }}
      onPointerDown={onPointerDown}
      onContextMenu={openMenu}
    >
      <button
        type="button"
        className="layer__pick"
        aria-label={name}
        aria-pressed={isSelected}
        title={name}
        onClick={(e) => pickLayer(el.id, pickMode(e))}
      >
        <Thumb el={el} />
      </button>
      <button
        type="button"
        className={`layer__eye ${el.hidden ? 'is-visible' : ''}`}
        aria-label={el.hidden ? `Show: ${name}` : `Hide: ${name}`}
        onClick={() => toggleHidden([el.id])}
      >
        {el.hidden ? <EyeOff size={13} /> : <Eye size={13} />}
      </button>
      {el.locked && <Lock className="layer__lock" size={11} strokeWidth={2.500} />}
    </div>
  );
}

function BackgroundLayer() {
  const background = useEditor((s) => s.doc.background);
  return (
    <button
      type="button"
      className={`layer layer--background ${background.visible ? '' : 'is-hidden'}`}
      aria-label={background.visible ? 'Hide background' : 'Show background'}
      aria-pressed={background.visible}
      title={background.visible ? 'Background. Click to make it transparent' : 'The background is transparent. Click to bring it back'}
      onClick={toggleBackground}
    >
      <span className="layer__sheet" style={{ background: background.visible ? background.color : undefined }} />
      <span className={`layer__eye ${background.visible ? '' : 'is-visible'}`}>
        {background.visible ? <Eye size={13} /> : <EyeOff size={13} />}
      </span>
    </button>
  );
}

function Thumb({ el }: { el: PaintElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(
    function draw() {
      const canvas = ref.current as HTMLCanvasElement;
      const ctx = get2d(canvas);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const pad = el.type === 'image' ? 0 : 8;
      const scale = Math.min((canvas.width - pad * 2) / (el.w || 1), (canvas.height - pad * 2) / (el.h || 1), 2);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.scale(scale, scale);
      ctx.translate(-el.x - el.w / 2, -el.y - el.h / 2);
      ctx.imageSmoothingQuality = 'medium';
      renderElement(ctx, el);
    },
    [el],
  );
  return <canvas ref={ref} width={THUMB.w * 2} height={THUMB.h * 2} style={{ width: THUMB.w, height: THUMB.h }} />;
}

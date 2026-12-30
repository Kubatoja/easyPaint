import { CircleHelp, Maximize, Minus, Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { clamp } from '../lib/geometry';
import { setCanvasSize } from '../store/actions';
import { setState, useEditor } from '../store/editor';
import { fitView, MAX_ZOOM, MIN_ZOOM, zoomStep, zoomTo } from '../store/view';
import { IconButton } from './IconButton';
import { Slider } from './Slider';

const ICON = { size: 16, strokeWidth: 1.9 };

export function CanvasSize() {
  const w = useEditor((s) => s.doc.w);
  const h = useEditor((s) => s.doc.h);
  const isOpen = useEditor((s) => s.popover === 'canvasSize');
  return (
    <div className="panel status__size" data-popover>
      <button
        type="button"
        className="text-button"
        aria-label="Resize canvas"
        aria-expanded={isOpen}
        onClick={() => setState({ popover: isOpen ? null : 'canvasSize' })}
      >
        {w} × {h} px
      </button>
      {isOpen && <SizeForm key={`${w}x${h}`} w={w} h={h} />}
    </div>
  );
}

function SizeForm({ w, h }: { w: number; h: number }) {
  const [width, setWidth] = useState(String(w));
  const [height, setHeight] = useState(String(h));

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const parse = (value: string, fallback: number) => clamp(Math.round(Number(value)) || fallback, 1, 16000);
    setCanvasSize(parse(width, w), parse(height, h));
    setState({ popover: null });
  }

  return (
    <form className="popover popover--above size-form" onSubmit={handleSubmit}>
      <label className="field">
        <span>Width</span>
        <input inputMode="numeric" value={width} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setWidth(e.target.value)} />
      </label>
      <label className="field">
        <span>Height</span>
        <input inputMode="numeric" value={height} onFocus={(e) => e.target.select()} onChange={(e) => setHeight(e.target.value)} />
      </label>
      <button type="submit" className="copy-button">
        Resize
      </button>
    </form>
  );
}

export function ZoomBar() {
  const zoom = useEditor((s) => s.view.zoom);
  // Logarithmic track: every step of the knob feels like the same change.
  const position = (Math.log(zoom / MIN_ZOOM) / Math.log(MAX_ZOOM / MIN_ZOOM)) * 100;
  return (
    <div className="panel zoom">
      <IconButton label="Zoom out" shortcut="mod+-" tip="above" onClick={() => zoomStep(-1)}>
        <Minus {...ICON} />
      </IconButton>
      <Slider
        label="Zoom"
        value={position}
        valueText={`${Math.round(zoom * 100)}%`}
        min={0}
        max={100}
        step={0.5}
        onChange={(value) => zoomTo(MIN_ZOOM * Math.pow(MAX_ZOOM / MIN_ZOOM, value / 100))}
      />
      <IconButton label="Zoom in" shortcut="mod++" tip="above" onClick={() => zoomStep(1)}>
        <Plus {...ICON} />
      </IconButton>
      <button type="button" className="text-button zoom__value" title="Show at 100%" onClick={() => zoomTo(1)}>
        {Math.round(zoom * 100)}%
      </button>
      <IconButton label="Fit to window" shortcut="mod+0" tip="above" onClick={() => fitView()}>
        <Maximize {...ICON} />
      </IconButton>
      <IconButton label="Keyboard shortcuts" shortcut="?" tip="above" onClick={() => setState({ popover: 'shortcuts' })}>
        <CircleHelp {...ICON} />
      </IconButton>
    </div>
  );
}

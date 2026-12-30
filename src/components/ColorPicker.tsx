import { useEffect, useState, type PointerEvent } from 'react';
import { hexToHsv, hsvToHex, parseHex, type Hsv } from '../lib/color';
import { clamp } from '../lib/geometry';
import { activeColor, setColor } from '../store/actions';
import { begin, commit, useEditor } from '../store/editor';
import { Slider } from './Slider';

const EXTRA = [
  '#7a1712', '#8a4b08', '#7c6200', '#1c6b32', '#155e75', '#0a3d7a', '#4c1d72', '#3a3a3c',
  '#ffb3ae', '#ffd7a3', '#fff0a8', '#b8efc6', '#b9e5f7', '#b0d5ff', '#e2c4f3', '#d1d1d6',
];

export function ColorPicker() {
  const color = useEditor(activeColor);
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(color));
  const [hex, setHex] = useState(color);

  useEffect(
    function followOutsideChanges() {
      setHex(color);
      // Keep the hue while dragging through greys, where it cannot be derived back.
      setHsv((current) => (hsvToHex(current) === color ? current : hexToHsv(color)));
    },
    [color],
  );

  function apply(next: Hsv) {
    setHsv(next);
    setColor(hsvToHex(next));
  }

  function pickFromField(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    apply({
      h: hsv.h,
      s: clamp((e.clientX - box.left) / box.width, 0, 1),
      v: 1 - clamp((e.clientY - box.top) / box.height, 0, 1),
    });
  }

  function handleHex(value: string) {
    setHex(value);
    const parsed = parseHex(value);
    if (parsed && value.replace('#', '').length === 6) setColor(parsed);
  }

  return (
    <div className="popover color-picker">
      <div
        className="color-picker__field"
        style={{ '--hue': `hsl(${hsv.h} 100% 50%)` } as React.CSSProperties}
        onPointerDown={function start(e) {
          e.currentTarget.setPointerCapture(e.pointerId);
          begin();
          pickFromField(e);
        }}
        onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && pickFromField(e)}
        onLostPointerCapture={commit}
      >
        <span
          className="color-picker__thumb"
          style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: color }}
        />
      </div>
      <Slider
        className="slider--hue"
        label="Hue"
        value={hsv.h}
        min={0}
        max={359}
        onStart={begin}
        onChange={(h) => apply({ ...hsv, h })}
        onEnd={commit}
      />
      <div className="color-picker__grid">
        {EXTRA.map((value) => (
          <button
            key={value}
            type="button"
            className={`swatch ${color === value ? 'is-active' : ''}`}
            style={{ '--swatch': value } as React.CSSProperties}
            aria-label={value}
            onClick={() => setColor(value)}
          />
        ))}
      </div>
      <label className="field">
        <span>Hex</span>
        <input
          value={hex}
          maxLength={7}
          spellCheck={false}
          onChange={(e) => handleHex(e.target.value)}
          onBlur={() => setHex(color)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </label>
    </div>
  );
}

import { activeColor, activeOpacity, activeSize, activeSizeKey, setOpacity, setSize } from '../store/actions';
import { begin, commit, SIZE_RANGE, useEditor } from '../store/editor';
import { Slider } from './Slider';

/** Size and opacity on the left edge, exactly where Paint keeps them. */
export function SizeRail() {
  const sizeKey = useEditor(activeSizeKey);
  const size = useEditor(activeSize);
  const opacity = useEditor(activeOpacity);
  const color = useEditor(activeColor);
  if (!sizeKey && opacity === null) return null;

  const [min, max] = sizeKey ? SIZE_RANGE[sizeKey] : [1, 1];
  const dot = 3 + Math.sqrt((size - min) / (max - min || 1)) * 21;

  return (
    <aside className="panel rail">
      {sizeKey && (
        <div className="rail__group">
          <div className="rail__preview" aria-hidden>
            {sizeKey === 'text' ? (
              <span className="rail__letter" style={{ fontSize: 11 + dot * 0.55 }}>
                A
              </span>
            ) : (
              <span
                className={`rail__dot ${sizeKey === 'eraser' ? 'rail__dot--eraser' : ''}`}
                style={{ width: dot, height: dot, background: sizeKey === 'eraser' ? undefined : color, opacity: opacity ?? 1 }}
              />
            )}
          </div>
          <Slider
            vertical
            label="Size"
            value={size}
            min={min}
            max={max}
            curve={2}
            onStart={begin}
            onChange={setSize}
            onEnd={commit}
          />
          <output>{size}</output>
        </div>
      )}
      {opacity !== null && (
        <div className="rail__group">
          <Slider
            vertical
            className="slider--opacity"
            label="Opacity"
            value={Math.round(opacity * 100)}
            valueText={`${Math.round(opacity * 100)}%`}
            min={5}
            max={100}
            step={5}
            onStart={begin}
            onChange={(value) => setOpacity(value / 100)}
            onEnd={commit}
          />
          <output>{Math.round(opacity * 100)}%</output>
        </div>
      )}
    </aside>
  );
}

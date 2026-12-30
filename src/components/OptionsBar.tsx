import type { ReactNode } from 'react';
import { copy, cut } from '../lib/clipboard';
import { FONTS } from '../lib/text';
import { cropToSelection, deleteSelection, mergeSelection, setShapeFill, setTextStyle } from '../store/actions';
import { focusedElement, setState, useEditor } from '../store/editor';
import type { FontId, ShapeFill } from '../types';

interface SegmentProps<T> {
  label: string;
  value: T;
  options: { value: T; label: string; content?: ReactNode }[];
  onChange: (value: T) => void;
}

function Segment<T extends string | boolean | null>({ label, value, options, onChange }: SegmentProps<T>) {
  return (
    <div className="segment" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          className={value === option.value ? 'is-active' : ''}
          aria-pressed={value === option.value}
          aria-label={option.label}
          title={option.content ? option.label : undefined}
          onClick={() => onChange(option.value)}
        >
          {option.content ?? option.label}
        </button>
      ))}
    </div>
  );
}

const FILLS: { value: ShapeFill; label: string }[] = [
  { value: null, label: 'Outline' },
  { value: 'tint', label: 'Tinted' },
  { value: 'solid', label: 'Solid' },
];

const FONT_OPTIONS = (Object.keys(FONTS) as FontId[]).map(function toOption(id) {
  return { value: id, label: FONTS[id].label, content: <span style={{ fontFamily: FONTS[id].stack }}>Ag</span> };
});

/** Options of whatever is being used right now; hidden when there are none. */
export function OptionsBar() {
  const content = useOptions();
  return content && <div className="panel options">{content}</div>;
}

function useOptions(): ReactNode {
  const tool = useEditor((s) => s.tool);
  const shape = useEditor((s) => s.shape);
  const hasArea = useEditor((s) => s.area !== null);
  const focused = useEditor(focusedElement);
  const count = useEditor((s) => s.selection.length);
  if (hasArea) return <AreaOptions />;
  if (count > 1) return <LayersOptions count={count} />;
  if (focused?.type === 'text' || (!focused && tool === 'text')) return <TextOptions />;
  if (focused?.type === 'shape') {
    return focused.shape === 'line' || focused.shape === 'arrow' ? null : <FillOptions />;
  }
  if (tool === 'shape') return shape === 'line' || shape === 'arrow' ? null : <FillOptions />;
  if (tool === 'eraser') return <EraserOptions />;
  return null;
}

function AreaOptions() {
  return (
    <div className="actions">
      <button type="button" onClick={cropToSelection}>
        Crop
      </button>
      <button type="button" onClick={copy}>
        Copy
      </button>
      <button type="button" onClick={cut}>
        Cut
      </button>
    </div>
  );
}

function LayersOptions({ count }: { count: number }) {
  return (
    <div className="actions">
      <span className="actions__label">{count} layers</span>
      <button type="button" onClick={mergeSelection}>
        Merge
      </button>
      <button type="button" onClick={deleteSelection}>
        Delete
      </button>
    </div>
  );
}

function FillOptions() {
  const focused = useEditor(focusedElement);
  const fill = useEditor((s) => s.shapeFill);
  return (
    <Segment
      label="Fill"
      value={focused?.type === 'shape' ? focused.fill : fill}
      options={FILLS}
      onChange={setShapeFill}
    />
  );
}

function EraserOptions() {
  const everything = useEditor((s) => s.eraseEverything);
  return (
    <Segment
      label="What to erase"
      value={everything}
      options={[
        { value: false, label: 'Drawings only' },
        { value: true, label: 'Everything' },
      ]}
      onChange={(value) => setState({ eraseEverything: value })}
    />
  );
}

function TextOptions() {
  const defaults = useEditor((s) => s.textStyle);
  const focused = useEditor(focusedElement);
  const { font, bold, background } = focused?.type === 'text' ? focused : defaults;
  return (
    <>
      <Segment label="Typeface" value={font} options={FONT_OPTIONS} onChange={(value) => setTextStyle({ font: value })} />
      <div className="actions">
        <button
          type="button"
          className={bold ? 'is-active' : ''}
          aria-pressed={bold}
          onClick={() => setTextStyle({ bold: !bold })}
        >
          <b>Bold</b>
        </button>
        <button
          type="button"
          className={background ? 'is-active' : ''}
          aria-pressed={background}
          onClick={() => setTextStyle({ background: !background })}
        >
          Background
        </button>
      </div>
    </>
  );
}

import {
  BoxSelect,
  Copy,
  Download,
  Eraser,
  FilePlus2,
  FolderOpen,
  Highlighter,
  Layers,
  MousePointer2,
  PaintBucket,
  Pencil,
  Pipette,
  Redo2,
  Type,
  Undo2,
  type LucideIcon,
} from 'lucide-react';
import { copy } from '../lib/clipboard';
import { PALETTE } from '../lib/color';
import { formatShortcut } from '../lib/platform';
import { SHAPES } from '../lib/shapes';
import { activeColor, clearSelection, newCanvas, openFiles, redo, saveAs, setColor, setTool, undo } from '../store/actions';
import { setState, useEditor } from '../store/editor';
import type { ToolId } from '../types';
import { ColorPicker } from './ColorPicker';
import { IconButton } from './IconButton';
import { ShapeIcon } from './ShapeIcon';

const ICON = { size: 18, strokeWidth: 1.75 };

const TOOLS: { id: ToolId; label: string; shortcut: string; icon: LucideIcon }[] = [
  { id: 'select', label: 'Select', shortcut: 'V', icon: MousePointer2 },
  { id: 'area', label: 'Select area', shortcut: 'M', icon: BoxSelect },
  { id: 'pencil', label: 'Pencil', shortcut: 'P', icon: Pencil },
  { id: 'highlighter', label: 'Highlighter', shortcut: 'H', icon: Highlighter },
  { id: 'eraser', label: 'Eraser', shortcut: 'E', icon: Eraser },
  { id: 'fill', label: 'Fill', shortcut: 'G', icon: PaintBucket },
  { id: 'pipette', label: 'Eyedropper', shortcut: 'I', icon: Pipette },
  { id: 'text', label: 'Text', shortcut: 'T', icon: Type },
];

function copyEverything() {
  clearSelection();
  void copy();
}

export function Toolbar() {
  return (
    <header className="toolbar">
      <div className="toolbar__start">
        <img className="toolbar__logo" src={`${import.meta.env.BASE_URL}icon-192.png?v=3`} alt="easyPaint" draggable={false} />
        <FileGroup />
      </div>
      <div className="panel toolbar__center">
        <ToolGroup />
        <span className="divider" />
        <ColorGroup />
      </div>
      <OutputGroup />
    </header>
  );
}

function FileGroup() {
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  return (
    <div className="panel">
      <IconButton label="New canvas" shortcut="N" onClick={newCanvas}>
        <FilePlus2 {...ICON} />
      </IconButton>
      <IconButton label="Open image" shortcut="mod+O" onClick={openFiles}>
        <FolderOpen {...ICON} />
      </IconButton>
      <IconButton label="Save as…" shortcut="mod+S" onClick={saveAs}>
        <Download {...ICON} />
      </IconButton>
      <span className="divider" />
      <IconButton label="Undo" shortcut="mod+Z" onClick={undo} disabled={!canUndo}>
        <Undo2 {...ICON} />
      </IconButton>
      <IconButton label="Redo" shortcut="mod+shift+Z" onClick={redo} disabled={!canRedo}>
        <Redo2 {...ICON} />
      </IconButton>
    </div>
  );
}

function ToolGroup() {
  const tool = useEditor((s) => s.tool);
  const shape = useEditor((s) => s.shape);
  const isOpen = useEditor((s) => s.popover === 'shapes');

  function handleShapes() {
    if (!isOpen) setTool('shape');
    setState({ popover: isOpen ? null : 'shapes' });
  }

  return (
    <>
      {TOOLS.map(({ id, label, shortcut, icon: Icon }) => (
        <IconButton key={id} label={label} shortcut={shortcut} active={tool === id} onClick={() => setTool(id)}>
          <Icon {...ICON} />
        </IconButton>
      ))}
      <div className="anchor" data-popover>
        <IconButton label="Shapes" active={tool === 'shape'} aria-expanded={isOpen} onClick={handleShapes} className="shape-button">
          <ShapeIcon shape={shape} />
          <span className="chevron" />
        </IconButton>
        {isOpen && (
          <div className="popover shapes">
            {SHAPES.map(({ id, name, shortcut }) => (
              <IconButton key={id} label={name} shortcut={shortcut} active={shape === id} onClick={() => setTool('shape', id)}>
                <ShapeIcon shape={id} />
              </IconButton>
            ))}
          </div>
        )}
      </div>
    </>
  );
}

function ColorGroup() {
  const color = useEditor(activeColor);
  const isOpen = useEditor((s) => s.popover === 'color');
  const isCustom = !PALETTE.some((entry) => entry.value === color);
  return (
    <div className="colors">
      {PALETTE.map(({ name, value }, i) => (
        <button
          key={value}
          type="button"
          className={`swatch ${color === value ? 'is-active' : ''}`}
          style={{ '--swatch': value } as React.CSSProperties}
          aria-label={name}
          aria-pressed={color === value}
          onClick={() => setColor(value)}
        >
          <span className="tip tip--below" aria-hidden>
            {name}
            <kbd>{(i + 1) % 10}</kbd>
          </span>
        </button>
      ))}
      <div className="anchor" data-popover>
        <button
          type="button"
          className={`swatch swatch--custom ${isCustom ? 'is-active' : ''}`}
          style={{ '--swatch': color } as React.CSSProperties}
          aria-label="Custom color"
          aria-expanded={isOpen}
          onClick={() => setState({ popover: isOpen ? null : 'color' })}
        >
          {!isOpen && (
            <span className="tip tip--below" aria-hidden>
              Custom color
            </span>
          )}
        </button>
        {isOpen && <ColorPicker />}
      </div>
    </div>
  );
}

function OutputGroup() {
  const layersOpen = useEditor((s) => s.layersOpen);
  return (
    <div className="panel toolbar__output">
      <IconButton label="Layers" active={layersOpen} onClick={() => setState({ layersOpen: !layersOpen })}>
        <Layers {...ICON} />
      </IconButton>
      <button type="button" className="copy-button" onClick={copyEverything} title={`Whole canvas to the clipboard (${formatShortcut('mod+C')} with nothing selected)`}>
        <Copy size={15} strokeWidth={2} />
        Copy
      </button>
    </div>
  );
}

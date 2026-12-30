import { formatShortcut } from '../lib/platform';
import { setState, useEditor } from '../store/editor';

const GROUPS: { title: string; rows: [string, string[]][] }[] = [
  {
    title: 'Tools',
    rows: [
      ['Select', ['V']],
      ['Select area', ['M']],
      ['Pencil', ['P', 'B']],
      ['Highlighter', ['H']],
      ['Eraser', ['E']],
      ['Fill', ['G']],
      ['Eyedropper', ['I']],
      ['Text', ['T']],
      ['Line', ['L']],
      ['Arrow', ['A']],
      ['Rectangle', ['R']],
      ['Ellipse', ['O']],
    ],
  },
  {
    title: 'Clipboard and editing',
    rows: [
      ['Copy (whole canvas if nothing is selected)', ['mod+C']],
      ['Cut', ['mod+X']],
      ['Paste', ['mod+V']],
      ['Select all', ['mod+A']],
      ['Duplicate', ['mod+D']],
      ['Crop', ['mod+shift+X']],
      ['Undo', ['mod+Z']],
      ['Redo', ['mod+shift+Z', 'mod+Y']],
      ['Layer up, down', ['mod+]', 'mod+[']],
      ['Pick a range of layers, single ones', ['shift', 'mod']],
      ['Merge layers', ['mod+E']],
      ['Delete', ['del']],
      ['Deselect', ['Esc']],
    ],
  },
  {
    title: 'Canvas and drawing',
    rows: [
      ['Toolbar color', ['1…9', '0']],
      ['Smaller, larger brush', ['[', ']']],
      ['Straight line, equal sides', ['shift']],
      ['Drag a copy', ['alt']],
      ['Pan the view', ['Space']],
      ['Zoom in, out', ['mod++', 'mod+-']],
      ['Fit to window', ['mod+0']],
      ['Show at 100%', ['mod+1']],
      ['New canvas', ['N']],
      ['Open image', ['mod+O']],
      ['Save PNG', ['mod+S']],
    ],
  },
];

function close() {
  setState({ popover: null });
}

export function ShortcutsSheet() {
  const isOpen = useEditor((s) => s.popover === 'shortcuts');
  if (!isOpen) return null;
  return (
    <div className="sheet-layer" onPointerDown={(e) => e.target === e.currentTarget && close()}>
      <div className="sheet" role="dialog" aria-label="Keyboard shortcuts" data-popover>
        <div className="sheet__columns">
          {GROUPS.map((group) => (
            <section key={group.title}>
              <h2>{group.title}</h2>
              <dl>
                {group.rows.map(([name, keys]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>
                      {keys.map((key) => (
                        <kbd key={key}>{formatShortcut(key)}</kbd>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
        <footer>
          <small>Made by Jakub Błaszczyk, 2026</small>
          <button type="button" className="copy-button" onClick={close} autoFocus>
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { copy, cut, pasteFromMenu } from '../lib/clipboard';
import { formatShortcut } from '../lib/platform';
import {
  cropToSelection,
  deleteSelection,
  duplicateSelection,
  editText,
  fitCanvasToContent,
  mergeSelection,
  newCanvas,
  reorderSelection,
  savePng,
  selectAll,
  toggleBackground,
  toggleHidden,
  toggleLocked,
} from '../store/actions';
import { getState, selectedElements, setState, useEditor, type MenuState } from '../store/editor';
import { screenToDoc } from '../store/view';

interface MenuItem {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  run: () => void;
}

type MenuEntry = MenuItem | 'separator';

function buildMenu(menu: MenuState): MenuEntry[] {
  const s = getState();
  const at = screenToDoc(menu);
  const paste: MenuItem = { label: 'Paste', shortcut: 'mod+V', run: () => void pasteFromMenu(at) };
  const cutItem: MenuItem = { label: 'Cut', shortcut: 'mod+X', run: () => void cut() };
  const copyItem: MenuItem = { label: 'Copy', shortcut: 'mod+C', run: () => void copy() };

  if (menu.target === 'area') {
    return [
      cutItem,
      copyItem,
      paste,
      'separator',
      { label: 'Crop to selection', shortcut: 'mod+shift+X', run: cropToSelection },
      { label: 'Delete contents', shortcut: 'del', run: deleteSelection },
    ];
  }

  if (menu.target === 'element') {
    const elements = selectedElements();
    const single = elements.length === 1 ? elements[0] : null;
    const index = single ? s.doc.elements.indexOf(single) : -1;
    const isLocked = elements.every((el) => el.locked);
    return [
      cutItem,
      copyItem,
      paste,
      { label: 'Duplicate', shortcut: 'mod+D', run: duplicateSelection },
      ...(elements.length > 1 ? [{ label: `Merge ${elements.length} layers`, shortcut: 'mod+E', run: mergeSelection }] : []),
      ...(single?.type === 'text'
        ? (['separator', { label: 'Edit text', run: () => editText(single.id) }] satisfies MenuEntry[])
        : []),
      'separator',
      { label: 'Bring to front', shortcut: 'mod+shift+]', disabled: index === s.doc.elements.length - 1, run: () => reorderSelection('front') },
      { label: 'Bring forward', shortcut: 'mod+]', disabled: index === s.doc.elements.length - 1, run: () => reorderSelection('forward') },
      { label: 'Send backward', shortcut: 'mod+[', disabled: index === 0, run: () => reorderSelection('backward') },
      { label: 'Send to back', shortcut: 'mod+shift+[', disabled: index === 0, run: () => reorderSelection('back') },
      'separator',
      { label: 'Crop canvas to selection', shortcut: 'mod+shift+X', run: cropToSelection },
      { label: isLocked ? 'Unlock' : 'Lock', run: () => toggleLocked(s.selection) },
      { label: 'Hide', run: () => toggleHidden(s.selection) },
      'separator',
      {
        label: elements.length > 1 ? `Delete ${elements.length} layers` : 'Delete',
        shortcut: 'del',
        run: deleteSelection,
      },
    ];
  }

  const isEmpty = !s.doc.elements.length;
  return [
    paste,
    { label: 'Select all', shortcut: 'mod+A', run: selectAll },
    'separator',
    { label: 'Copy whole canvas', shortcut: 'mod+C', run: () => void copy() },
    { label: 'Cut whole canvas', shortcut: 'mod+X', disabled: isEmpty, run: () => void cut() },
    { label: 'Save PNG', shortcut: 'mod+S', run: () => void savePng() },
    'separator',
    { label: 'Fit canvas to content', disabled: isEmpty, run: fitCanvasToContent },
    { label: s.doc.background.visible ? 'Transparent background' : 'Show background', run: toggleBackground },
    { label: 'New canvas', shortcut: 'N', run: newCanvas },
  ];
}

function closeMenu() {
  setState({ menu: null });
}

export function ContextMenu() {
  const menu = useEditor((s) => s.menu);
  if (!menu) return null;
  return <Menu key={`${menu.x},${menu.y}`} menu={menu} />;
}

function Menu({ menu }: { menu: MenuState }) {
  const ref = useRef<HTMLDivElement>(null);
  const [entries] = useState(() => buildMenu(menu));
  const [position, setPosition] = useState({ x: menu.x, y: menu.y });
  const [active, setActive] = useState(-1);
  const [chosen, setChosen] = useState(-1);

  useLayoutEffect(
    function keepOnScreen() {
      const box = (ref.current as HTMLDivElement).getBoundingClientRect();
      const width = (ref.current as HTMLDivElement).offsetWidth;
      const height = (ref.current as HTMLDivElement).offsetHeight || box.height;
      setPosition({
        x: menu.x + width + 8 > window.innerWidth ? Math.max(8, menu.x - width) : menu.x,
        y: Math.max(8, Math.min(menu.y, window.innerHeight - height - 8)),
      });
      ref.current?.focus();
    },
    [menu],
  );

  function choose(index: number) {
    const entry = entries[index];
    if (!entry || entry === 'separator' || entry.disabled || chosen >= 0) return;
    // The short blink of the picked row, as in macOS menus.
    setChosen(index);
    setTimeout(closeMenu, 90);
    // Runs right away: the clipboard only opens up during the click itself.
    entry.run();
  }

  useEffect(
    function handleKeys() {
      function step(direction: 1 | -1) {
        let next = active;
        do {
          next = (next + direction + entries.length) % entries.length;
        } while (entries[next] === 'separator' || (entries[next] as MenuItem).disabled);
        setActive(next);
      }
      function onKeyDown(e: KeyboardEvent) {
        if (e.key === 'ArrowDown') step(1);
        else if (e.key === 'ArrowUp') step(-1);
        else if (e.key === 'Enter' || e.key === ' ') choose(active);
        else if (e.key === 'Escape') closeMenu();
        else {
          // Any other shortcut closes the menu and works as usual.
          if (!['Meta', 'Control', 'Shift', 'Alt'].includes(e.key)) closeMenu();
          return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
      }
      window.addEventListener('keydown', onKeyDown, true);
      return () => window.removeEventListener('keydown', onKeyDown, true);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [active, entries, chosen],
  );

  return (
    <div
      className="menu-layer"
      onPointerDown={(e) => e.target === e.currentTarget && closeMenu()}
      onContextMenu={function reopen(e) {
        e.preventDefault();
        if (e.target === e.currentTarget) closeMenu();
      }}
    >
      <div
        ref={ref}
        className={`menu ${chosen >= 0 ? 'is-closing' : ''}`}
        role="menu"
        tabIndex={-1}
        style={{ left: position.x, top: position.y }}
        onPointerLeave={() => setActive(-1)}
      >
        {entries.map(function renderEntry(entry, i) {
          if (entry === 'separator') return <hr key={i} />;
          return (
            <button
              key={i}
              type="button"
              role="menuitem"
              tabIndex={-1}
              disabled={entry.disabled}
              className={`${active === i ? 'is-active' : ''} ${chosen === i ? 'is-chosen' : ''}`}
              onPointerEnter={() => setActive(i)}
              onClick={() => choose(i)}
            >
              <span>{entry.label}</span>
              {entry.shortcut && <kbd>{formatShortcut(entry.shortcut)}</kbd>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

import { useEffect } from 'react';
import { copy, cut, handlePasteEvent } from '../lib/clipboard';
import { PALETTE } from '../lib/color';
import { clamp } from '../lib/geometry';
import { isMac } from '../lib/platform';
import { cancelGesture, isGestureActive } from '../stage/gestures';
import {
  activeSize,
  activeSizeKey,
  clearSelection,
  cropToSelection,
  deleteSelection,
  duplicateSelection,
  editText,
  mergeSelection,
  newCanvas,
  nudgeSelection,
  openFiles,
  redo,
  reorderSelection,
  savePng,
  selectAll,
  setColor,
  setSize,
  setTool,
  undo,
} from '../store/actions';
import { focusedElement, getState, setState, SIZE_RANGE } from '../store/editor';
import { fitView, zoomStep, zoomTo } from '../store/view';

const PLAIN: Record<string, () => void> = {
  v: () => setTool('select'),
  m: () => setTool('area'),
  p: () => setTool('pencil'),
  b: () => setTool('pencil'),
  h: () => setTool('highlighter'),
  e: () => setTool('eraser'),
  g: () => setTool('fill'),
  i: () => setTool('pipette'),
  t: () => setTool('text'),
  l: () => setTool('shape', 'line'),
  a: () => setTool('shape', 'arrow'),
  r: () => setTool('shape', 'rect'),
  o: () => setTool('shape', 'ellipse'),
  n: newCanvas,
  '[': () => stepSize(-1),
  ']': () => stepSize(1),
  '?': () => setState((s) => ({ popover: s.popover === 'shortcuts' ? null : 'shortcuts' })),
  delete: deleteSelection,
  backspace: deleteSelection,
  escape: handleEscape,
  enter: handleEnter,
};

const WITH_MOD: Record<string, () => void> = {
  c: () => void copy(),
  x: () => void cut(),
  a: selectAll,
  d: duplicateSelection,
  e: mergeSelection,
  z: undo,
  y: redo,
  s: () => void savePng(),
  o: openFiles,
  '0': () => fitView(),
  '1': () => zoomTo(1),
  '=': () => zoomStep(1),
  '+': () => zoomStep(1),
  '-': () => zoomStep(-1),
  ']': () => reorderSelection('forward'),
  '[': () => reorderSelection('backward'),
};

const WITH_MOD_SHIFT: Record<string, () => void> = {
  z: redo,
  x: cropToSelection,
  '=': () => zoomStep(1),
  '+': () => zoomStep(1),
  ']': () => reorderSelection('front'),
  '}': () => reorderSelection('front'),
  '[': () => reorderSelection('back'),
  '{': () => reorderSelection('back'),
};

function stepSize(direction: 1 | -1) {
  const s = getState();
  const key = activeSizeKey(s);
  if (!key) return;
  const size = activeSize(s);
  const [min, max] = SIZE_RANGE[key];
  setSize(clamp(size + direction * Math.max(1, Math.round(size * 0.15)), min, max));
}

function handleEscape() {
  const s = getState();
  if (s.popover) setState({ popover: null });
  else if (s.area || s.selection.length) clearSelection();
  else if (s.tool !== 'select') setTool('select');
}

function handleEnter() {
  const el = focusedElement(getState());
  if (el?.type === 'text') editText(el.id);
}

const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

function handleKeyDown(e: KeyboardEvent) {
  const target = e.target as HTMLElement;
  if (target.closest?.('input, textarea')) {
    if (e.key === 'Escape') target.blur();
    return;
  }
  if (e.key === 'Escape' && cancelGesture()) return;
  if (e.code === 'Space' && !target.closest?.('button')) {
    e.preventDefault();
    if (!getState().spaceHeld) setState({ spaceHeld: true });
    return;
  }
  if (isGestureActive()) return;
  // Enter on a focused button belongs to the button.
  if (e.key === 'Enter' && target.closest?.('button')) return;

  const mod = isMac ? e.metaKey : e.ctrlKey;
  const key = e.key.toLowerCase();

  if (mod && !e.altKey) {
    const command = (e.shiftKey ? WITH_MOD_SHIFT : WITH_MOD)[key];
    if (!command) return;
    // Selected text on the page (there is hardly any) must not win over the canvas.
    e.preventDefault();
    command();
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  if (ARROWS[e.key]) {
    if (!getState().selection.length) return;
    e.preventDefault();
    const step = (e.shiftKey ? 10 : 1) * getState().doc.scale;
    nudgeSelection(ARROWS[e.key][0] * step, ARROWS[e.key][1] * step);
    return;
  }
  if (/^[0-9]$/.test(key)) {
    setColor(PALETTE[(Number(key) + 9) % 10].value);
    return;
  }
  const command = PLAIN[key];
  if (!command) return;
  e.preventDefault();
  command();
}

function handleKeyUp(e: KeyboardEvent) {
  if (e.code === 'Space') setState({ spaceHeld: false });
}

function releaseSpace() {
  setState({ spaceHeld: false });
}

export function useShortcuts() {
  useEffect(function listen() {
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', releaseSpace);
    window.addEventListener('paste', handlePasteEvent);
    return function stop() {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', releaseSpace);
      window.removeEventListener('paste', handlePasteEvent);
    };
  }, []);
}

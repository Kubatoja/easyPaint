import { useEffect, type MouseEvent } from 'react';
import { ContextMenu } from './components/ContextMenu';
import { LayersStrip } from './components/LayersStrip';
import { OptionsBar } from './components/OptionsBar';
import { SaveDialog } from './components/SaveDialog';
import { ShortcutsSheet } from './components/ShortcutsSheet';
import { SizeRail } from './components/SizeRail';
import { CanvasSize, ZoomBar } from './components/StatusBar';
import { Toast } from './components/Toast';
import { Toolbar } from './components/Toolbar';
import { useAutosave } from './hooks/useAutosave';
import { useShortcuts } from './hooks/useShortcuts';
import { Stage } from './stage/Stage';
import { getState, setState } from './store/editor';

/** Panels never take focus from the text being edited on the canvas. */
function keepFocus(e: MouseEvent) {
  if (!(e.target as HTMLElement).closest('input')) e.preventDefault();
}

function useClosePopovers() {
  useEffect(function listen() {
    function handlePointerDown(e: PointerEvent) {
      if (getState().popover && !(e.target as HTMLElement).closest('[data-popover]')) setState({ popover: null });
    }
    window.addEventListener('pointerdown', handlePointerDown, true);
    return () => window.removeEventListener('pointerdown', handlePointerDown, true);
  }, []);
}

export function App() {
  useShortcuts();
  useAutosave();
  useClosePopovers();
  return (
    <>
      <Stage />
      <div className="chrome" onMouseDown={keepFocus} onContextMenu={(e) => e.preventDefault()}>
        <Toolbar />
        <SizeRail />
        <LayersStrip />
        <footer className="status">
          <CanvasSize />
          <OptionsBar />
          <ZoomBar />
        </footer>
        <Toast />
      </div>
      <ShortcutsSheet />
      <SaveDialog />
      <ContextMenu />
    </>
  );
}

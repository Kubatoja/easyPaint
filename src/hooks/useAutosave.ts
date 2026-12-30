import { useEffect } from 'react';
import { loadDoc, saveDoc } from '../lib/persistence';
import { getState, setState, useEditor } from '../store/editor';
import { fitView } from '../store/view';

export function useAutosave() {
  useEffect(function connect() {
    let timer = 0;
    let isAlive = true;
    let unsubscribe = () => {};

    async function start() {
      const saved = await loadDoc().catch(() => null);
      if (!isAlive) return;
      // Whatever was pasted while loading wins over the restored canvas.
      if (saved && !getState().past.length) {
        setState({ doc: saved });
        fitView();
      }
      unsubscribe = useEditor.subscribe(function onChange(state, previous) {
        if (state.doc === previous.doc) return;
        clearTimeout(timer);
        // Private windows may refuse storage; painting works fine without it.
        timer = window.setTimeout(() => saveDoc(getState().doc).catch(() => {}), 700);
      });
    }

    void start();
    return function disconnect() {
      isAlive = false;
      clearTimeout(timer);
      unsubscribe();
    };
  }, []);
}

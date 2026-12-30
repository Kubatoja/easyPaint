import { useEffect, useRef } from 'react';
import { computeAmbient, paintAmbient } from '../lib/ambient';
import { get2d } from '../lib/assets';
import { getState, useEditor } from '../store/editor';

const FADE_MS = 500;

function fitToWindow(canvas: HTMLCanvasElement) {
  const dpr = window.devicePixelRatio || 1;
  // On Retina half the pixels are plenty; the glow has no detail to lose.
  const scale = dpr < 2 ? dpr : dpr / 2;
  canvas.width = Math.round(window.innerWidth * scale);
  canvas.height = Math.round(window.innerHeight * scale);
  canvas.style.width = `${canvas.width / scale}px`;
  canvas.style.height = `${canvas.height / scale}px`;
}

/** Desk behind the sheet, softly lit with the colors of the picture, as in Paint. */
export function Ambient() {
  const baseRef = useRef<HTMLCanvasElement>(null);
  const coverRef = useRef<HTMLCanvasElement>(null);

  useEffect(function mount() {
    const base = baseRef.current as HTMLCanvasElement;
    const cover = coverRef.current as HTMLCanvasElement;
    let timer = 0;
    let fade: Animation | null = null;
    let isStale = false;

    function paintNow() {
      fade?.cancel();
      fade = null;
      fitToWindow(base);
      fitToWindow(cover);
      paintAmbient(get2d(base), computeAmbient(getState().doc));
    }

    /** The new glow fades in on top, then becomes the base for the next one. */
    function refresh() {
      if (fade) {
        isStale = true;
        return;
      }
      isStale = false;
      paintAmbient(get2d(cover), computeAmbient(getState().doc));
      const isCalm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      fade = cover.animate([{ opacity: 0 }, { opacity: 1 }], { duration: isCalm ? 0 : FADE_MS, easing: 'ease-in-out' });
      fade.onfinish = function settle() {
        get2d(base).drawImage(cover, 0, 0);
        fade = null;
        if (isStale) refresh();
      };
    }

    paintNow();
    const unsubscribe = useEditor.subscribe(function onChange(state, previous) {
      if (state.doc === previous.doc) return;
      // Wait for a pause, so dragging and typing never pay for the glow.
      clearTimeout(timer);
      timer = window.setTimeout(refresh, 160);
    });
    window.addEventListener('resize', paintNow);
    return function unmount() {
      unsubscribe();
      window.removeEventListener('resize', paintNow);
      clearTimeout(timer);
      fade?.cancel();
    };
  }, []);

  return (
    <>
      <canvas ref={baseRef} className="stage__ambient" aria-hidden />
      <canvas ref={coverRef} className="stage__ambient stage__ambient--cover" aria-hidden />
    </>
  );
}

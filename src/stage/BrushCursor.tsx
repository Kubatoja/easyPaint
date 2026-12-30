import { useEffect, useRef } from 'react';
import { sampleColor } from '../store/actions';
import { useEditor } from '../store/editor';
import { screenToDoc } from '../store/view';

/** Ring showing the real brush size, or the color under the pipette. */
export function BrushCursor() {
  const ref = useRef<HTMLDivElement>(null);
  const tool = useEditor((s) => s.tool);
  const spaceHeld = useEditor((s) => s.spaceHeld);
  const diameter = useEditor(function measure(s) {
    if (s.tool !== 'pencil' && s.tool !== 'highlighter' && s.tool !== 'eraser') return 0;
    return s.sizes[s.tool] * s.doc.scale * s.view.zoom;
  });
  const isPipette = tool === 'pipette';
  const isVisible = !spaceHeld && (isPipette || diameter >= 9);

  useEffect(
    function follow() {
      function move(e: PointerEvent) {
        const ring = ref.current;
        if (!ring) return;
        const overStage = !!(e.target as HTMLElement).closest?.('.stage');
        ring.style.opacity = overStage ? '1' : '0';
        ring.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`;
        if (isPipette && overStage) {
          const color = sampleColor(screenToDoc({ x: e.clientX, y: e.clientY }));
          ring.style.setProperty('--sample', color ?? 'transparent');
        }
      }
      window.addEventListener('pointermove', move);
      return () => window.removeEventListener('pointermove', move);
    },
    [isPipette],
  );

  if (!isVisible) return null;
  return (
    <div ref={ref} className="brush-cursor" style={{ opacity: 0 }}>
      {isPipette ? (
        <span className="brush-cursor__sample" />
      ) : (
        <span className="brush-cursor__ring" style={{ width: diameter, height: diameter }} />
      )}
    </div>
  );
}

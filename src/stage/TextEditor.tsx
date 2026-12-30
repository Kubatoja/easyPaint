import { useEffect, useRef, type KeyboardEvent } from 'react';
import { contrastPlate } from '../lib/color';
import { FONTS, LINE_HEIGHT, PAD_X, PAD_Y, patchText } from '../lib/text';
import { finishText } from '../store/actions';
import { updateElements, useEditor } from '../store/editor';
import type { TextElement } from '../types';

/** A textarea laid exactly over the spot where the canvas will draw the text. */
export function TextEditor() {
  const el = useEditor((s) => s.doc.elements.find((other) => other.id === s.editingId));
  if (el?.type !== 'text') return null;
  return <Editor key={el.id} el={el} />;
}

function handleKeyDown(e: KeyboardEvent) {
  e.stopPropagation();
  if (e.key === 'Escape' || (e.key === 'Enter' && (e.metaKey || e.ctrlKey))) {
    e.preventDefault();
    finishText();
  }
}

function Editor({ el }: { el: TextElement }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const view = useEditor((s) => s.view);
  const size = el.fontSize * view.zoom;

  useEffect(function focus() {
    // Wait a frame: the pointer press that opened the editor would steal focus back.
    const frame = requestAnimationFrame(function run() {
      ref.current?.focus();
      ref.current?.select();
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <textarea
      ref={ref}
      className="text-editor"
      value={el.text}
      spellCheck={false}
      aria-label="Text content"
      onKeyDown={handleKeyDown}
      onChange={(e) => updateElements([el.id], (t) => patchText(t as TextElement, { text: e.target.value }))}
      style={{
        left: view.x + el.x * view.zoom,
        top: view.y + el.y * view.zoom,
        // Spare room keeps the caret from scrolling the text sideways.
        width: el.w * view.zoom + (el.background ? 2 : size),
        height: el.h * view.zoom + 2,
        padding: `${size * PAD_Y}px ${size * PAD_X}px`,
        font: `${el.bold ? 700 : 500} ${size}px/${LINE_HEIGHT} ${FONTS[el.font].stack}`,
        color: el.color,
        background: el.background ? contrastPlate(el.color) : 'transparent',
        borderRadius: size * 0.22,
        opacity: el.opacity,
      }}
    />
  );
}

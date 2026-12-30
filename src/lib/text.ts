import type { FontId, TextElement } from '../types';
import { createCanvas, get2d } from './assets';

export const FONTS: Record<FontId, { label: string; stack: string }> = {
  system: {
    label: 'Sans',
    stack: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI Variable", "Segoe UI", system-ui, sans-serif',
  },
  serif: { label: 'Serif', stack: '"New York", ui-serif, Georgia, "Times New Roman", serif' },
  mono: { label: 'Mono', stack: 'ui-monospace, "SF Mono", Menlo, "Cascadia Code", Consolas, monospace' },
  hand: { label: 'Handwritten', stack: '"Marker Felt", "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive' },
};

export const LINE_HEIGHT = 1.3;
export const PAD_X = 0.3;
export const PAD_Y = 0.12;

type TextStyle = Pick<TextElement, 'text' | 'fontSize' | 'font' | 'bold'>;

const measureCtx = get2d(createCanvas(1, 1));

export function fontString(style: Omit<TextStyle, 'text'>, size = style.fontSize) {
  return `${style.bold ? 700 : 500} ${size}px ${FONTS[style.font].stack}`;
}

export function measureText(style: TextStyle) {
  measureCtx.font = fontString(style);
  const lines = style.text.split('\n');
  const width = Math.max(...lines.map((line) => measureCtx.measureText(line).width));
  return {
    w: Math.ceil(width + style.fontSize * PAD_X * 2),
    h: Math.ceil(lines.length * style.fontSize * LINE_HEIGHT + style.fontSize * PAD_Y * 2),
  };
}

/** Changes text or its style and keeps the box in sync. */
export function patchText(el: TextElement, patch: Partial<TextElement>): TextElement {
  const next = { ...el, ...patch };
  return { ...next, ...measureText(next) };
}

import type { ShapeElement, ShapeKind } from '../types';
import { lineEndpoints } from './geometry';

export const SHAPES: { id: ShapeKind; name: string; shortcut?: string }[] = [
  { id: 'line', name: 'Line', shortcut: 'L' },
  { id: 'arrow', name: 'Arrow', shortcut: 'A' },
  { id: 'rect', name: 'Rectangle', shortcut: 'R' },
  { id: 'ellipse', name: 'Ellipse', shortcut: 'O' },
  { id: 'roundRect', name: 'Rounded rectangle' },
  { id: 'triangle', name: 'Triangle' },
  { id: 'star', name: 'Star' },
  { id: 'bubble', name: 'Speech bubble' },
];

type ShapeGeometry = Pick<ShapeElement, 'x' | 'y' | 'w' | 'h' | 'shape' | 'strokeWidth' | 'flipX' | 'flipY'>;

/** `head` is the solid arrow tip, painted separately from the outline. */
export interface ShapePath {
  outline: Path2D;
  head?: Path2D;
}

export function buildShape(el: ShapeGeometry): ShapePath {
  if (el.shape === 'line' || el.shape === 'arrow') return buildLine(el);

  // Closed shapes keep the whole stroke inside their box.
  const inset = Math.min(el.strokeWidth / 2, el.w / 2, el.h / 2);
  const x = el.x + inset;
  const y = el.y + inset;
  const w = Math.max(0.01, el.w - inset * 2);
  const h = Math.max(0.01, el.h - inset * 2);
  const path = new Path2D();

  switch (el.shape) {
    case 'rect':
      path.rect(x, y, w, h);
      break;
    case 'roundRect':
      path.roundRect(x, y, w, h, Math.min(w, h) * 0.18);
      break;
    case 'ellipse':
      path.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      break;
    case 'triangle':
      path.moveTo(x + w / 2, y);
      path.lineTo(x + w, y + h);
      path.lineTo(x, y + h);
      path.closePath();
      break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const radius = i % 2 ? 0.42 : 1;
        path.lineTo(x + (w / 2) * (1 + Math.cos(angle) * radius), y + (h / 2) * (1 + Math.sin(angle) * radius));
      }
      path.closePath();
      break;
    case 'bubble':
      buildBubble(path, x, y, w, h);
      break;
  }
  return { outline: path };
}

function buildBubble(path: Path2D, x: number, y: number, w: number, h: number) {
  const body = h * 0.8;
  const r = Math.min(w, body) * 0.24;
  path.moveTo(x + r, y);
  path.arcTo(x + w, y, x + w, y + body, r);
  path.arcTo(x + w, y + body, x, y + body, r);
  path.lineTo(x + w * 0.44, y + body);
  path.lineTo(x + w * 0.2, y + h);
  path.lineTo(x + w * 0.26, y + body);
  path.arcTo(x, y + body, x, y, r);
  path.arcTo(x, y, x + w, y, r);
  path.closePath();
}

function buildLine(el: ShapeGeometry): ShapePath {
  const [a, b] = lineEndpoints(el);
  const outline = new Path2D();
  outline.moveTo(a.x, a.y);
  if (el.shape === 'line') {
    outline.lineTo(b.x, b.y);
    return { outline };
  }

  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const ux = (b.x - a.x) / length;
  const uy = (b.y - a.y) / length;
  const size = Math.min(length, el.strokeWidth * 2.6 + 9);
  const half = size * 0.52;
  const baseX = b.x - ux * size;
  const baseY = b.y - uy * size;
  // The shaft stops inside the head, otherwise its round cap pokes out of the tip.
  outline.lineTo(b.x - ux * size * 0.8, b.y - uy * size * 0.8);
  const head = new Path2D();
  head.moveTo(b.x, b.y);
  head.lineTo(baseX - uy * half, baseY + ux * half);
  head.lineTo(baseX + ux * size * 0.16, baseY + uy * size * 0.16);
  head.lineTo(baseX + uy * half, baseY - ux * half);
  head.closePath();
  return { outline, head };
}

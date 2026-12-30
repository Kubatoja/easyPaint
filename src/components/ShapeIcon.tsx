import type { ShapeKind } from '../types';

const PATHS: Record<ShapeKind, string> = {
  line: 'M4 16 16 4',
  arrow: 'M4 16 15.5 4.5M8 4.2h7.8V12',
  rect: 'M3.5 4.5h13v11h-13z',
  roundRect: 'M7 4.5h6a3.5 3.5 0 0 1 3.5 3.5v4a3.5 3.5 0 0 1-3.5 3.5H7A3.5 3.5 0 0 1 3.5 12V8A3.5 3.5 0 0 1 7 4.5z',
  ellipse: 'M10 4c4 0 7 2.6 7 6s-3 6-7 6-7-2.6-7-6 3-6 7-6z',
  triangle: 'M10 4 17 16H3z',
  star: 'm10 3 2.1 4.6 5 .6-3.700 3.400 1 5L10 14.100 5.600 16.600l1-5L2.900 8.200l5-.6z',
  bubble: 'M5.500 4h9A2.500 2.500 0 0 1 17 6.500v5a2.500 2.500 0 0 1-2.500 2.500H10l-3.800 3V14h-.7A2.500 2.500 0 0 1 3 11.500v-5A2.500 2.500 0 0 1 5.500 4z',
};

export function ShapeIcon({ shape }: { shape: ShapeKind }) {
  return (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[shape]} />
    </svg>
  );
}

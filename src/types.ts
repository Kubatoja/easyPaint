export interface Point {
  x: number;
  y: number;
}

export interface Rect extends Point {
  w: number;
  h: number;
}

export type ToolId =
  | 'select'
  | 'area'
  | 'pencil'
  | 'highlighter'
  | 'eraser'
  | 'fill'
  | 'pipette'
  | 'text'
  | 'shape';

export type ShapeKind =
  | 'line'
  | 'arrow'
  | 'rect'
  | 'roundRect'
  | 'ellipse'
  | 'triangle'
  | 'star'
  | 'bubble';

export type FontId = 'system' | 'serif' | 'mono' | 'hand';

/** Flat [x0, y0, x1, y1, ...] list; cheaper than thousands of point objects. */
export type Points = number[];

/**
 * A non-destructive hole punched in an element. Coordinates are local to the
 * element box as it was (refW x refH) when the hole was made, so the hole
 * follows the element when it is moved or resized.
 */
export type EraseOp =
  | { kind: 'stroke'; points: Points; size: number; refW: number; refH: number }
  | { kind: 'rect'; x: number; y: number; w: number; h: number; refW: number; refH: number };

export interface Stroke {
  points: Points;
  size: number;
  color: string;
  /** The sheet as it was when the stroke crossed its edge; the rest is cut off for good. */
  clip?: Rect;
}

interface ElementBase extends Rect {
  id: string;
  opacity: number;
  hidden?: boolean;
  locked?: boolean;
  erase?: EraseOp[];
}

export interface ImageElement extends ElementBase {
  type: 'image';
  assetId: string;
}

export interface DrawingElement extends ElementBase {
  type: 'drawing';
  strokes: Stroke[];
  refW: number;
  refH: number;
  highlighter: boolean;
}

/** 'tint' and 'solid' follow the stroke color; a hex value comes from the bucket. */
export type ShapeFill = null | 'tint' | 'solid' | string;

export interface ShapeElement extends ElementBase {
  type: 'shape';
  shape: ShapeKind;
  color: string;
  strokeWidth: number;
  fill: ShapeFill;
  /** Lines only: which corners of the box the endpoints sit in. */
  flipX?: boolean;
  flipY?: boolean;
}

export interface TextElement extends ElementBase {
  type: 'text';
  text: string;
  color: string;
  fontSize: number;
  font: FontId;
  bold: boolean;
  background: boolean;
}

export type PaintElement = ImageElement | DrawingElement | ShapeElement | TextElement;

export interface PaintDoc {
  w: number;
  h: number;
  background: { color: string; visible: boolean };
  /** Bottom to top. */
  elements: PaintElement[];
  /** 2 for Retina screenshots, so "size 4" looks the same on every canvas. */
  scale: number;
}

export type HandleId = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'p1' | 'p2';

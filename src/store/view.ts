import { clamp } from '../lib/geometry';
import type { Point, Rect } from '../types';
import { getState, setState, type View } from './editor';

export const MIN_ZOOM = 0.05;
export const MAX_ZOOM = 16;

/** Space taken by the floating panels; fitting and centering avoid it. */
function insets() {
  return { left: 76, right: getState().layersOpen ? 108 : 28, top: 78, bottom: 72 };
}

function clampView(view: View): View {
  const { stage, doc } = getState();
  const keep = 90;
  return {
    zoom: view.zoom,
    x: clamp(view.x, keep - doc.w * view.zoom, stage.w - keep),
    y: clamp(view.y, keep - doc.h * view.zoom, stage.h - keep),
  };
}

export function setView(view: View) {
  setState({ view: clampView(view) });
}

export function fitView(maxZoom = 1) {
  const { stage, doc } = getState();
  if (!stage.w || !stage.h) return;
  stopGlide();
  const pad = insets();
  const freeW = Math.max(120, stage.w - pad.left - pad.right);
  const freeH = Math.max(120, stage.h - pad.top - pad.bottom);
  const zoom = clamp(Math.min(freeW / doc.w, freeH / doc.h, maxZoom), MIN_ZOOM, MAX_ZOOM);
  setView({
    zoom,
    x: Math.round(pad.left + (freeW - doc.w * zoom) / 2),
    y: Math.round(pad.top + (freeH - doc.h * zoom) / 2),
  });
}

function applyZoom(nextZoom: number, anchor?: Point) {
  const { view, stage } = getState();
  const zoom = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
  const at = anchor ?? { x: stage.w / 2, y: stage.h / 2 };
  const ratio = zoom / view.zoom;
  setView({ zoom, x: at.x - (at.x - view.x) * ratio, y: at.y - (at.y - view.y) * ratio });
}

export function zoomTo(nextZoom: number, anchor?: Point) {
  stopGlide();
  applyZoom(nextZoom, anchor);
}

/* ---------- Smooth zoom ---------- */

/** Time in which roughly two thirds of the remaining distance is covered. */
const GLIDE_MS = 60;

let glide: { target: number; anchor?: Point; frame: number; time: number } | null = null;

function stopGlide() {
  if (glide) cancelAnimationFrame(glide.frame);
  glide = null;
}

let insideFrame = false;

/** True while the view changes from within an animation frame. */
export function isInsideFrame() {
  return insideFrame;
}

function glideFrame(now: number) {
  insideFrame = true;
  advanceGlide(now);
  insideFrame = false;
}

function advanceGlide(now: number) {
  if (!glide) return;
  const { zoom } = getState().view;
  const left = Math.log(glide.target / zoom);
  if (Math.abs(left) < 0.001) {
    applyZoom(glide.target, glide.anchor);
    glide = null;
    return;
  }
  // Easing on elapsed time looks the same on 60 Hz and 120 Hz screens.
  const elapsed = Math.min(50, Math.max(1, now - glide.time));
  glide.time = now;
  applyZoom(zoom * Math.exp(left * (1 - Math.exp(-elapsed / GLIDE_MS))), glide.anchor);
  glide.frame = requestAnimationFrame(glideFrame);
}

/** Eases towards a zoom level; calls made on the way only move the target. */
function glideTo(nextZoom: number, anchor?: Point) {
  const target = clamp(nextZoom, MIN_ZOOM, MAX_ZOOM);
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    zoomTo(target, anchor);
  } else if (glide) {
    glide.target = target;
    glide.anchor = anchor;
  } else {
    glide = { target, anchor, time: performance.now(), frame: requestAnimationFrame(glideFrame) };
  }
}

export function glideBy(factor: number, anchor?: Point) {
  glideTo((glide?.target ?? getState().view.zoom) * factor, anchor);
}

export function zoomStep(direction: 1 | -1) {
  const steps = [0.05, 0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8, 12, 16];
  const zoom = glide?.target ?? getState().view.zoom;
  const next =
    direction === 1 ? steps.find((step) => step > zoom * 1.01) : steps.findLast((step) => step < zoom * 0.99);
  if (next) glideTo(next);
}

/**
 * Where the sheet really lands on screen, in CSS pixels, with edges on whole
 * device pixels. An edge falling mid-pixel lets the white background shine
 * through as a thin line that flickers from side to side while zooming.
 */
export function sheetRect(view: View, doc: { w: number; h: number }): Rect {
  const dpr = window.devicePixelRatio || 1;
  const snap = (value: number) => Math.round(value * dpr) / dpr;
  const x = snap(view.x);
  const y = snap(view.y);
  const px = 1 / dpr;
  return {
    x,
    y,
    w: Math.max(px, snap(view.x + doc.w * view.zoom) - x),
    h: Math.max(px, snap(view.y + doc.h * view.zoom) - y),
  };
}

export function screenToDoc(p: Point): Point {
  const { view } = getState();
  return { x: (p.x - view.x) / view.zoom, y: (p.y - view.y) / view.zoom };
}

import { parseComplex, type Complex } from '../engine/complex';
import { isExactText } from '../exact/complexText';
import { isMatrix } from './formula';
import type { PValue } from './types';

// The path a frame's state took, to draw it: each value a point and each round an arrow to the
// next. Complex values go on the complex plane (re, im); real ones against the round (k, value).

export interface Trajectory {
  /** One point per value of the history, in order: n₀, n₁, … */
  points: Complex[];
  /** Some value has an imaginary part: drawn on the plane. */
  complex: boolean;
  /** Values of the history that aren't numbers (errors, text), left out. */
  skipped: number;
  /** Per point: its text when an exact calculation wrote it ((37/32)+(27/32)i), to show every digit. */
  texts?: (string | null)[];
}

/** Reads a history (a column, as Iterar's «historial» gives it); null when there is nothing to draw. */
export function trajectoryOf(hist: PValue | undefined): Trajectory | null {
  if (hist === undefined || !isMatrix(hist)) return null;
  const points: Complex[] = [];
  const texts: (string | null)[] = [];
  let skipped = 0;
  for (const row of hist) {
    const z = parseComplex(row[0]);
    if (z) {
      points.push(z);
      texts.push(isExactText(row[0]) ? row[0] : null);
    } else skipped++;
  }
  if (!points.length) return null;
  return { points, complex: points.some((z) => z.im !== 0), skipped, texts };
}

/** Round numbers for an axis from lo to hi, about `count` of them (1, 2 or 5 times a power of ten). */
export function niceTicks(lo: number, hi: number, count = 5): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / count;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? 10 * p;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
  return out;
}

export interface PlotView {
  /** The data range shown, on each axis. */
  x: [number, number];
  y: [number, number];
  /** From data to the drawing's pixels (y grows up). */
  px(x: number): number;
  py(y: number): number;
}

/**
 * The view for a set of (x, y) in a box of w × h pixels with `pad` around. With `equal`, one unit
 * is as long on both axes (the plane keeps its angles and circles) and the origin is in view.
 */
export function plotView(xy: [number, number][], w: number, h: number, pad: number, equal: boolean, range?: { x: [number, number]; y: [number, number] }): PlotView {
  if (range) {
    if (!equal) return viewOf(range.x, range.y, w, h, pad);
    // The plane keeps one unit the same length across and up: when the drawing gets wider or
    // narrower (the panel stretched), it shows more or less of Re instead of stretching it.
    const iw = w - 2 * pad, ih = h - 2 * pad;
    const k = ih / (range.y[1] - range.y[0]);
    const cx = (range.x[0] + range.x[1]) / 2;
    return viewOf([cx - iw / k / 2, cx + iw / k / 2], range.y, w, h, pad);
  }
  let x0 = Math.min(...xy.map((p) => p[0])), x1 = Math.max(...xy.map((p) => p[0]));
  let y0 = Math.min(...xy.map((p) => p[1])), y1 = Math.max(...xy.map((p) => p[1]));
  if (equal) {
    x0 = Math.min(x0, 0); x1 = Math.max(x1, 0); y0 = Math.min(y0, 0); y1 = Math.max(y1, 0);
  }
  const grow = (a: number, b: number): [number, number] => {
    const span = b - a || Math.max(1, Math.abs(a));
    return [a - span * 0.08, b + span * 0.08];
  };
  [x0, x1] = grow(x0, x1);
  [y0, y1] = grow(y0, y1);
  const iw = w - 2 * pad, ih = h - 2 * pad;
  if (equal) {
    const k = Math.min(iw / (x1 - x0), ih / (y1 - y0));
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    x0 = cx - iw / k / 2; x1 = cx + iw / k / 2;
    y0 = cy - ih / k / 2; y1 = cy + ih / k / 2;
  }
  return viewOf([x0, x1], [y0, y1], w, h, pad);
}

function viewOf([x0, x1]: [number, number], [y0, y1]: [number, number], w: number, h: number, pad: number): PlotView {
  const iw = w - 2 * pad, ih = h - 2 * pad;
  return {
    x: [x0, x1],
    y: [y0, y1],
    px: (x) => pad + ((x - x0) / (x1 - x0)) * iw,
    py: (y) => pad + ih - ((y - y0) / (y1 - y0)) * ih,
  };
}

/** The view zoomed by `factor` (< 1 closer) around the pixel (px, py), which stays where it is. */
export function zoomAt(v: PlotView, px: number, py: number, factor: number, w: number, h: number, pad: number): { x: [number, number]; y: [number, number] } {
  const iw = w - 2 * pad, ih = h - 2 * pad;
  const dx = v.x[0] + ((px - pad) / iw) * (v.x[1] - v.x[0]);
  const dy = v.y[0] + ((pad + ih - py) / ih) * (v.y[1] - v.y[0]);
  return {
    x: [dx + (v.x[0] - dx) * factor, dx + (v.x[1] - dx) * factor],
    y: [dy + (v.y[0] - dy) * factor, dy + (v.y[1] - dy) * factor],
  };
}

/** The view moved by (dx, dy) pixels: what was under the pointer follows it. */
export function panBy(v: PlotView, dx: number, dy: number, w: number, h: number, pad: number): { x: [number, number]; y: [number, number] } {
  const ux = (v.x[1] - v.x[0]) / (w - 2 * pad), uy = (v.y[1] - v.y[0]) / (h - 2 * pad);
  return { x: [v.x[0] - dx * ux, v.x[1] - dx * ux], y: [v.y[0] + dy * uy, v.y[1] + dy * uy] };
}

/**
 * How much larger points, arrows and lines are drawn when the view is closer than all of it:
 * they grow with the zoom (more slowly, so a crowded cluster still opens up), up to 3 times.
 */
export function markScale(all: PlotView, now: PlotView): number {
  const k = Math.min((all.x[1] - all.x[0]) / (now.x[1] - now.x[0]), (all.y[1] - all.y[0]) / (now.y[1] - now.y[0]));
  return Number.isFinite(k) && k > 1 ? Math.min(3, k ** 0.4) : 1;
}

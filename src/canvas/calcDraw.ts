// What a tool layer of the canvas (calculus or linear algebra) hands to the drawing: what to
// shade, trace and point at, in the plane's own coordinates, and what it says beside the canvas.
// Plus the small helpers both kinds of tools use to build it.

import type { Fn, Slope } from './calculus';
import { show } from './format';
import type { Pt } from './maps';
import type { Layer } from './types';
import type { CalcKind } from './calcTools';

export interface CalcFact {
  label: string;
  value: string;
}

/** What a tool layer draws. Lines are a·x + b·y = c across the whole view. */
export interface CalcDraw {
  /** The function, sampled over the view (dashed when it is the reference, as f beside Taylor's Pₙ). */
  graph?: Fn;
  graphDashed?: boolean;
  /** Taylor's polynomial, sampled over the view. */
  approx?: Fn;
  /** More functions beside f: its derivative (in the second color) and an antiderivative (muted). */
  more?: { f: Fn; tone: 'other' | 'muted'; dash?: boolean }[];
  curve?: { fx: Fn; fy: Fn; t0: number; t1: number };
  field?: Slope;
  fills: Pt[][];
  paths: { pts: Pt[]; dash?: boolean }[];
  lines: { a: number; b: number; c: number; dash?: boolean }[];
  dots: { p: Pt; label?: string; hollow?: boolean }[];
  /** A faint mesh of lines (a basis's grid, the plane moved by a matrix). */
  mesh?: Pt[][];
  /** Vectors, as arrows; `alt` draws one in the second color (a result next to its data). */
  arrows?: { from: Pt; to: Pt; label?: string; alt?: boolean }[];
}

export interface CalcReady {
  kind: 'calc';
  layer: Layer;
  tool: CalcKind;
  draw: CalcDraw;
  facts: CalcFact[];
  /** The part of the plane worth showing. */
  box: [number, number, number, number];
  /** Shown with its own vertical scale: values against a count (k), not a plane. */
  stretch?: boolean;
}

export const empty = (): CalcDraw => ({ fills: [], paths: [], lines: [], dots: [] });

/** Differences and errors: small numbers stay readable (3,2e-12, not 0). */
export const err = (v: number) => (v === 0 ? '0' : Math.abs(v) < 1e-4 ? v.toExponential(1).replace('.', ',') : show(v));
export const pt = (x: number, y: number) => `(${show(x)}; ${show(y)})`;

/** The box around some points, with a margin. */
export function boxOf(pts: Pt[]): [number, number, number, number] {
  const ok = pts.filter((p) => p.every(Number.isFinite));
  if (!ok.length) return [-5, 5, -5, 5];
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of ok) {
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const mx = Math.max(0.5, (x1 - x0) * 0.15), my = Math.max(0.5, (y1 - y0) * 0.15);
  return [x0 - mx, x1 + mx, y0 - my, y1 + my];
}

/** Samples of f across [a, b], for the box. */
export const samples = (f: Fn, a: number, b: number, n = 60): Pt[] => Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n).map((x) => [x, f(x)]);

/** A polynomial in powers of (x − a), as people write it: 1 + 2(x − 1) − 0,5(x − 1)². */
export function polyText(c: number[], a: number): string {
  const sup = (k: number) => String(k).replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+d]);
  const base = a === 0 ? 'x' : `(x ${a > 0 ? '−' : '+'} ${show(Math.abs(a))})`;
  const terms: string[] = [];
  c.forEach((v, k) => {
    if (v === 0 || !Number.isFinite(v)) return;
    const mag = Math.abs(v);
    const coef = k > 0 && Math.abs(mag - 1) < 1e-12 ? '' : show(mag);
    const power = k === 0 ? '' : k === 1 ? base : `${base}${sup(k)}`;
    terms.push(`${terms.length ? (v < 0 ? ' − ' : ' + ') : v < 0 ? '−' : ''}${coef}${coef && power ? '·' : ''}${power}`);
  });
  return terms.join('') || '0';
}

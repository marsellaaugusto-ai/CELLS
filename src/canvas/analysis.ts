// The facts shown beside a canvas: where a function crosses zero, its highs and lows, where two
// curves meet, what kind of conic a matrix gives, and what two vectors span. Numbers only:
// the components turn them into text.

import { parseKey, toKey } from '../model/address';
import type { Value } from '../model/types';
import { parseRange } from '../model/charts';
import { complexLabel, parseComplex } from '../engine/complex';

type F = (x: number) => number;

/** The root inside [a, b] where f changes sign, by bisection. */
function bisect(f: F, a: number, b: number): number {
  let fa = f(a);
  for (let i = 0; i < 60; i++) {
    const m = (a + b) / 2, fm = f(m);
    if (fm === 0) return m;
    if ((fm > 0) === (fa > 0)) {
      a = m;
      fa = fm;
    } else b = m;
  }
  return (a + b) / 2;
}

/** The zeros of f in [x0, x1]: sign changes on `n` samples, refined. Poles (1/x) are left out. */
export function roots(f: F, x0: number, x1: number, n = 600): number[] {
  const out: number[] = [];
  const h = (x1 - x0) / n;
  let px = x0, py = f(x0);
  for (let i = 1; i <= n; i++) {
    const x = x0 + h * i, y = f(x);
    if (Number.isFinite(py) && Number.isFinite(y)) {
      if (py === 0) out.push(px);
      else if ((py > 0) !== (y > 0) && y !== 0) {
        const r = bisect(f, px, x);
        // A real zero makes f small; a pole makes it huge.
        if (Math.abs(f(r)) < 1e-6 * (1 + Math.abs(py) + Math.abs(y))) out.push(r);
      }
    }
    px = x;
    py = y;
  }
  return dedupe(out, h);
}

function dedupe(xs: number[], tol: number): number[] {
  const out: number[] = [];
  for (const x of xs.sort((a, b) => a - b)) if (!out.length || Math.abs(x - out[out.length - 1]) > tol) out.push(x);
  return out;
}

/** Golden-section search for the extreme of f in [a, b] (sign = 1 for a minimum, −1 for a maximum). */
function golden(f: F, a: number, b: number, sign: number): number {
  const g = (Math.sqrt(5) - 1) / 2;
  let c = b - g * (b - a), d = a + g * (b - a);
  for (let i = 0; i < 80; i++) {
    if (sign * f(c) < sign * f(d)) b = d;
    else a = c;
    c = b - g * (b - a);
    d = a + g * (b - a);
  }
  return (a + b) / 2;
}

export interface Extreme {
  x: number;
  y: number;
  kind: 'max' | 'min';
}

/** Local highs and lows of f inside (x0, x1). */
export function extrema(f: F, x0: number, x1: number, n = 600): Extreme[] {
  const h = (x1 - x0) / n;
  const ys = Array.from({ length: n + 1 }, (_, i) => f(x0 + h * i));
  const out: Extreme[] = [];
  for (let i = 1; i < n; i++) {
    const [a, b, c] = [ys[i - 1], ys[i], ys[i + 1]];
    if (![a, b, c].every(Number.isFinite)) continue;
    const kind = b > a && b >= c ? 'max' : b < a && b <= c ? 'min' : null;
    if (!kind) continue;
    const x = golden(f, x0 + h * (i - 1), x0 + h * (i + 1), kind === 'min' ? 1 : -1);
    out.push({ x, y: f(x), kind });
  }
  // A flat stretch (a constant) has no extremes worth listing.
  const span = Math.max(...ys.filter(Number.isFinite)) - Math.min(...ys.filter(Number.isFinite));
  return span > 1e-12 ? out.filter((e, i) => !i || Math.abs(e.x - out[i - 1].x) > h) : [];
}

/** Where y = f(x) and y = g(x) meet in [x0, x1]. */
export function crossings(f: F, g: F, x0: number, x1: number, n = 600): { x: number; y: number }[] {
  return roots((x) => f(x) - g(x), x0, x1, n).map((x) => ({ x, y: f(x) }));
}

export { CONIC_NAMES, conicInfo, type ConicInfo, type ConicKind } from '../engine/conics';

// ---- reading the sheet ---------------------------------------------------------------------

export interface SheetPoint {
  x: number;
  y: number;
  /** The cells that hold x and y, to drag the point and write them back. */
  kx: string;
  ky: string;
}

const num = (v: Value | undefined) => (typeof v === 'number' ? v : typeof v === 'boolean' ? +v : NaN);

/** A range's numbers as a matrix, row by row; null if the text isn't a range. */
export function readMatrix(values: Record<string, Value>, range: string | undefined): number[][] | null {
  const rect = range ? parseRange(range) : null;
  if (!rect) return null;
  const out: number[][] = [];
  for (let r = rect.r0; r <= rect.r1; r++) {
    const row: number[] = [];
    for (let c = rect.c0; c <= rect.c1; c++) row.push(num(values[toKey(r, c)]));
    out.push(row);
  }
  return out;
}

/**
 * The points of a range: each row is (x, y). A range of two rows and more columns is read the
 * other way, and so are vectors, which are the columns of a matrix (as in linear algebra).
 */
export function readPoints(values: Record<string, Value>, range: string | undefined, byColumns: boolean): SheetPoint[] {
  const rect = range ? parseRange(range) : null;
  if (!rect) return [];
  const rows = rect.r1 - rect.r0 + 1, cols = rect.c1 - rect.c0 + 1;
  const columns = byColumns ? !(cols === 2 && rows > 2) : rows === 2 && cols > 2;
  // Each point needs two cells inside the range: a single row or column has no pairs.
  if (columns ? rows < 2 : cols < 2) return [];
  const out: SheetPoint[] = [];
  const n = columns ? cols : rows;
  for (let i = 0; i < n; i++) {
    const kx = columns ? toKey(rect.r0, rect.c0 + i) : toKey(rect.r0 + i, rect.c0);
    const ky = columns ? toKey(rect.r0 + 1, rect.c0 + i) : toKey(rect.r0 + i, rect.c0 + 1);
    const x = num(values[kx]), y = num(values[ky]);
    if (Number.isFinite(x) && Number.isFinite(y)) out.push({ x, y, kx, ky });
  }
  return out;
}

export interface ComplexPoint extends SheetPoint {
  /** Short, for labels: "3+2i", "−1,442+0,4684i". */
  text: string;
}

/** Every complex number in a range (any shape), as points of the Argand plane; kx = ky is its cell. */
export function readComplex(values: Record<string, Value>, range: string | undefined): ComplexPoint[] {
  const rect = range ? parseRange(range) : null;
  if (!rect) return [];
  const out: ComplexPoint[] = [];
  for (let r = rect.r0; r <= rect.r1; r++)
    for (let c = rect.c0; c <= rect.c1; c++) {
      const key = toKey(r, c);
      const z = values[key] === '' || values[key] === null || values[key] === undefined ? null : parseComplex(values[key]);
      if (z) out.push({ x: z.re, y: z.im, kx: key, ky: key, text: complexLabel(z) });
    }
  return out;
}

/**
 * Whether the numbers are the vertices of a regular polygon centred at the origin (the n-th roots
 * of something): same modulus, angles evenly spaced.
 */
export function isRegularPolygon(ps: { x: number; y: number }[]): boolean {
  if (ps.length < 3) return false;
  const r = Math.hypot(ps[0].x, ps[0].y);
  if (r < 1e-12 || ps.some((p) => Math.abs(Math.hypot(p.x, p.y) - r) > 1e-6 * r)) return false;
  const angles = ps.map((p) => Math.atan2(p.y, p.x)).sort((a, b) => a - b);
  const step = (2 * Math.PI) / ps.length;
  return angles.every((a, i) => i === 0 || Math.abs(a - angles[i - 1] - step) < 1e-6);
}

export interface VectorsInfo {
  norms: number[];
  /** For two vectors: the angle between them (degrees) and det[u v], the signed area they span. */
  angle?: number;
  det?: number;
}

export function vectorsInfo(ps: { x: number; y: number }[]): VectorsInfo {
  const norms = ps.map((p) => Math.hypot(p.x, p.y));
  if (ps.length !== 2) return { norms };
  const [u, v] = ps;
  const det = u.x * v.y - u.y * v.x;
  const angle = norms[0] && norms[1] ? (Math.acos(Math.max(-1, Math.min(1, (u.x * v.x + u.y * v.y) / (norms[0] * norms[1])))) * 180) / Math.PI : undefined;
  return { norms, det, angle };
}

/** A cell address in the canvas's sheet, or null: "b2" → "B2". */
export function cellRef(text: string | undefined): string | null {
  const m = /^\s*\$?([A-Za-z]{1,3})\$?(\d+)\s*$/.exec(text ?? '');
  if (!m) return null;
  const key = `${m[1].toUpperCase()}${m[2]}`;
  return parseKey(key).r >= 0 ? key : null;
}

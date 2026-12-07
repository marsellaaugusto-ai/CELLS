// The facts shown beside a canvas: where a function crosses zero, its highs and lows, where two
// curves meet, what kind of conic a matrix gives, and what two vectors span. Numbers only:
// the components turn them into text.

import { parseKey, toKey } from '../model/address';
import type { Value } from '../model/types';
import { parseRange } from '../model/charts';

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

// ---- conics ----------------------------------------------------------------------------------

export type ConicKind =
  | 'ellipse' | 'circle' | 'imaginary' | 'point'
  | 'hyperbola' | 'crossing-lines'
  | 'parabola' | 'parallel-lines' | 'double-line' | 'no-points' | 'none';

export const CONIC_NAMES: Record<ConicKind, string> = {
  ellipse: 'Elipse',
  circle: 'Circunferencia',
  imaginary: 'Elipse imaginaria (ningún punto real)',
  point: 'Un punto (elipse degenerada)',
  hyperbola: 'Hipérbola',
  'crossing-lines': 'Dos rectas que se cortan (hipérbola degenerada)',
  parabola: 'Parábola',
  'parallel-lines': 'Dos rectas paralelas',
  'double-line': 'Una recta doble',
  'no-points': 'Rectas paralelas imaginarias (ningún punto real)',
  none: 'No es una cónica (la parte cuadrática es cero)',
};

export interface ConicInfo {
  kind: ConicKind;
  /** det M (Δ): zero for degenerate conics. */
  det: number;
  /** det of the 2×2 quadratic part (δ): its sign is the conic's genus. */
  det2: number;
  trace2: number;
  center?: { x: number; y: number };
  /** Angle of the first principal axis with the x axis, in degrees. */
  angle: number;
  /** Eigenvalues of the quadratic part (λ₁, λ₂). */
  lambdas: [number, number];
  /** Semi-axes of an ellipse or hyperbola, when it has them. */
  semiAxes?: [number, number];
  /** The reduced equation, e.g. "2x'² + 8y'² − 8 = 0". */
  canonical: string;
}

const near0 = (v: number, scale: number) => Math.abs(v) <= 1e-9 * Math.max(1, scale);

function signed(v: number, first: boolean) {
  const t = Math.abs(+v.toPrecision(6)).toString().replace('.', ',');
  return first ? (v < 0 ? `−${t}` : t) : v < 0 ? ` − ${t}` : ` + ${t}`;
}

/** Type, centre, axes and reduced equation of the conic [x y 1]·M·[x y 1]ᵀ = 0. */
export function conicInfo(m: number[][]): ConicInfo {
  const s = (i: number, j: number) => (m[i][j] + m[j][i]) / 2;
  const [a, b, c, d, e, f] = [s(0, 0), s(0, 1), s(1, 1), s(0, 2), s(1, 2), s(2, 2)];
  const scale = Math.max(...[a, b, c, d, e, f].map(Math.abs));
  const det2 = a * c - b * b;
  const det = a * (c * f - e * e) - b * (b * f - e * d) + d * (b * e - c * d);
  const trace2 = a + c;
  const disc = Math.sqrt(((a - c) / 2) ** 2 + b * b);
  const lambdas: [number, number] = [trace2 / 2 + disc, trace2 / 2 - disc];
  const angle = (Math.atan2(2 * b, a - c) / 2) * (180 / Math.PI);
  const D = near0(det, scale ** 3) ? 0 : det;
  const g = near0(det2, scale ** 2) ? 0 : det2;
  const base = { det, det2, trace2, angle, lambdas };

  if (near0(a, scale) && near0(b, scale) && near0(c, scale)) return { ...base, kind: 'none', canonical: '—' };

  if (g !== 0) {
    // Centre: where the gradient vanishes. Moving the origin there leaves λ₁x'² + λ₂y'² + Δ/δ = 0.
    const center = { x: (b * e - c * d) / det2, y: (b * d - a * e) / det2 };
    const k = det / det2;
    const canonical = `${signed(lambdas[0], true)}x'²${signed(lambdas[1], false)}y'²${near0(k, scale) ? '' : signed(k, false)} = 0`;
    const semi = (l: number) => Math.sqrt(Math.abs(k / l));
    if (g > 0) {
      const kind: ConicKind = D === 0 ? 'point' : D * trace2 > 0 ? 'imaginary' : near0(lambdas[0] - lambdas[1], scale) ? 'circle' : 'ellipse';
      return { ...base, kind, center, canonical, semiAxes: kind === 'ellipse' || kind === 'circle' ? [semi(lambdas[0]), semi(lambdas[1])] : undefined };
    }
    return { ...base, kind: D === 0 ? 'crossing-lines' : 'hyperbola', center, canonical, semiAxes: D === 0 ? undefined : [semi(lambdas[0]), semi(lambdas[1])] };
  }
  // δ = 0: a parabola, or a pair of parallel lines.
  const l = Math.abs(lambdas[0]) > Math.abs(lambdas[1]) ? lambdas[0] : lambdas[1];
  if (D !== 0) {
    // λ y'² + 2p x' = 0 with p = ±√(−Δ/λ).
    const p = Math.sqrt(Math.abs(-det / l));
    return { ...base, kind: 'parabola', canonical: `${signed(l, true)}y'²${signed(2 * p, false)}x' = 0` };
  }
  // Degenerate with δ = 0: the lines are real, double or imaginary by the sign of a 2×2 minor.
  const minor = near0(a, scale) ? c * f - e * e : a * f - d * d;
  const kind: ConicKind = near0(minor, scale ** 2) ? 'double-line' : minor < 0 ? 'parallel-lines' : 'no-points';
  return { ...base, kind, canonical: '—' };
}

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

// The canvas's plane: which part of it is in view, and how curves become SVG paths.
// Everything is sampled in screen pixels, so a curve is as smooth at any zoom.

import type { Compiled } from './expr';

export interface View {
  /** The world point at the centre of the canvas. */
  cx: number;
  cy: number;
  /** Pixels per unit (the same on both axes, so circles look round)… */
  ppu: number;
  /**
   * …unless the vertical axis is stretched: ppu·sy pixels per unit upwards. Only a plot of values
   * against a count (populations over k steps) asks for it; a plane keeps sy = 1.
   */
  sy?: number;
}

/** Pixels per unit upwards. */
export const ppuY = (v: View) => v.ppu * (v.sy ?? 1);

export interface Box {
  w: number;
  h: number;
}

export const DEFAULT_VIEW: View = { cx: 0, cy: 0, ppu: 40 };

export const toPx = (v: View, b: Box, x: number, y: number): [number, number] => [b.w / 2 + (x - v.cx) * v.ppu, b.h / 2 - (y - v.cy) * ppuY(v)];
export const toWorld = (v: View, b: Box, px: number, py: number): [number, number] => [v.cx + (px - b.w / 2) / v.ppu, v.cy - (py - b.h / 2) / ppuY(v)];

export function bounds(v: View, b: Box) {
  const [x0, y1] = toWorld(v, b, 0, 0);
  const [x1, y0] = toWorld(v, b, b.w, b.h);
  return { x0, x1, y0, y1 };
}

/** Zooms by `factor` keeping the world point under (px, py) where it is. */
export function zoomAt(v: View, b: Box, px: number, py: number, factor: number): View {
  const [wx, wy] = toWorld(v, b, px, py);
  const ppu = Math.min(1e7, Math.max(1e-4, v.ppu * factor));
  const next = { ...v, ppu };
  return { ...next, cx: wx - (px - b.w / 2) / ppu, cy: wy + (py - b.h / 2) / ppuY(next) };
}

/** A view that shows the box [x0, x1] × [y0, y1] with a margin; `stretch` fills it on both axes. */
export function fitView(b: Box, x0: number, x1: number, y0: number, y1: number, stretch = false): View {
  if (![x0, x1, y0, y1].every(Number.isFinite)) return DEFAULT_VIEW;
  const sx = Math.max(x1 - x0, 1e-9), sy = Math.max(y1 - y0, 1e-9);
  const across = (b.w * 0.86) / sx, up = (b.h * 0.86) / sy;
  const ppu = Math.min(1e6, Math.max(1e-3, stretch ? across : Math.min(across, up)));
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, ppu, ...(stretch ? { sy: up / ppu } : {}) };
}

/** A round step for grid lines about `px` pixels apart: 1, 2, 5, 10… units. */
export function gridStep(ppu: number, px = 70): number {
  const raw = px / ppu;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
}

/** Numbers on the axes without float noise: 0.30000000000000004 → "0.3". */
export function tickLabel(v: number, step: number): string {
  if (Math.abs(v) < step * 1e-9) return '0';
  const digits = Math.max(0, -Math.floor(Math.log10(step)) + (step / 10 ** Math.floor(Math.log10(step)) === 2.5 ? 1 : 0));
  if (Math.abs(v) >= 1e6 || (Math.abs(v) < 1e-4)) return v.toExponential(1).replace('.0e', 'e');
  return v.toFixed(Math.min(digits, 10)).replace('.', ',').replace('-', '−');
}

type Pt = [number, number];

/** Polylines → one SVG path. */
export function pathOf(lines: Pt[][]): string {
  let d = '';
  for (const line of lines) {
    if (line.length < 2) continue;
    d += `M${line[0][0].toFixed(1)},${line[0][1].toFixed(1)}`;
    for (let i = 1; i < line.length; i++) d += `L${line[i][0].toFixed(1)},${line[i][1].toFixed(1)}`;
  }
  return d;
}

/** y = f(x) across the view, one sample every 1.5 px; breaks at gaps and vertical asymptotes. */
export function functionLines(f: Compiled, v: View, b: Box): Pt[][] {
  const lines: Pt[][] = [];
  let cur: Pt[] = [];
  let prev: number | null = null;
  const far = b.h * 4;
  for (let px = -2; px <= b.w + 2; px += 1.5) {
    const x = v.cx + (px - b.w / 2) / v.ppu;
    const y = f({ x });
    if (!Number.isFinite(y)) {
      if (cur.length) lines.push(cur);
      cur = [];
      prev = null;
      continue;
    }
    const py = b.h / 2 - (y - v.cy) * ppuY(v);
    // A jump across the whole view (1/x at 0, tan at π/2) is an asymptote, not a steep line.
    if (prev !== null && Math.abs(py - prev) > b.h && (py < -far || py > far || prev < -far || prev > far || Math.sign(py - b.h / 2) !== Math.sign(prev - b.h / 2))) {
      const mid = f({ x: x - 0.75 / v.ppu });
      const pm = b.h / 2 - (mid - v.cy) * ppuY(v);
      if (!(Number.isFinite(pm) && Math.min(prev, py) <= pm && pm <= Math.max(prev, py))) {
        if (cur.length) lines.push(cur);
        cur = [];
      }
    }
    cur.push([px, Math.max(-far, Math.min(far, py))]);
    prev = py;
  }
  if (cur.length) lines.push(cur);
  return lines;
}

/** A parametric curve (x(t), y(t)) for t in [t0, t1], in screen pixels. */
export function curveLines(fx: (t: number) => number, fy: (t: number) => number, t0: number, t1: number, v: View, b: Box, n = 1200): Pt[][] {
  const pts: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + ((t1 - t0) * i) / n;
    pts.push([fx(t), fy(t)]);
  }
  return projectLine(pts, v, b);
}

/**
 * World points joined in order, in screen pixels. The line breaks where a point is missing
 * (NaN) and at jumps across the view (an asymptote, the pole of 1/z).
 */
export function projectLine(pts: Pt[], v: View, b: Box): Pt[][] {
  const lines: Pt[][] = [];
  let cur: Pt[] = [];
  const far = Math.max(b.w, b.h) * 4;
  for (const [x, y] of pts) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      if (cur.length) lines.push(cur);
      cur = [];
      continue;
    }
    const p = toPx(v, b, x, y);
    const last = cur[cur.length - 1];
    if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) > far / 2) {
      lines.push(cur);
      cur = [];
    }
    cur.push([Math.max(-far, Math.min(far, p[0])), Math.max(-far, Math.min(far, p[1]))]);
  }
  if (cur.length) lines.push(cur);
  return lines;
}

/**
 * F(x, y) = 0 by marching squares on a grid of `cell`-pixel squares. A sign change that isn't a
 * crossing (a pole, as in 1/x = y) is dropped by checking F halfway along the segment.
 */
export function implicitSegments(F: (x: number, y: number) => number, v: View, b: Box, cell = 5): string {
  const nx = Math.ceil(b.w / cell) + 1, ny = Math.ceil(b.h / cell) + 1;
  const vals = new Float64Array(nx * ny);
  const wx = (i: number) => v.cx + (i * cell - b.w / 2) / v.ppu;
  const wy = (j: number) => v.cy - (j * cell - b.h / 2) / ppuY(v);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) vals[j * nx + i] = F(wx(i), wy(j));
  let d = '';
  const edge = (i0: number, j0: number, i1: number, j1: number): Pt | null => {
    const a = vals[j0 * nx + i0], c = vals[j1 * nx + i1];
    if (!Number.isFinite(a) || !Number.isFinite(c) || (a > 0) === (c > 0)) return null;
    const t = a === c ? 0.5 : a / (a - c);
    return [(i0 + (i1 - i0) * t) * cell, (j0 + (j1 - j0) * t) * cell];
  };
  for (let j = 0; j < ny - 1; j++) {
    for (let i = 0; i < nx - 1; i++) {
      const pts = [edge(i, j, i + 1, j), edge(i + 1, j, i + 1, j + 1), edge(i, j + 1, i + 1, j + 1), edge(i, j, i, j + 1)].filter((p): p is Pt => !!p);
      if (pts.length < 2) continue;
      const pairs: [Pt, Pt][] = pts.length === 4 ? [[pts[0], pts[3]], [pts[1], pts[2]]] : [[pts[0], pts[1]]];
      const big = Math.max(...[vals[j * nx + i], vals[j * nx + i + 1], vals[(j + 1) * nx + i], vals[(j + 1) * nx + i + 1]].map(Math.abs));
      for (const [p, q] of pairs) {
        const mid = F(v.cx + ((p[0] + q[0]) / 2 - b.w / 2) / v.ppu, v.cy - ((p[1] + q[1]) / 2 - b.h / 2) / ppuY(v));
        if (!(Math.abs(mid) <= big)) continue;
        d += `M${p[0].toFixed(1)},${p[1].toFixed(1)}L${q[0].toFixed(1)},${q[1].toFixed(1)}`;
      }
    }
  }
  return d;
}

/** The line a·x + b·y = c across the view (empty when a = b = 0). */
export function linePath(a: number, b: number, c: number, v: View, bx: Box): string {
  const { x0, x1, y0, y1 } = bounds(v, bx);
  let p: [number, number], q: [number, number];
  if (Math.abs(b) >= Math.abs(a)) {
    if (b === 0) return '';
    p = [x0, (c - a * x0) / b];
    q = [x1, (c - a * x1) / b];
  } else {
    p = [(c - b * y0) / a, y0];
    q = [(c - b * y1) / a, y1];
  }
  const [px, py] = toPx(v, bx, ...p), [qx, qy] = toPx(v, bx, ...q);
  return `M${px.toFixed(1)},${py.toFixed(1)}L${qx.toFixed(1)},${qy.toFixed(1)}`;
}

/** The quadratic form of a conic's 3×3 matrix (made symmetric): [x y 1]·M·[x y 1]ᵀ. */
export function conicForm(m: number[][]): (x: number, y: number) => number {
  const s = (i: number, j: number) => (m[i][j] + m[j][i]) / 2;
  const [a, b, c, d, e, f] = [s(0, 0), s(0, 1), s(1, 1), s(0, 2), s(1, 2), s(2, 2)];
  return (x, y) => a * x * x + 2 * b * x * y + c * y * y + 2 * d * x + 2 * e * y + f;
}

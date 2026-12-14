// The numbers behind the canvas's calculus tools, kept apart from the drawing: derivatives,
// integrals, Riemann sums, Taylor polynomials, Euler's method and areas in polar coordinates.
// Every function takes plain real functions, so it can be tested on its own.

import type { Complex } from '../engine/complex';
import type { Pt } from './maps';

export type Fn = (x: number) => number;

/** f′(x) by central differences of fourth order (error ~h⁴), with a step that suits x's size. */
export function derivative(f: Fn, x: number): number {
  const h = 1e-3 * Math.max(1, Math.abs(x));
  return (f(x - 2 * h) - 8 * f(x - h) + 8 * f(x + h) - f(x + 2 * h)) / (12 * h);
}

/** ∫ₐᵇ f by adaptive Simpson: more points where the curve bends. NaN where f has no value. */
export function integral(f: Fn, a: number, b: number, tol = 1e-10): number {
  if (a === b) return 0;
  if (a > b) return -integral(f, b, a, tol);
  const simpson = (fa: number, fm: number, fb: number, w: number) => (w / 6) * (fa + 4 * fm + fb);
  let budget = 20000;
  const step = (x0: number, x1: number, f0: number, fm: number, f1: number, whole: number, eps: number, depth: number): number => {
    const m = (x0 + x1) / 2, lm = (x0 + m) / 2, rm = (m + x1) / 2;
    const flm = f(lm), frm = f(rm);
    const left = simpson(f0, flm, fm, m - x0), right = simpson(fm, frm, f1, x1 - m);
    const diff = left + right - whole;
    if (--budget <= 0 || depth <= 0 || Math.abs(diff) <= 15 * eps) return left + right + diff / 15;
    return step(x0, m, f0, flm, fm, left, eps / 2, depth - 1) + step(m, x1, fm, frm, f1, right, eps / 2, depth - 1);
  };
  // Started on 8 panels, so a symmetric curve can't fool the first comparison (cos over a whole turn).
  const P = 8, w = (b - a) / P;
  let total = 0;
  for (let k = 0; k < P; k++) {
    const x0 = a + k * w, x1 = k === P - 1 ? b : x0 + w;
    const f0 = f(x0), f1 = f(x1), fm = f((x0 + x1) / 2);
    total += step(x0, x1, f0, fm, f1, simpson(f0, fm, f1, x1 - x0), tol / P, 40);
  }
  return total;
}

/**
 * F(x) = ∫ₐˣ f for drawing: Gauss–Legendre (4 points) on steps of `step`, the running sums kept,
 * so sampling F across the view costs a few evaluations of f per point.
 */
export function antiderivative(f: Fn, a: number, step = 0.02): Fn {
  const G = [-0.8611363115940526, -0.3399810435848563, 0.3399810435848563, 0.8611363115940526];
  const W = [0.3478548451374538, 0.6521451548625461, 0.6521451548625461, 0.3478548451374538];
  const piece = (x0: number, x1: number) => {
    const c = (x0 + x1) / 2, h = (x1 - x0) / 2;
    let s = 0;
    for (let i = 0; i < 4; i++) s += W[i] * f(c + h * G[i]);
    return s * h;
  };
  const knots = new Map<number, number>([[0, 0]]);
  const at = (k: number): number => {
    const known = knots.get(k);
    if (known !== undefined) return known;
    const dir = k > 0 ? 1 : -1;
    let j = k - dir;
    while (!knots.has(j)) j -= dir;
    let v = knots.get(j)!;
    for (let i = j + dir; dir > 0 ? i <= k : i >= k; i += dir) {
      v += dir > 0 ? piece(a + (i - 1) * step, a + i * step) : -piece(a + i * step, a + (i + 1) * step);
      knots.set(i, v);
    }
    return v;
  };
  return (x) => {
    if (!Number.isFinite(x) || Math.abs(x - a) / step > 2e5) return NaN;
    const k = Math.trunc((x - a) / step);
    const base = a + k * step;
    return at(k) + (x === base ? 0 : x > base ? piece(base, x) : -piece(x, base));
  };
}

export type Rule = 'left' | 'right' | 'mid' | 'trap';

export const RULES: { id: Rule; label: string }[] = [
  { id: 'left', label: 'Izquierda' },
  { id: 'right', label: 'Derecha' },
  { id: 'mid', label: 'Punto medio' },
  { id: 'trap', label: 'Trapecios' },
];

/**
 * A Riemann sum of f on [a, b] with n pieces: the total, and each piece as a polygon
 * (rectangles, or trapezoids for the trapezoid rule) to shade it.
 */
export function riemann(f: Fn, a: number, b: number, n: number, rule: Rule): { sum: number; pieces: Pt[][] } {
  const w = (b - a) / n;
  let sum = 0;
  const pieces: Pt[][] = [];
  for (let k = 0; k < n; k++) {
    const x0 = a + k * w, x1 = x0 + w;
    if (rule === 'trap') {
      const y0 = f(x0), y1 = f(x1);
      sum += ((y0 + y1) / 2) * w;
      pieces.push([[x0, 0], [x0, y0], [x1, y1], [x1, 0]]);
    } else {
      const y = f(rule === 'left' ? x0 : rule === 'right' ? x1 : (x0 + x1) / 2);
      sum += y * w;
      pieces.push([[x0, 0], [x0, y], [x1, y], [x1, 0]]);
    }
  }
  return { sum, pieces };
}

/** The value of a polynomial with coefficients c (c[k] multiplies (x − a)^k), by Horner. */
export function polyAt(c: number[], a: number, x: number): number {
  let y = 0;
  for (let k = c.length - 1; k >= 0; k--) y = y * (x - a) + c[k];
  return y;
}

/**
 * Taylor coefficients f⁽ᵏ⁾(a)/k! for k = 0…n, read with Cauchy's integral on a circle around a
 * when f can be evaluated at complex numbers (exact to rounding for analytic functions). The
 * circle shrinks until it agrees with f(a), f′(a) and f″(a) along the real line, which catches
 * poles and branch cuts inside it. Null when f can't be read that way.
 */
export function taylorCauchy(fz: (z: Complex) => Complex, f: Fn, a: number, n: number): number[] | null {
  const N = Math.max(64, 4 * n + 8);
  const fa = f(a), d1 = derivative(f, a), d2 = (f(a + 1e-3) - 2 * fa + f(a - 1e-3)) / 1e-6;
  if (![fa, d1].every(Number.isFinite)) return null;
  for (let r = 1; r >= 1 / 64; r /= 2) {
    const samples: Complex[] = [];
    let ok = true;
    for (let j = 0; j < N; j++) {
      const t = (2 * Math.PI * j) / N;
      const w = fz({ re: a + r * Math.cos(t), im: r * Math.sin(t) });
      if (!Number.isFinite(w.re) || !Number.isFinite(w.im)) { ok = false; break; }
      samples.push(w);
    }
    if (!ok) continue;
    // c_k = (1/N) Σ f(a + r e^{iθ_j}) e^{−ikθ_j} / r^k: the discrete Fourier sum of the samples.
    const c: number[] = [];
    for (let k = 0; k <= n; k++) {
      let re = 0;
      for (let j = 0; j < N; j++) {
        const t = (2 * Math.PI * j * k) / N;
        re += samples[j].re * Math.cos(t) + samples[j].im * Math.sin(t);
      }
      c.push(re / N / r ** k);
    }
    const scale = Math.max(1, Math.abs(fa), Math.abs(d1));
    const close = (u: number, v: number, tol: number) => Math.abs(u - v) <= tol * Math.max(scale, Math.abs(v));
    if (close(c[0], fa, 1e-8) && (n < 1 || close(c[1], d1, 1e-5)) && (n < 2 || !Number.isFinite(d2) || close(c[2], d2 / 2, 1e-2))) {
      return c.map((v) => (Math.abs(v) < 1e-13 * scale ? 0 : v));
    }
  }
  return null;
}

/**
 * Taylor coefficients from real values only, for functions that can't be read with complex
 * numbers (abs, floor…): a polynomial fitted to f at points close to a. Good to order 6 or so.
 */
export function taylorFit(f: Fn, a: number, n: number): number[] {
  const m = n + 1;
  const h = 0.05 * Math.max(1, Math.abs(a));
  // Chebyshev points on [a − h·m/2, a + h·m/2]: the fit stays stable as n grows.
  const xs = Array.from({ length: m }, (_, j) => a + ((h * m) / 2) * Math.cos(((2 * j + 1) * Math.PI) / (2 * m)));
  const A = xs.map((x) => Array.from({ length: m }, (_, k) => (x - a) ** k));
  const y = xs.map(f);
  return solve(A, y) ?? Array(m).fill(NaN);
}

/** Gaussian elimination with partial pivoting; null when the matrix is singular. */
function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-300) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = c + 1; r < n; r++) {
      const k = M[r][c] / M[c][c];
      for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j];
    }
  }
  const x = Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = M[r][n];
    for (let j = r + 1; j < n; j++) s -= M[r][j] * x[j];
    x[r] = s / M[r][r];
  }
  return x;
}

/**
 * The radius of convergence read from the coefficients (Cauchy–Hadamard on the last nonzero
 * ones): Infinity when they shrink faster than any power (sen, e^x), null when unclear.
 */
export function convergenceRadius(c: number[]): number | null {
  const nz = c.map((v, k) => [k, Math.abs(v)] as const).filter(([k, v]) => k > 0 && v > 0);
  if (nz.length < 4) return nz.length === 0 ? Infinity : null;
  const est = (k: number, v: number) => v ** (-1 / k);
  const mid = nz[Math.floor(nz.length / 2)], last = nz[nz.length - 1];
  const R1 = est(...mid), R2 = est(...last);
  if (!Number.isFinite(R2)) return null;
  // Still growing with k: the terms vanish faster than geometrically.
  if (R2 > 1.3 * R1 && R2 > 3) return Infinity;
  // Two consecutive nonzero terms give a sharper estimate than the k-th root.
  const prev = nz[nz.length - 2];
  return (prev[1] / last[1]) ** (1 / (last[0] - prev[0]));
}

export type Slope = (x: number, y: number) => number;

/** Euler's method for y′ = F(x, y) from (x0, y0) to xf in steps of h (backwards when xf < x0). */
export function euler(F: Slope, x0: number, y0: number, h: number, xf: number, maxSteps = 2000): Pt[] {
  const pts: Pt[] = [[x0, y0]];
  const dir = xf >= x0 ? 1 : -1;
  const n = Math.min(maxSteps, Math.ceil(Math.abs(xf - x0) / Math.abs(h) - 1e-9));
  let x = x0, y = y0;
  for (let k = 0; k < n && Number.isFinite(y); k++) {
    const step = dir * Math.min(Math.abs(h), Math.abs(xf - x));
    y += step * F(x, y);
    x += step;
    pts.push([x, y]);
  }
  return pts;
}

/** Runge–Kutta of order 4 with n steps from x0 to xf: practically the exact solution. */
export function rk4(F: Slope, x0: number, y0: number, xf: number, n = 400): Pt[] {
  const h = (xf - x0) / n;
  const pts: Pt[] = [[x0, y0]];
  let x = x0, y = y0;
  for (let k = 0; k < n && Number.isFinite(y); k++) {
    const k1 = F(x, y), k2 = F(x + h / 2, y + (h / 2) * k1), k3 = F(x + h / 2, y + (h / 2) * k2), k4 = F(x + h, y + h * k3);
    y += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    x += h;
    pts.push([x, y]);
  }
  return pts;
}

/** The area swept by r(θ) from a to b, ½∫r² dθ. */
export const polarArea = (r: Fn, a: number, b: number) => integral((t) => r(t) ** 2 / 2, a, b);

/**
 * n circular sectors that approximate that area, each with the radius at its middle angle: the
 * polygons to shade, and their total ½Σr²Δθ.
 */
export function polarSectors(r: Fn, a: number, b: number, n: number): { sum: number; pieces: Pt[][] } {
  const d = (b - a) / n;
  let sum = 0;
  const pieces: Pt[][] = [];
  for (let k = 0; k < n; k++) {
    const t0 = a + k * d, rho = r(t0 + d / 2);
    sum += (rho * rho * d) / 2;
    const arc: Pt[] = [[0, 0]];
    const m = Math.max(2, Math.ceil(Math.abs(d) / 0.05));
    for (let j = 0; j <= m; j++) {
      const t = t0 + (d * j) / m;
      arc.push([rho * Math.cos(t), rho * Math.sin(t)]);
    }
    pieces.push(arc);
  }
  return { sum, pieces };
}

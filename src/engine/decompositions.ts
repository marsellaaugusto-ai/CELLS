// Matrix factorizations, as a linear algebra course presents them:
//   • LU: P·A = L·U (Doolittle, swapping rows only when a pivot is 0, as done by hand);
//   • QR: A = Q·R (Householder reflections, with R's diagonal ≥ 0, so it matches Gram–Schmidt);
//   • Cholesky: A = L·Lᵀ for a symmetric positive definite A;
//   • SVD: A = U·Σ·Vᵀ (from the symmetric eigenproblem of AᵀA, fine for the sheet's small matrices);
//   • Gram–Schmidt on the columns of A, and least squares A·x ≈ b (through QR).
// Plain math on number[][]; matrixFunctions.ts turns it into sheet functions.

import { identity, LinalgError, multiply, symmetricEigen, tidy, type Matrix } from './linalg';

const size = (a: Matrix) => ({ rows: a.length, cols: a[0]?.length ?? 0 });
const transpose = (a: Matrix): Matrix => a[0].map((_, j) => a.map((r) => r[j]));
const largest = (a: Matrix) => a.reduce((m, r) => r.reduce((mm, x) => Math.max(mm, Math.abs(x)), m), 0);
const tol = (a: Matrix) => 1e-10 * Math.max(1, largest(a)) * Math.max(1, a.length, a[0]?.length ?? 0);
const clean = (a: Matrix): Matrix => {
  const s = Math.max(1, largest(a));
  return a.map((r) => r.map((x) => (Math.abs(x) < 1e-12 * s ? 0 : tidy(x, s))));
};
const dot = (u: number[], v: number[]) => u.reduce((s, x, i) => s + x * v[i], 0);
const norm = (u: number[]) => Math.sqrt(dot(u, u));
const column = (a: Matrix, j: number) => a.map((r) => r[j]);
const fromColumns = (cols: number[][], rows: number): Matrix => Array.from({ length: rows }, (_, i) => cols.map((c) => c[i]));

// ── LU ──

export interface LU {
  /** The row swaps: P·A = L·U. The identity when none was needed. */
  P: Matrix;
  L: Matrix;
  U: Matrix;
  /** How many swaps (the sign of det P). */
  swaps: number;
}

/** P·A = L·U for a square A. L has 1s on its diagonal; a row is swapped only when its pivot is 0. */
export function lu(a: Matrix): LU {
  const { rows: n, cols } = size(a);
  if (!n || n !== cols) throw new LinalgError('#VALUE!', 'La matriz tiene que ser cuadrada');
  const U = a.map((r) => [...r]);
  const L = identity(n);
  const perm = Array.from({ length: n }, (_, i) => i);
  const eps = tol(a);
  let swaps = 0;
  for (let k = 0; k < n; k++) {
    if (Math.abs(U[k][k]) <= eps) {
      let p = k + 1;
      while (p < n && Math.abs(U[p][k]) <= eps) p++;
      if (p < n) {
        [U[k], U[p]] = [U[p], U[k]];
        [perm[k], perm[p]] = [perm[p], perm[k]];
        // The multipliers already found move with their rows.
        for (let j = 0; j < k; j++) [L[k][j], L[p][j]] = [L[p][j], L[k][j]];
        swaps++;
      } else continue; // A zero column: nothing to eliminate (A is singular, U keeps a 0 pivot).
    }
    for (let i = k + 1; i < n; i++) {
      const m = U[i][k] / U[k][k];
      L[i][k] = m;
      for (let j = k; j < n; j++) U[i][j] -= m * U[k][j];
      U[i][k] = 0;
    }
  }
  const P = perm.map((p) => Array.from({ length: n }, (_, j) => (j === p ? 1 : 0)));
  return { P, L: clean(L), U: clean(U), swaps };
}

// ── QR ──

/**
 * A = Q·R. With m ≥ n rows, the reduced form: Q is m×n with orthonormal columns and R is n×n upper
 * triangular. With fewer rows than columns, Q is m×m and R is m×n. R's diagonal is never negative.
 */
export function qr(a: Matrix): { Q: Matrix; R: Matrix } {
  const { rows: m, cols: n } = size(a);
  if (!m || !n) throw new LinalgError('#VALUE!', 'La matriz está vacía');
  const R = a.map((r) => [...r]);
  let Q = identity(m);
  const steps = Math.min(m - 1, n);
  for (let k = 0; k < steps; k++) {
    const x = R.slice(k).map((r) => r[k]);
    const alpha = norm(x);
    if (alpha === 0) continue;
    const v = [...x];
    v[0] += (x[0] >= 0 ? 1 : -1) * alpha;
    const vv = dot(v, v);
    if (vv === 0) continue;
    // H = I − 2vvᵀ/vᵀv applied to the rows k… of R, and accumulated into Q (Q ← Q·H).
    for (let j = 0; j < n; j++) {
      let s = 0;
      for (let i = k; i < m; i++) s += v[i - k] * R[i][j];
      const f = (2 * s) / vv;
      for (let i = k; i < m; i++) R[i][j] -= f * v[i - k];
    }
    for (let i = 0; i < m; i++) {
      let s = 0;
      for (let t = k; t < m; t++) s += Q[i][t] * v[t - k];
      const f = (2 * s) / vv;
      for (let t = k; t < m; t++) Q[i][t] -= f * v[t - k];
    }
  }
  // Flip signs so R's diagonal is ≥ 0: then Q's columns are those of Gram–Schmidt.
  for (let k = 0; k < Math.min(m, n); k++) {
    if (R[k][k] < 0) {
      R[k] = R[k].map((x) => -x);
      Q = Q.map((r) => r.map((x, j) => (j === k ? -x : x)));
    }
  }
  const r = Math.min(m, n);
  return { Q: clean(Q.map((row) => row.slice(0, r))), R: clean(R.slice(0, r)) };
}

// ── Cholesky ──

/** A = L·Lᵀ, L lower triangular with a positive diagonal. #NUM! when A isn't positive definite. */
export function cholesky(a: Matrix): Matrix {
  const { rows: n, cols } = size(a);
  if (!n || n !== cols) throw new LinalgError('#VALUE!', 'La matriz tiene que ser cuadrada');
  const eps = tol(a);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Math.abs(a[i][j] - a[j][i]) > eps) throw new LinalgError('#NUM!', 'Cholesky necesita una matriz simétrica');
  const L: Matrix = Array.from({ length: n }, () => Array(n).fill(0));
  for (let j = 0; j < n; j++) {
    let d = a[j][j];
    for (let k = 0; k < j; k++) d -= L[j][k] ** 2;
    if (!(d > eps)) throw new LinalgError('#NUM!', 'La matriz no es definida positiva');
    L[j][j] = Math.sqrt(d);
    for (let i = j + 1; i < n; i++) {
      let s = a[i][j];
      for (let k = 0; k < j; k++) s -= L[i][k] * L[j][k];
      L[i][j] = s / L[j][j];
    }
  }
  return clean(L);
}

// ── Gram–Schmidt ──

/**
 * Gram–Schmidt on the columns of A: each column minus its projections on the ones before. Unit
 * length when `normalize`; a column that depends on the previous ones becomes 0.
 */
export function gramSchmidt(a: Matrix, normalize = true): Matrix {
  const { rows: m, cols: n } = size(a);
  if (!m || !n) throw new LinalgError('#VALUE!', 'La matriz está vacía');
  const eps = tol(a);
  const out: number[][] = [];
  const units: number[][] = [];
  for (let j = 0; j < n; j++) {
    const w = column(a, j);
    // Modified Gram–Schmidt: subtract each projection from the running vector (same result, less rounding).
    for (const q of units) {
      const c = dot(w, q);
      for (let i = 0; i < m; i++) w[i] -= c * q[i];
    }
    const len = norm(w);
    if (len <= eps) {
      out.push(Array(m).fill(0));
      continue;
    }
    const q = w.map((x) => x / len);
    units.push(q);
    out.push(normalize ? q : w);
  }
  return clean(fromColumns(out, m));
}

// ── SVD ──

export interface SVD {
  U: Matrix;
  /** The singular values, largest first (as many as min(m, n)). */
  s: number[];
  V: Matrix;
}

/**
 * A = U·Σ·Vᵀ, the reduced form: with r = min(m, n), U is m×r, Σ is r×r and V is n×r. The columns of
 * V are eigenvectors of AᵀA, σᵢ = √λᵢ, and uᵢ = A·vᵢ/σᵢ (completed to an orthonormal set when σᵢ = 0).
 */
export function svd(a: Matrix): SVD {
  const { rows: m, cols: n } = size(a);
  if (!m || !n) throw new LinalgError('#VALUE!', 'La matriz está vacía');
  // Work with the side that has fewer columns: Aᵀ's SVD is A's with U and V swapped.
  if (n > m) {
    const t = svd(transpose(a));
    return { U: t.V, s: t.s, V: t.U };
  }
  const { values, vectors } = symmetricEigen(multiply(transpose(a), a));
  const order = values.map((v, i) => [v, i] as const).sort((x, y) => y[0] - x[0]);
  const s = order.map(([v]) => Math.sqrt(Math.max(0, v)));
  const vCols = order.map(([, i]) => column(vectors, i));
  const eps = tol(a) * 10;
  const uCols: number[][] = [];
  vCols.forEach((v, k) => {
    const av = a.map((row) => dot(row, v));
    if (s[k] > eps) uCols.push(av.map((x) => x / s[k]));
    else {
      // A zero singular value: any unit vector orthogonal to the u's found so far.
      for (let e = 0; e < m; e++) {
        const w = Array.from({ length: m }, (_, i) => (i === e ? 1 : 0));
        for (const u of uCols) {
          const c = dot(w, u);
          for (let i = 0; i < m; i++) w[i] -= c * u[i];
        }
        const len = norm(w);
        if (len > 1e-6) {
          uCols.push(w.map((x) => x / len));
          break;
        }
      }
    }
  });
  // The sign of each pair (uᵢ, vᵢ) is free: make vᵢ's largest entry positive, so results are stable.
  vCols.forEach((v, k) => {
    const big = v.reduce((b, x) => (Math.abs(x) > Math.abs(b) ? x : b), 0);
    if (big < 0) {
      vCols[k] = v.map((x) => -x);
      uCols[k] = uCols[k].map((x) => -x);
    }
  });
  return { U: clean(fromColumns(uCols, m)), s: s.map((x) => (x < eps ? 0 : tidy(x))), V: clean(fromColumns(vCols, n)) };
}

// ── Least squares ──

/**
 * The x that makes ‖A·x − b‖ smallest, from R·x = Qᵀ·b. Needs independent columns (rank n);
 * otherwise #NUM!. With a square invertible A, it is the solution of A·x = b.
 */
export function leastSquares(a: Matrix, b: number[]): number[] {
  const { rows: m, cols: n } = size(a);
  if (b.length !== m) throw new LinalgError('#VALUE!', 'b tiene que tener un número por fila de A');
  if (m < n) throw new LinalgError('#NUM!', 'Hay menos ecuaciones que incógnitas: la solución no es única');
  const { Q, R } = qr(a);
  const eps = tol(a) * 10;
  const qtb = transpose(Q).map((q) => dot(q, b));
  const x = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    if (Math.abs(R[i][i]) <= eps) throw new LinalgError('#NUM!', 'Las columnas de A no son independientes');
    let s = qtb[i];
    for (let j = i + 1; j < n; j++) s -= R[i][j] * x[j];
    x[i] = s / R[i][i];
  }
  return x.map((v) => tidy(v));
}

/** The least squares polynomial of a degree through points (x, y): coefficients c₀, c₁, … (lowest first). */
export function polyFit(xs: number[], ys: number[], degree: number): number[] {
  const design = xs.map((x) => Array.from({ length: degree + 1 }, (_, k) => x ** k));
  return leastSquares(design, ys);
}

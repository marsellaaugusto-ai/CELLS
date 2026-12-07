// Linear algebra for the matrix functions of the sheet: rank, null space, determinant,
// eigenvalues, characteristic and minimal polynomials, Jordan form, signature…
//
// Plain math on number[][], without the formula engine (matrixFunctions.ts wraps it). Matrices
// in a spreadsheet are small (a few rows, rarely more than 20), so the methods chosen are the
// clear ones from a linear algebra course, with a tolerance for the rounding of decimals:
//   • rank, null space, reduced row echelon form: Gauss–Jordan with partial pivoting;
//   • characteristic polynomial: Faddeev–LeVerrier;
//   • eigenvalues: Jacobi for symmetric matrices (exact enough and real), otherwise the roots of
//     the characteristic polynomial (Durand–Kerner), a repeated root taken as its cluster's mean;
//   • minimal polynomial: the first power of A that is a combination of the lower ones;
//   • Jordan form: block sizes from the ranks of (A − λI)^k.

export type Matrix = number[][];
export interface Complex {
  re: number;
  im: number;
}

export class LinalgError extends Error {
  constructor(
    /** The spreadsheet error to show: #VALUE! for a wrong shape, #NUM! when there's no answer. */
    readonly code: '#VALUE!' | '#NUM!',
    message: string,
  ) {
    super(message);
  }
}

// ── Basics ──

const size = (a: Matrix) => ({ rows: a.length, cols: a[0]?.length ?? 0 });
const copy = (a: Matrix): Matrix => a.map((r) => [...r]);
export const identity = (n: number): Matrix => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1 : 0)));

export function square(a: Matrix): number {
  const { rows, cols } = size(a);
  if (!rows || rows !== cols) throw new LinalgError('#VALUE!', 'La matriz tiene que ser cuadrada');
  return rows;
}

export function multiply(a: Matrix, b: Matrix): Matrix {
  const n = a.length, m = b[0].length, k = b.length;
  return Array.from({ length: n }, (_, i) =>
    Array.from({ length: m }, (_, j) => {
      let s = 0;
      for (let t = 0; t < k; t++) s += a[i][t] * b[t][j];
      return s;
    }),
  );
}

const shiftBy = (a: Matrix, lambda: number): Matrix => a.map((r, i) => r.map((x, j) => (i === j ? x - lambda : x)));
const largest = (a: Matrix) => a.reduce((m, r) => r.reduce((mm, x) => Math.max(mm, Math.abs(x)), m), 0);

/** What counts as zero for this matrix: small next to its largest entry. */
const tolerance = (a: Matrix, rel = 1e-10) => rel * Math.max(1, largest(a)) * Math.max(1, a.length);

/** Clears the rounding noise of a result: 2.9999999999 → 3, 1e-17 → 0. */
export function tidy(x: number, scale = 1): number {
  const r = Math.round(x);
  if (Math.abs(x - r) < 1e-9 * Math.max(1, scale, Math.abs(x))) return r === 0 ? 0 : r;
  return x;
}

export function power(a: Matrix, k: number): Matrix {
  const n = square(a);
  if (!Number.isInteger(k)) throw new LinalgError('#VALUE!', 'La potencia tiene que ser entera');
  let base = k < 0 ? inverse(a) : a;
  let out = identity(n);
  for (let e = Math.abs(k); e > 0; e >>= 1) {
    if (e & 1) out = multiply(out, base);
    base = multiply(base, base);
  }
  return out;
}

export const trace = (a: Matrix) => {
  const n = square(a);
  let s = 0;
  for (let i = 0; i < n; i++) s += a[i][i];
  return s;
};

/** Frobenius norm: the square root of the sum of every entry squared. */
export const frobenius = (a: Matrix) => Math.sqrt(a.reduce((s, r) => s + r.reduce((t, x) => t + x * x, 0), 0));

export function isSymmetric(a: Matrix): boolean {
  const { rows, cols } = size(a);
  if (rows !== cols) return false;
  const tol = tolerance(a, 1e-9);
  for (let i = 0; i < rows; i++) for (let j = i + 1; j < rows; j++) if (Math.abs(a[i][j] - a[j][i]) > tol) return false;
  return true;
}

// ── Elimination ──

/** Reduced row echelon form, and which columns hold a pivot. */
export function rref(a: Matrix, rel = 1e-10): { r: Matrix; pivots: number[] } {
  const m = copy(a);
  const { rows, cols } = size(m);
  const tol = tolerance(a, rel);
  const pivots: number[] = [];
  let row = 0;
  for (let c = 0; c < cols && row < rows; c++) {
    let p = row;
    for (let i = row + 1; i < rows; i++) if (Math.abs(m[i][c]) > Math.abs(m[p][c])) p = i;
    if (Math.abs(m[p][c]) <= tol) {
      for (let i = row; i < rows; i++) m[i][c] = 0;
      continue;
    }
    [m[row], m[p]] = [m[p], m[row]];
    const pivot = m[row][c];
    for (let j = 0; j < cols; j++) m[row][j] /= pivot;
    for (let i = 0; i < rows; i++) {
      if (i === row || m[i][c] === 0) continue;
      const f = m[i][c];
      for (let j = 0; j < cols; j++) m[i][j] -= f * m[row][j];
    }
    pivots.push(c);
    row++;
  }
  return { r: m.map((r) => r.map((x) => tidy(x))), pivots };
}

export const rank = (a: Matrix, rel?: number) => rref(a, rel).pivots.length;
export const nullity = (a: Matrix) => size(a).cols - rank(a);

/** A basis of the null space (the kernel), as columns. An empty array when it is {0}. */
export function nullSpace(a: Matrix, rel?: number): Matrix[] {
  const { r, pivots } = rref(a, rel);
  const cols = size(a).cols;
  const free = Array.from({ length: cols }, (_, j) => j).filter((j) => !pivots.includes(j));
  return free.map((f) => {
    const v = Array(cols).fill(0);
    v[f] = 1;
    pivots.forEach((pc, i) => (v[pc] = -r[i][f]));
    return v.map((x) => [x]);
  });
}

export function determinant(a: Matrix): number {
  const n = square(a);
  const m = copy(a);
  let det = 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(m[i][c]) > Math.abs(m[p][c])) p = i;
    if (m[p][c] === 0) return 0;
    if (p !== c) {
      [m[c], m[p]] = [m[p], m[c]];
      det = -det;
    }
    det *= m[c][c];
    for (let i = c + 1; i < n; i++) {
      const f = m[i][c] / m[c][c];
      for (let j = c; j < n; j++) m[i][j] -= f * m[c][j];
    }
  }
  return tidy(det, largest(a) ** n);
}

/** Inverse by Gauss–Jordan; #NUM! when the matrix is singular. */
export function inverse(a: Matrix): Matrix {
  const n = square(a);
  const { r, pivots } = rref(a.map((row, i) => [...row, ...identity(n)[i]]), 1e-12);
  if (pivots.length < n || pivots[n - 1] !== n - 1) throw new LinalgError('#NUM!', 'La matriz no es invertible (su determinante es 0)');
  return r.map((row) => row.slice(n));
}

// ── Polynomials ──

/**
 * Characteristic polynomial det(λI − A), monic, highest degree first: [1, c₁, …, cₙ].
 * det(A − λI) is the same times (−1)ⁿ.
 */
export function charPoly(a: Matrix): number[] {
  const n = square(a);
  const coef = [1];
  let m = identity(n).map((r) => r.map(() => 0));
  let c = 1;
  for (let k = 1; k <= n; k++) {
    // M_k = A·M_{k−1} + c_{k−1}·I,  c_k = −tr(A·M_k)/k
    m = multiply(a, m).map((row, i) => row.map((x, j) => (i === j ? x + c : x)));
    c = -trace(multiply(a, m)) / k;
    coef.push(c);
  }
  const scale = Math.max(1, largest(a));
  return coef.map((x, k) => tidy(x, scale ** k));
}

/** Value of a polynomial (highest degree first) at a complex point. */
function evalAt(p: number[], z: Complex): Complex {
  let re = 0, im = 0;
  for (const c of p) [re, im] = [re * z.re - im * z.im + c, re * z.im + im * z.re];
  return { re, im };
}

const div = (a: Complex, b: Complex): Complex => {
  const d = b.re * b.re + b.im * b.im;
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
};

/** Every root of a polynomial (highest degree first, leading coefficient ≠ 0): Durand–Kerner. */
export function polyRoots(p: number[]): Complex[] {
  const n = p.length - 1;
  if (n < 1) return [];
  const monic = p.map((c) => c / p[0]);
  const radius = 1 + Math.max(...monic.slice(1).map(Math.abs));
  let z: Complex[] = Array.from({ length: n }, (_, k) => ({ re: radius * Math.cos((2 * Math.PI * k) / n + 0.4), im: radius * Math.sin((2 * Math.PI * k) / n + 0.4) }));
  for (let it = 0; it < 2000; it++) {
    let moved = 0;
    z = z.map((zi, i) => {
      let den: Complex = { re: 1, im: 0 };
      z.forEach((zj, j) => {
        if (j === i) return;
        const d = { re: zi.re - zj.re, im: zi.im - zj.im };
        den = { re: den.re * d.re - den.im * d.im, im: den.re * d.im + den.im * d.re };
      });
      const step = div(evalAt(monic, zi), den);
      moved = Math.max(moved, Math.hypot(step.re, step.im));
      return { re: zi.re - step.re, im: zi.im - step.im };
    });
    if (moved < 1e-14 * radius) break;
  }
  return z;
}

/** Derivative of a polynomial (highest degree first). */
const derivative = (p: number[]) => p.slice(0, -1).map((c, i) => c * (p.length - 1 - i));

/**
 * Sharpens a root of multiplicity m: it is a simple root of the (m−1)-th derivative, where
 * Newton's method converges fast and exactly.
 */
function polish(p: number[], z: Complex, m: number): Complex {
  let q = p;
  for (let k = 1; k < m; k++) q = derivative(q);
  const dq = derivative(q);
  for (let it = 0; it < 20 && dq.length; it++) {
    const d = evalAt(dq, z);
    if (Math.hypot(d.re, d.im) === 0) break;
    const step = div(evalAt(q, z), d);
    z = { re: z.re - step.re, im: z.im - step.im };
    if (Math.hypot(step.re, step.im) < 1e-15 * Math.max(1, Math.hypot(z.re, z.im))) break;
  }
  return z;
}

// ── Eigenvalues ──

/** Eigenvalues and orthonormal eigenvectors (columns of `vectors`) of a symmetric matrix: Jacobi. */
export function symmetricEigen(a: Matrix): { values: number[]; vectors: Matrix } {
  const n = square(a);
  const m = copy(a);
  const v = identity(n);
  for (let sweep = 0; sweep < 100; sweep++) {
    let off = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) off += m[i][j] ** 2;
    if (off < 1e-30 * Math.max(1, largest(a)) ** 2) break;
    for (let p = 0; p < n; p++)
      for (let q = p + 1; q < n; q++) {
        if (Math.abs(m[p][q]) < 1e-300) continue;
        const theta = (m[q][q] - m[p][p]) / (2 * m[p][q]);
        const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
        const c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < n; k++) {
          const mkp = m[k][p], mkq = m[k][q];
          m[k][p] = c * mkp - s * mkq;
          m[k][q] = s * mkp + c * mkq;
        }
        for (let k = 0; k < n; k++) {
          const mpk = m[p][k], mqk = m[q][k];
          m[p][k] = c * mpk - s * mqk;
          m[q][k] = s * mpk + c * mqk;
        }
        for (let k = 0; k < n; k++) {
          const vkp = v[k][p], vkq = v[k][q];
          v[k][p] = c * vkp - s * vkq;
          v[k][q] = s * vkp + c * vkq;
        }
      }
  }
  const scale = Math.max(1, largest(a));
  const order = Array.from({ length: n }, (_, i) => i).sort((x, y) => m[y][y] - m[x][x]);
  return {
    values: order.map((i) => tidy(m[i][i], scale)),
    vectors: v.map((row) => order.map((i) => row[i])),
  };
}

/** An eigenvalue and how many times it is a root of the characteristic polynomial. */
export interface Eigen {
  value: Complex;
  multiplicity: number;
}

/**
 * The eigenvalues, each with its algebraic multiplicity: real ones from largest to smallest,
 * then complex ones (each followed by its conjugate).
 */
export function eigenvalues(a: Matrix): Eigen[] {
  square(a);
  const scale = Math.max(1, largest(a));
  const symmetric = isSymmetric(a);
  const poly = symmetric ? null : charPoly(a);
  const roots = poly ? polyRoots(poly) : symmetricEigen(a).values.map((re) => ({ re, im: 0 }));
  // A repeated root comes out as a small cloud of nearby values: group them, take the mean.
  // A root repeated k times spreads about ε^(1/k): 10⁻⁵ for a triple one. Values closer than
  // `near` to any value of a group join it.
  const near = 1e-4 * scale;
  let groups: Complex[][] = roots.map((z) => [z]);
  for (let merged = true; merged; ) {
    merged = false;
    outer: for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++)
        if (groups[i].some((x) => groups[j].some((y) => Math.hypot(x.re - y.re, x.im - y.im) < near))) {
          groups[i] = [...groups[i], ...groups[j]];
          groups = groups.filter((_, k) => k !== j);
          merged = true;
          break outer;
        }
  }
  const out = groups.map((g) => {
    let z = { re: g.reduce((s, x) => s + x.re, 0) / g.length, im: g.reduce((s, x) => s + x.im, 0) / g.length };
    if (poly) z = polish(poly, z, g.length);
    const { re, im } = z;
    const small = 1e-9 * scale;
    return { value: { re: tidy(re, scale), im: Math.abs(im) < small ? 0 : tidy(im, scale) }, multiplicity: g.length };
  });
  return out.sort((x, y) => {
    const xr = x.value.im === 0, yr = y.value.im === 0;
    if (xr !== yr) return xr ? -1 : 1;
    return y.value.re - x.value.re || y.value.im - x.value.im;
  });
}

/** Eigenvalues repeated as many times as their multiplicity (n of them). */
export const eigenvalueList = (a: Matrix): Complex[] => eigenvalues(a).flatMap((e) => Array(e.multiplicity).fill(e.value));

/** For each real eigenvalue, a basis of its eigenvectors (unit length), side by side as columns. */
export function eigenvectors(a: Matrix): { values: number[]; vectors: Matrix } {
  const n = square(a);
  if (isSymmetric(a)) {
    const { values, vectors } = symmetricEigen(a);
    return { values, vectors: vectors.map((r) => r.map((x) => tidy(x))) };
  }
  const values: number[] = [];
  const cols: number[][] = [];
  for (const e of eigenvalues(a)) {
    if (e.value.im !== 0) continue;
    for (const v of nullSpace(shiftBy(a, e.value.re), 1e-7)) {
      const flat = v.map((r) => r[0]);
      const len = Math.hypot(...flat);
      const lead = flat.find((x) => Math.abs(x) > 1e-12) ?? 1;
      cols.push(flat.map((x) => tidy((x / len) * Math.sign(lead))));
      values.push(e.value.re);
    }
  }
  if (!cols.length) throw new LinalgError('#NUM!', 'No tiene autovalores reales');
  return { values, vectors: Array.from({ length: n }, (_, i) => cols.map((c) => c[i])) };
}

// ── Minimal polynomial, Jordan form, signature ──

/**
 * Minimal polynomial, monic, highest degree first: the first power Aᵏ that is a combination of
 * I, A, …, Aᵏ⁻¹ gives Aᵏ + c₁Aᵏ⁻¹ + … + cₖI = 0.
 */
export function minimalPoly(a: Matrix): number[] {
  const n = square(a);
  const flat = (m: Matrix) => m.flat();
  const powers = [flat(identity(n))];
  let p = identity(n);
  for (let k = 1; k <= n; k++) {
    p = multiply(p, a);
    powers.push(flat(p));
    // Columns scaled to length 1, so a large power doesn't hide the small ones from the tolerance.
    const norms = powers.map((v) => Math.hypot(...v) || 1);
    const m = powers[0].map((_, row) => powers.map((v, j) => v[row] / norms[j]));
    const [basis] = nullSpace(m, 1e-8);
    if (!basis) continue;
    const c = basis.map((r, j) => r[0] / norms[j]); // c₀·I + c₁·A + … + c_k·Aᵏ = 0
    const lead = c[k];
    if (Math.abs(lead) < 1e-14) continue;
    const scale = Math.max(1, largest(a));
    return c.reverse().map((x, i) => tidy(x / lead, scale ** i));
  }
  return charPoly(a); // never reached: Cayley–Hamilton
}

/**
 * Real Jordan form. For each real eigenvalue λ the sizes of its blocks come from the ranks of
 * (A − λI)ᵏ: blocks of size ≥ k = rank((A−λI)ᵏ⁻¹) − rank((A−λI)ᵏ). A pair a ± bi becomes the 2×2
 * block [[a, −b], [b, a]] (taken as diagonalizable). Blocks go from the largest eigenvalue down.
 */
export function jordanForm(a: Matrix): Matrix {
  const n = square(a);
  const blocks: Matrix[] = [];
  for (const e of eigenvalues(a)) {
    const { re, im } = e.value;
    if (im < 0) continue; // its conjugate already gave the block
    if (im > 0) {
      for (let k = 0; k < e.multiplicity; k++) blocks.push([[re, -im], [im, re]]);
      continue;
    }
    const b = shiftBy(a, re);
    const sizes: number[] = []; // sizes[k] = how many blocks have size ≥ k
    let before = n, total = 0, pk = identity(n);
    for (let k = 1; k <= n; k++) {
      pk = multiply(pk, b);
      const r = rank(pk, 1e-6);
      sizes[k] = before - r;
      before = r;
      total += sizes[k];
      if (sizes[k] === 0 || total >= e.multiplicity) break;
    }
    // Blocks of exactly size k = (≥k) − (≥k+1); largest first.
    for (let k = sizes.length - 1; k >= 1; k--) {
      const exactly = (sizes[k] ?? 0) - (sizes[k + 1] ?? 0);
      for (let t = 0; t < exactly; t++) blocks.push(Array.from({ length: k }, (_, i) => Array.from({ length: k }, (_, j) => (i === j ? re : j === i + 1 ? 1 : 0))));
    }
  }
  const total = blocks.reduce((s, b) => s + b.length, 0);
  if (total !== n) throw new LinalgError('#NUM!', 'No se pudo separar la forma de Jordan (autovalores muy cercanos)');
  const j = identity(n).map((r) => r.map(() => 0));
  let at = 0;
  for (const b of blocks) {
    b.forEach((row, i) => row.forEach((x, k) => (j[at + i][at + k] = x)));
    at += b.length;
  }
  return j;
}

/** Signature of a symmetric matrix: how many eigenvalues are positive, negative and zero. */
export function signature(a: Matrix): [number, number, number] {
  if (!isSymmetric(a)) throw new LinalgError('#VALUE!', 'La signatura es de matrices simétricas');
  const tol = tolerance(a, 1e-9);
  const values = symmetricEigen(a).values;
  return [values.filter((x) => x > tol).length, values.filter((x) => x < -tol).length, values.filter((x) => Math.abs(x) <= tol).length];
}

// ── Properties ──

export const isInvertible = (a: Matrix) => (square(a), rank(a) === a.length);

export function isOrthogonal(a: Matrix): boolean {
  const n = square(a);
  const p = multiply(a.map((_, i) => a.map((r) => r[i])), a);
  return p.every((row, i) => row.every((x, j) => Math.abs(x - (i === j ? 1 : 0)) < 1e-9 * n));
}

/** Diagonalizable over the complex numbers: every eigenvalue has as many eigenvectors as its multiplicity. */
export function isDiagonalizable(a: Matrix): boolean {
  if (isSymmetric(a)) return true;
  const n = square(a);
  return eigenvalues(a).every((e) => e.value.im !== 0 || (e.multiplicity === 1 || n - rank(shiftBy(a, e.value.re), 1e-6) === e.multiplicity));
}

/** Symmetric with every eigenvalue positive. */
export const isPositiveDefinite = (a: Matrix) => isSymmetric(a) && signature(a)[0] === a.length;

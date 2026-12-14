// Calculus on data in cells: derivatives of a column of values (evenly spaced or not), partial
// derivatives of a block (∂/∂x across the columns, ∂/∂y or ∂/∂t down the rows), the Laplacian and
// the gradient, integrals of data, and Savitzky–Golay smoothing. Plus the stability number of
// the explicit (FTCS) heat scheme. Everything is plain arrays, so it can be tested on its own; the
// sheet functions are in gridFunctions.ts.
//
// Derivatives use Fornberg's weights: for any set of nearby points they give the exact
// derivative of the polynomial through them, so uneven spacing and the ends of the data are
// handled the same way as the middle.

export class GridError extends Error {
  constructor(public code: '#VALUE!' | '#NUM!' | '#DIV/0!', message: string) {
    super(message);
  }
}

/**
 * Fornberg's algorithm: weights w[k][j] such that f⁽ᵏ⁾(z) ≈ Σⱼ w[k][j]·f(xⱼ), for k = 0…m.
 * (B. Fornberg, Generation of finite difference formulas on arbitrarily spaced grids, 1988.)
 */
export function fornberg(z: number, x: number[], m: number): number[][] {
  const n = x.length - 1;
  const c: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  let c1 = 1, c4 = x[0] - z;
  c[0][0] = 1;
  for (let i = 1; i <= n; i++) {
    const mn = Math.min(i, m);
    let c2 = 1;
    const c5 = c4;
    c4 = x[i] - z;
    for (let j = 0; j < i; j++) {
      const c3 = x[i] - x[j];
      c2 *= c3;
      if (j === i - 1) {
        for (let k = mn; k >= 1; k--) c[k][i] = (c1 * (k * c[k - 1][i - 1] - c5 * c[k][i - 1])) / c2;
        c[0][i] = (-c1 * c5 * c[0][i - 1]) / c2;
      }
      for (let k = mn; k >= 1; k--) c[k][j] = (c4 * c[k][j] - k * c[k - 1][j]) / c3;
      c[0][j] = (c4 * c[0][j]) / c3;
    }
    c1 = c2;
  }
  return c;
}

/** Points per stencil: 3 for 1st and 2nd derivatives, 5 for 3rd and 4th (second-order accurate). */
const stencilSize = (order: number) => (order % 2 ? order + 2 : order + 1);

function checkX(x: number[]) {
  for (let i = 1; i < x.length; i++) {
    if (!(x[i] > x[i - 1]) && !(x[i] < x[i - 1])) throw new GridError('#DIV/0!', `Hay dos x iguales (fila ${i} y ${i + 1}): no se puede derivar entre ellos.`);
    if ((x[i] - x[i - 1]) * (x[1] - x[0]) < 0) throw new GridError('#VALUE!', 'Las x tienen que ir siempre en el mismo sentido (crecientes o decrecientes).');
  }
}

/**
 * The derivative of order `order` of values y at points x (1, 2, 3… when x is omitted).
 * Each point uses its nearest neighbours: centered inside, one more point at the ends.
 */
export function derivData(y: number[], x: number[] | null, order = 1): number[] {
  const n = y.length;
  if (!Number.isInteger(order) || order < 1 || order > 4) throw new GridError('#NUM!', 'El orden va de 1 a 4.');
  const xs = x ?? y.map((_, i) => i + 1);
  if (xs.length !== n) throw new GridError('#VALUE!', 'Los valores y las x tienen que tener el mismo largo.');
  checkX(xs);
  const size = stencilSize(order);
  if (n < order + 1) throw new GridError('#VALUE!', `Hacen falta al menos ${order + 1} valores para una derivada de orden ${order}.`);
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const half = Math.floor(size / 2);
    // At the ends the stencil is one-sided: one more point keeps the same accuracy.
    const edge = i < half || i > n - 1 - half;
    const k = Math.min(n, edge ? size + 1 : size);
    const lo = Math.max(0, Math.min(i - Math.floor(k / 2), n - k));
    const idx = Array.from({ length: k }, (_, j) => lo + j);
    const w = fornberg(xs[i], idx.map((j) => xs[j]), order)[order];
    out.push(idx.reduce((s, j, t) => s + w[t] * y[j], 0));
  }
  return out;
}

/** Noise in the data, from the third differences (smooth data has tiny ones): σ estimate. */
export function noiseLevel(y: number[]): number {
  if (y.length < 8) return 0;
  const d3: number[] = [];
  for (let i = 0; i + 3 < y.length; i++) d3.push(Math.abs(y[i + 3] - 3 * y[i + 2] + 3 * y[i + 1] - y[i]));
  d3.sort((a, b) => a - b);
  const median = d3[d3.length >> 1];
  // A third difference of white noise has variance 20σ²; the median of |N(0,1)| is 0,6745.
  return median / (0.6745 * Math.sqrt(20));
}

const rms = (v: number[]) => Math.sqrt(v.reduce((s, x) => s + x * x, 0) / Math.max(1, v.length));

/**
 * A note when the derivative is mostly noise: σ of the data amplified by the stencil compared
 * with the size of the derivative itself.
 */
export function noiseNote(y: number[], x: number[] | null, order: number, d: number[]): string | null {
  const sigma = noiseLevel(y);
  if (!(sigma > 0)) return null;
  const xs = x ?? y.map((_, i) => i + 1);
  const h = Math.abs(xs[xs.length - 1] - xs[0]) / (xs.length - 1);
  const mid = Math.floor(xs.length / 2);
  const size = stencilSize(order);
  const lo = Math.max(0, Math.min(mid - (size >> 1), xs.length - size));
  const w = fornberg(xs[mid], xs.slice(lo, lo + size), order)[order];
  const amplified = sigma * Math.sqrt(w.reduce((s, v) => s + v * v, 0));
  const size_ = rms(d);
  if (amplified < 0.1 * size_ || amplified < 1e-12) return null;
  const fmt = (v: number) => (+v.toPrecision(2)).toLocaleString('es-AR');
  return `Los datos tienen ruido (≈ ±${fmt(sigma)}) y la derivada lo amplifica a ≈ ±${fmt(amplified)}${amplified > size_ ? ', más que la derivada misma' : ''}. Probá SUAVIZAR los datos antes de derivar, o con un paso más grande (h = ${fmt(h)}).`;
}

export type Axis = 'x' | 'y' | 't';

/** A block's partial derivative: x across the columns (spacing dx), y or t down the rows (dy). */
export function partial(block: number[][], axis: Axis, order = 1, dx = 1, dy = 1): number[][] {
  if (!(dx > 0) || !(dy > 0)) throw new GridError('#NUM!', 'Los pasos dx y dy tienen que ser positivos.');
  const rows = block.length, cols = block[0]?.length ?? 0;
  if (axis === 'x') {
    if (cols < order + 1) throw new GridError('#VALUE!', `Para ∂/∂x hacen falta al menos ${order + 1} columnas.`);
    const xs = Array.from({ length: cols }, (_, j) => j * dx);
    return block.map((row) => derivData(row, xs, order));
  }
  if (rows < order + 1) throw new GridError('#VALUE!', `Para ∂/∂${axis} hacen falta al menos ${order + 1} filas.`);
  const ys = Array.from({ length: rows }, (_, i) => i * dy);
  const out = block.map((row) => row.map(() => 0));
  for (let j = 0; j < cols; j++) {
    const d = derivData(block.map((row) => row[j]), ys, order);
    d.forEach((v, i) => (out[i][j] = v));
  }
  return out;
}

/** ∇²u = ∂²u/∂x² + ∂²u/∂y² (only the direction a one-row or one-column block has). */
export function laplacian(block: number[][], dx = 1, dy = 1): number[][] {
  const rows = block.length, cols = block[0]?.length ?? 0;
  const xx = cols >= 3 ? partial(block, 'x', 2, dx, dy) : null;
  const yy = rows >= 3 ? partial(block, 'y', 2, dx, dy) : null;
  if (!xx && !yy) throw new GridError('#VALUE!', 'El laplaciano necesita al menos 3 filas o 3 columnas.');
  return block.map((row, i) => row.map((_, j) => (xx?.[i][j] ?? 0) + (yy?.[i][j] ?? 0)));
}

/** |∇u| (or its direction in degrees, or one component) at each cell. */
export function gradient(block: number[][], dx = 1, dy = 1, what: 'modulo' | 'angulo' | 'x' | 'y' = 'modulo'): number[][] {
  const rows = block.length, cols = block[0]?.length ?? 0;
  const gx = cols >= 2 ? partial(block, 'x', 1, dx, dy) : block.map((r) => r.map(() => 0));
  // Rows go down the sheet; y grows upwards, as on paper.
  const gy = rows >= 2 ? partial(block, 'y', 1, dx, dy).map((r) => r.map((v) => -v)) : block.map((r) => r.map(() => 0));
  return block.map((row, i) =>
    row.map((_, j) => {
      const a = gx[i][j], b = gy[i][j];
      return what === 'x' ? a : what === 'y' ? b : what === 'angulo' ? (Math.atan2(b, a) * 180) / Math.PI : Math.hypot(a, b);
    }),
  );
}

/** ∫ y dx over the data, by trapezoids; or the running integral from the first point. */
export function integrateData(y: number[], x: number[] | null, cumulative = false): number[] {
  const xs = x ?? y.map((_, i) => i + 1);
  if (xs.length !== y.length) throw new GridError('#VALUE!', 'Los valores y las x tienen que tener el mismo largo.');
  if (y.length < 2) throw new GridError('#VALUE!', 'Hacen falta al menos 2 valores para integrar.');
  const run = [0];
  for (let i = 1; i < y.length; i++) run.push(run[i - 1] + ((y[i] + y[i - 1]) / 2) * (xs[i] - xs[i - 1]));
  return cumulative ? run : [run[run.length - 1]];
}

/** Solves a small linear system (normal equations) by Gaussian elimination with pivoting. */
function solve(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let k = 0; k < n; k++) {
    let p = k;
    for (let i = k + 1; i < n; i++) if (Math.abs(M[i][k]) > Math.abs(M[p][k])) p = i;
    [M[k], M[p]] = [M[p], M[k]];
    for (let i = k + 1; i < n; i++) {
      const f = M[i][k] / M[k][k];
      for (let j = k; j <= n; j++) M[i][j] -= f * M[k][j];
    }
  }
  const out = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = M[i][n];
    for (let j = i + 1; j < n; j++) s -= M[i][j] * out[j];
    out[i] = s / M[i][i];
  }
  return out;
}

/**
 * Savitzky–Golay smoothing: at each point, the value of the polynomial of degree `degree` that
 * best fits the `window` points around it (shifted inwards at the ends). With x it works on
 * uneven spacing too.
 */
export function smooth(y: number[], x: number[] | null, window = 5, degree = 2): number[] {
  const n = y.length;
  if (!Number.isInteger(window) || window < 3 || window % 2 === 0) throw new GridError('#NUM!', 'La ventana tiene que ser un número impar de 3 o más.');
  if (!Number.isInteger(degree) || degree < 0 || degree >= window) throw new GridError('#NUM!', 'El grado tiene que ser menor que la ventana.');
  if (n < window) throw new GridError('#VALUE!', `Hacen falta al menos ${window} valores para esa ventana.`);
  const xs = x ?? y.map((_, i) => i + 1);
  const half = window >> 1;
  return y.map((_, i) => {
    const lo = Math.max(0, Math.min(i - half, n - window));
    // Centered and scaled on x_i, so the fit stays well conditioned.
    const span = Math.abs(xs[lo + window - 1] - xs[lo]) || 1;
    const t = Array.from({ length: window }, (_, j) => (xs[lo + j] - xs[i]) / span);
    const A = Array.from({ length: degree + 1 }, (_, p) => Array.from({ length: degree + 1 }, (_, q) => t.reduce((s, v) => s + v ** (p + q), 0)));
    const b = Array.from({ length: degree + 1 }, (_, p) => t.reduce((s, v, j) => s + v ** p * y[lo + j], 0));
    return solve(A, b)[0];
  });
}

/**
 * The explicit (FTCS) heat scheme's number r = α·dt/dx² (+ α·dt/dy² in 2D). The scheme is stable
 * only when r ≤ ½: past that, errors grow each step and the solution blows up in waves.
 */
export function heatNumber(alpha: number, dt: number, dx: number, dy?: number): { r: number; note: string | null } {
  if (!(alpha > 0) || !(dt > 0) || !(dx > 0) || (dy !== undefined && !(dy > 0))) throw new GridError('#NUM!', 'α, dt, dx (y dy) tienen que ser positivos.');
  const r = (alpha * dt) / (dx * dx) + (dy ? (alpha * dt) / (dy * dy) : 0);
  const fmt = (v: number) => (+v.toPrecision(3)).toLocaleString('es-AR');
  const dtMax = 0.5 / (alpha / (dx * dx) + (dy ? alpha / (dy * dy) : 0));
  const note = r > 0.5
    ? `Inestable: r = ${fmt(r)} > ½. El método explícito (FTCS) amplifica los errores en cada paso y la solución oscila y explota. Achicá dt a ${fmt(dtMax)} o menos.`
    : r > 0.45
      ? `r = ${fmt(r)}: estable pero cerca del límite ½.`
      : null;
  return { r, note };
}

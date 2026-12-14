// Hypothesis tests and models: Shapiro–Wilk (normality), one-way ANOVA, χ² of independence,
// Pearson and Spearman correlation, regression curves and bootstrap confidence intervals.
// Each returns its numbers and a plain reading of them.

import { mean, quantile, ranks, variance } from './describe';
import { chi2Sf, fSf, normCdf, normInv, tTwoTail } from './special';

/** Shapiro–Wilk W and its p-value (Royston 1995, algorithm AS R94), for 3 to 5000 data. */
export function shapiroWilk(data: number[]): { w: number; p: number } | null {
  const x = [...data].sort((a, b) => a - b), n = x.length;
  if (n < 3 || n > 5000 || x[n - 1] === x[0]) return null;
  const a = new Array<number>(n).fill(0);
  if (n === 3) {
    a[0] = -Math.SQRT1_2;
    a[2] = Math.SQRT1_2;
  } else {
    const m = Array.from({ length: n }, (_, i) => normInv((i + 1 - 0.375) / (n + 0.25)));
    const mm = m.reduce((s, v) => s + v * v, 0);
    const u = 1 / Math.sqrt(n);
    const poly = (c: number[]) => c.reduce((s, k, i) => s + k * u ** i, 0);
    const an = m[n - 1] / Math.sqrt(mm) + poly([0, 0.221157, -0.147981, -2.07119, 4.434685, -2.706056]);
    if (n > 5) {
      const an1 = m[n - 2] / Math.sqrt(mm) + poly([0, 0.042981, -0.293762, -1.752461, 5.682633, -3.582633]);
      const phi = (mm - 2 * m[n - 1] ** 2 - 2 * m[n - 2] ** 2) / (1 - 2 * an ** 2 - 2 * an1 ** 2);
      for (let i = 2; i < n - 2; i++) a[i] = m[i] / Math.sqrt(phi);
      a[0] = -an;
      a[1] = -an1;
      a[n - 2] = an1;
      a[n - 1] = an;
    } else {
      const phi = (mm - 2 * m[n - 1] ** 2) / (1 - 2 * an ** 2);
      for (let i = 1; i < n - 1; i++) a[i] = m[i] / Math.sqrt(phi);
      a[0] = -an;
      a[n - 1] = an;
    }
  }
  const xm = mean(x);
  const ss = x.reduce((s, v) => s + (v - xm) ** 2, 0);
  const w = Math.min(1, x.reduce((s, v, i) => s + a[i] * v, 0) ** 2 / ss);
  let p: number;
  if (n === 3) p = Math.max(0, (6 / Math.PI) * (Math.asin(Math.sqrt(w)) - Math.asin(Math.sqrt(0.75))));
  else if (n <= 11) {
    const g = -2.273 + 0.459 * n;
    const mu = 0.544 - 0.39978 * n + 0.025054 * n ** 2 - 0.0006714 * n ** 3;
    const sigma = Math.exp(1.3822 - 0.77857 * n + 0.062767 * n ** 2 - 0.0020322 * n ** 3);
    p = 1 - normCdf((-Math.log(g - Math.log(1 - w)) - mu) / sigma);
  } else {
    const l = Math.log(n);
    const mu = -1.5861 - 0.31082 * l - 0.083751 * l ** 2 + 0.0038915 * l ** 3;
    const sigma = Math.exp(-0.4803 - 0.082676 * l + 0.0030302 * l ** 2);
    p = 1 - normCdf((Math.log(1 - w) - mu) / sigma);
  }
  return { w, p: Math.min(1, Math.max(0, p)) };
}

export interface Anova {
  f: number;
  df1: number;
  df2: number;
  p: number;
  /** Sums of squares between and within the groups. */
  ssb: number;
  ssw: number;
  means: number[];
}

/** One-way ANOVA: do the groups share the same mean? */
export function anova(groups: number[][]): Anova | null {
  const g = groups.filter((x) => x.length > 0);
  const N = g.reduce((s, x) => s + x.length, 0), k = g.length;
  if (k < 2 || N <= k) return null;
  const all = mean(g.flat());
  const means = g.map(mean);
  const ssb = g.reduce((s, x, i) => s + x.length * (means[i] - all) ** 2, 0);
  const ssw = g.reduce((s, x, i) => s + x.reduce((t, v) => t + (v - means[i]) ** 2, 0), 0);
  const df1 = k - 1, df2 = N - k;
  // Every value the same: nothing to compare (0/0), not a significant difference.
  if (ssw === 0 && ssb === 0) return null;
  const f = ssw === 0 ? Infinity : ssb / df1 / (ssw / df2);
  return { f, df1, df2, p: f === Infinity ? 0 : fSf(f, df1, df2), ssb, ssw, means };
}

export interface ChiSquare {
  chi2: number;
  df: number;
  p: number;
  expected: number[][];
  /** Share of cells expected to hold fewer than 5: above 20 % the test isn't reliable. */
  smallShare: number;
}

/** χ² test of independence on a table of counts (rows × columns). */
export function chiSquare(table: number[][]): ChiSquare | null {
  const r = table.length, c = table[0]?.length ?? 0;
  if (r < 2 || c < 2) return null;
  const rows = table.map((row) => row.reduce((s, v) => s + v, 0));
  const cols = table[0].map((_, j) => table.reduce((s, row) => s + row[j], 0));
  const total = rows.reduce((s, v) => s + v, 0);
  if (!(total > 0) || rows.some((v) => v === 0) || cols.some((v) => v === 0)) return null;
  const expected = rows.map((rs) => cols.map((cs) => (rs * cs) / total));
  let chi2 = 0, small = 0;
  table.forEach((row, i) => row.forEach((o, j) => {
    const e = expected[i][j];
    chi2 += (o - e) ** 2 / e;
    if (e < 5) small++;
  }));
  const df = (r - 1) * (c - 1);
  return { chi2, df, p: chi2Sf(chi2, df), expected, smallShare: small / (r * c) };
}

export interface Correlation {
  r: number;
  p: number;
  n: number;
}

export function pearson(x: number[], y: number[]): Correlation | null {
  const n = Math.min(x.length, y.length);
  if (n < 3) return null;
  const mx = mean(x.slice(0, n)), my = mean(y.slice(0, n));
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  if (!sxx || !syy) return null;
  const r = Math.max(-1, Math.min(1, sxy / Math.sqrt(sxx * syy)));
  const p = Math.abs(r) === 1 ? 0 : tTwoTail(Math.abs(r) * Math.sqrt((n - 2) / (1 - r * r)), n - 2);
  return { r, p, n };
}

/** Spearman's ρ: Pearson on the ranks (ties averaged), with the same t approximation. */
export const spearman = (x: number[], y: number[]) => {
  const n = Math.min(x.length, y.length);
  return pearson(ranks(x.slice(0, n)), ranks(y.slice(0, n)));
};

export type Model = 'lineal' | 'cuadratica' | 'cubica' | 'exponencial' | 'logaritmica' | 'potencia';
export const MODELS: { id: Model; label: string }[] = [
  { id: 'lineal', label: 'Lineal: a + b·x' },
  { id: 'cuadratica', label: 'Cuadrática: a + b·x + c·x²' },
  { id: 'cubica', label: 'Cúbica: a + b·x + c·x² + d·x³' },
  { id: 'exponencial', label: 'Exponencial: a·e^(b·x)' },
  { id: 'logaritmica', label: 'Logarítmica: a + b·ln(x)' },
  { id: 'potencia', label: 'Potencia: a·x^b' },
];

export interface Fit {
  model: Model;
  coef: number[];
  /** R² on the data as they are (not on the logarithms). */
  r2: number;
  predict(x: number): number;
  /** The curve written out, with the coefficients rounded. */
  text: string;
}

/** Least squares for y = Σ c_k·x^k, k = 0…deg (normal equations, Gaussian elimination). */
function polyFit(x: number[], y: number[], deg: number): number[] | null {
  const m = deg + 1;
  const A = Array.from({ length: m }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (j < m ? x.reduce((s, v) => s + v ** (i + j), 0) : x.reduce((s, v, k) => s + y[k] * v ** i, 0))));
  for (let col = 0; col < m; col++) {
    let piv = col;
    for (let r = col + 1; r < m; r++) if (Math.abs(A[r][col]) > Math.abs(A[piv][col])) piv = r;
    if (Math.abs(A[piv][col]) < 1e-12) return null;
    [A[col], A[piv]] = [A[piv], A[col]];
    for (let r = 0; r < m; r++) {
      if (r === col) continue;
      const f = A[r][col] / A[col][col];
      for (let c = col; c <= m; c++) A[r][c] -= f * A[col][c];
    }
  }
  return A.map((row, i) => row[m] / A[i][i]);
}

const g = (v: number) => {
  const s = Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? v.toExponential(3) : String(+v.toPrecision(4));
  return s.replace('.', ',');
};
const signed = (v: number) => (v < 0 ? ` − ${g(-v)}` : ` + ${g(v)}`);

export function regression(x: number[], y: number[], model: Model): Fit | null {
  const n = Math.min(x.length, y.length);
  x = x.slice(0, n);
  y = y.slice(0, n);
  let coef: number[] | null = null, predict: (v: number) => number, text: string;
  const logs = (v: number[]) => (v.every((t) => t > 0) ? v.map(Math.log) : null);
  switch (model) {
    case 'lineal':
    case 'cuadratica':
    case 'cubica': {
      const deg = model === 'lineal' ? 1 : model === 'cuadratica' ? 2 : 3;
      if (n < deg + 2) return null;
      coef = polyFit(x, y, deg);
      if (!coef) return null;
      const c = coef;
      predict = (v) => c.reduce((s, k, i) => s + k * v ** i, 0);
      text = 'y = ' + g(c[0]) + c.slice(1).map((k, i) => `${signed(k)}·x${i === 0 ? '' : i === 1 ? '²' : '³'}`).join('');
      break;
    }
    case 'exponencial': {
      const ly = logs(y);
      if (!ly || n < 3) return null;
      const c = polyFit(x, ly, 1);
      if (!c) return null;
      coef = [Math.exp(c[0]), c[1]];
      const [a, b] = coef;
      predict = (v) => a * Math.exp(b * v);
      text = `y = ${g(a)}·e^(${g(b)}·x)`;
      break;
    }
    case 'logaritmica': {
      const lx = logs(x);
      if (!lx || n < 3) return null;
      coef = polyFit(lx, y, 1);
      if (!coef) return null;
      const [a, b] = coef;
      predict = (v) => a + b * Math.log(v);
      text = `y = ${g(a)}${signed(b)}·ln(x)`;
      break;
    }
    case 'potencia': {
      const lx = logs(x), ly = logs(y);
      if (!lx || !ly || n < 3) return null;
      const c = polyFit(lx, ly, 1);
      if (!c) return null;
      coef = [Math.exp(c[0]), c[1]];
      const [a, b] = coef;
      predict = (v) => a * v ** b;
      text = `y = ${g(a)}·x^${g(b)}`;
      break;
    }
  }
  const my = mean(y);
  const ssTot = y.reduce((s, v) => s + (v - my) ** 2, 0);
  const ssRes = y.reduce((s, v, i) => s + (v - predict(x[i])) ** 2, 0);
  return { model, coef, r2: ssTot ? 1 - ssRes / ssTot : 1, predict, text };
}

export type Statistic = 'media' | 'mediana' | 'desvest';
const STAT: Record<Statistic, (xs: number[]) => number> = {
  media: mean,
  mediana: (xs) => quantile([...xs].sort((a, b) => a - b), 0.5),
  desvest: (xs) => Math.sqrt(variance(xs)),
};

/** Percentile bootstrap interval for a statistic: resample with replacement B times. */
export function bootstrap(xs: number[], stat: Statistic, next: () => number, level = 0.95, B = 2000): { low: number; high: number; estimate: number } | null {
  const n = xs.length;
  if (n < 2 || !(level > 0 && level < 1)) return null;
  const f = STAT[stat];
  const out = new Array<number>(B);
  const sample = new Array<number>(n);
  for (let b = 0; b < B; b++) {
    for (let i = 0; i < n; i++) sample[i] = xs[Math.floor(next() * n)];
    out[b] = f(sample);
  }
  out.sort((a, b) => a - b);
  const tail = (1 - level) / 2;
  return { low: quantile(out, tail), high: quantile(out, 1 - tail), estimate: f(xs) };
}

/** A p-value in words, at the usual 5 %. */
export function reading(p: number, yes: string, no: string): string {
  const shown = p < 0.0001 ? 'p < 0,0001' : `p = ${String(+p.toPrecision(3)).replace('.', ',')}`;
  return `${shown}: ${p < 0.05 ? yes : no}`;
}

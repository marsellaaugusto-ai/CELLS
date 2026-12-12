// Functions on tables of data that Excel 365 has and the engine lacked: FILTER, SORT and UNIQUE
// (they spill), the t-test, LINEST (least squares, with its statistics), and linear interpolation
// in a table (single and double), which engineers use with every table of a standard.

import { FormulaError, grid, isErr, num, scalar, type Arg } from './args';
import { inverse, multiply, type Matrix } from './linalg';
import { constantNamed } from '../units/constants';

const rows = (a: Arg) => grid(a);
const cols = (m: unknown[][]) => m[0].map((_, j) => m.map((r) => r[j]));

/** Compares two cells as SORT and UNIQUE do: numbers before text, text without case. */
function compare(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'number') return -1;
  if (typeof b === 'number') return 1;
  return String(a ?? '').localeCompare(String(b ?? ''), 'es', { sensitivity: 'base', numeric: true });
}
const key = (r: unknown[]) => JSON.stringify(r.map((v) => (typeof v === 'string' ? v.toLowerCase() : v)));
const truthy = (v: unknown) => (isErr(v) ? (() => { throw v; })() : typeof v === 'string' ? v.length > 0 : Boolean(v));

/** Regularized incomplete beta I_x(a, b), for the t distribution (continued fraction, Numerical Recipes style). */
function betaInc(x: number, a: number, b: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const lnBeta = lgamma(a) + lgamma(b) - lgamma(a + b);
  const front = Math.exp(Math.log(x) * a + Math.log(1 - x) * b - lnBeta);
  if (x > (a + 1) / (a + b + 2)) return 1 - betaInc(1 - x, b, a);
  let f = 1, c = 1, d = 0;
  for (let i = 0; i <= 300; i++) {
    const m = Math.floor(i / 2);
    const num = i === 0 ? 1 : i % 2 === 0 ? (m * (b - m) * x) / ((a + 2 * m - 1) * (a + 2 * m)) : -((a + m) * (a + b + m) * x) / ((a + 2 * m) * (a + 2 * m + 1));
    d = 1 + num * d;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    d = 1 / d;
    c = 1 + num / c;
    if (Math.abs(c) < 1e-300) c = 1e-300;
    const cd = c * d;
    f *= cd;
    if (Math.abs(1 - cd) < 1e-14) break;
  }
  return (front * (f - 1)) / a;
}
function lgamma(z: number): number {
  const g = 7, p = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - lgamma(1 - z);
  z -= 1;
  let x = p[0];
  for (let i = 1; i < g + 2; i++) x += p[i] / (z + i);
  const t = z + g + 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(x);
}
/** Two-tailed probability of |T| ≥ t with `df` degrees of freedom. */
export const tTwoTail = (t: number, df: number) => betaInc(df / (df + t * t), df / 2, 0.5);

const numbersOf = (a: Arg) => {
  const out: number[] = [];
  for (const v of grid(a).flat()) {
    if (isErr(v)) throw v;
    if (typeof v === 'number') out.push(v);
  }
  return out;
};

/** Linear interpolation of y at x along sorted xs (ascending or descending); #N/A outside. */
export function interpolate(x: number, xs: number[], ys: number[], extrapolate = false): number {
  const n = xs.length;
  if (n < 2 || ys.length !== n) throw new FormulaError('#N/A');
  const asc = xs[n - 1] > xs[0];
  const sx = asc ? xs : [...xs].reverse(), sy = asc ? ys : [...ys].reverse();
  for (let i = 1; i < n; i++) if (!(sx[i] > sx[i - 1])) throw new FormulaError('#VALUE!');
  if (x < sx[0] || x > sx[n - 1]) {
    if (!extrapolate) throw new FormulaError('#N/A');
    const i = x < sx[0] ? 0 : n - 2;
    return sy[i] + ((sy[i + 1] - sy[i]) * (x - sx[i])) / (sx[i + 1] - sx[i]);
  }
  let i = 1;
  while (i < n - 1 && sx[i] < x) i++;
  return sy[i - 1] + ((sy[i] - sy[i - 1]) * (x - sx[i - 1])) / (sx[i] - sx[i - 1]);
}

export const DATA_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  /** CHOOSECOLS(array; col1; [col2]…): those columns, in that order (negative: from the right). */
  CHOOSECOLS: (array, ...which) => {
    const m = rows(array), n = m[0].length;
    const js = which.filter((w) => !w.omitted).map((w) => {
      const k = num(w);
      const j = k < 0 ? n + k : k - 1;
      if (!Number.isInteger(k) || k === 0 || j < 0 || j >= n) throw new FormulaError('#VALUE!');
      return j;
    });
    if (!js.length) throw new FormulaError('#VALUE!');
    return m.map((r) => js.map((j) => r[j]));
  },
  /** HSTACK(array1; [array2]…): side by side; shorter ones are padded with #N/A, as Excel. */
  HSTACK: (...arrays) => {
    const ms = arrays.filter((a) => !a.omitted).map(rows);
    const h = Math.max(...ms.map((m) => m.length));
    return Array.from({ length: h }, (_, i) => ms.flatMap((m) => (m[i] ? m[i] : Array(m[0].length).fill(new FormulaError('#N/A')))));
  },
  /** FILTER(array; include; [if_empty]): the rows (or columns) where include is TRUE. */
  FILTER: (array, include, ifEmpty) => {
    const m = rows(array), inc = rows(include);
    let out: unknown[][];
    if (inc.length === m.length && inc[0].length === 1) out = m.filter((_, i) => truthy(inc[i][0]));
    else if (inc.length === 1 && inc[0].length === m[0].length) out = cols(cols(m).filter((_, j) => truthy(inc[0][j])));
    else throw new FormulaError('#VALUE!');
    if (!out.length || !out[0]?.length) {
      if (ifEmpty && !ifEmpty.omitted) return scalar(ifEmpty);
      throw new FormulaError('#CALC!');
    }
    return out;
  },
  /** SORT(array; [sort_index]; [order 1/-1]; [by_col]): sorted by a column (or a row). */
  SORT: (array, index, order, byCol) => {
    const m = rows(array), k = num(index, 1) - 1, o = num(order, 1), c = num(byCol, 0) !== 0;
    const lines = c ? cols(m) : m.map((r) => [...r]);
    if (k < 0 || k >= lines[0].length) throw new FormulaError('#VALUE!');
    lines.sort((a, b) => o * compare(a[k], b[k]));
    return c ? cols(lines) : lines;
  },
  /** UNIQUE(array; [by_col]; [exactly_once]): each different row once (or the ones that appear once). */
  UNIQUE: (array, byCol, once) => {
    const m = rows(array), c = num(byCol, 0) !== 0, only = num(once, 0) !== 0;
    const lines = c ? cols(m) : m;
    const count = new Map<string, number>();
    for (const l of lines) count.set(key(l), (count.get(key(l)) ?? 0) + 1);
    const seen = new Set<string>();
    const out = lines.filter((l) => {
      const k = key(l);
      if (seen.has(k) || (only && count.get(k)! > 1)) return false;
      seen.add(k);
      return true;
    });
    if (!out.length) throw new FormulaError('#CALC!');
    return c ? cols(out) : out;
  },
  /** T.TEST(array1; array2; tails 1/2; type 1 paired / 2 equal variance / 3 unequal variance). */
  'T.TEST': (a1, a2, tails, type) => {
    const x = numbersOf(a1), y = numbersOf(a2), t = num(tails), k = num(type);
    if ((t !== 1 && t !== 2) || ![1, 2, 3].includes(k)) throw new FormulaError('#NUM!');
    const mean = (v: number[]) => v.reduce((s, z) => s + z, 0) / v.length;
    const vari = (v: number[]) => {
      const m = mean(v);
      return v.reduce((s, z) => s + (z - m) ** 2, 0) / (v.length - 1);
    };
    let stat: number, df: number;
    if (k === 1) {
      if (x.length !== y.length) throw new FormulaError('#N/A');
      const d = x.map((v, i) => v - y[i]);
      if (d.length < 2) throw new FormulaError('#DIV/0!');
      stat = mean(d) / Math.sqrt(vari(d) / d.length);
      df = d.length - 1;
    } else if (k === 2) {
      const n1 = x.length, n2 = y.length;
      const sp = ((n1 - 1) * vari(x) + (n2 - 1) * vari(y)) / (n1 + n2 - 2);
      stat = (mean(x) - mean(y)) / Math.sqrt(sp * (1 / n1 + 1 / n2));
      df = n1 + n2 - 2;
    } else {
      const v1 = vari(x) / x.length, v2 = vari(y) / y.length;
      stat = (mean(x) - mean(y)) / Math.sqrt(v1 + v2);
      df = (v1 + v2) ** 2 / (v1 ** 2 / (x.length - 1) + v2 ** 2 / (y.length - 1));
    }
    if (!Number.isFinite(stat)) throw new FormulaError('#DIV/0!');
    const p2 = tTwoTail(Math.abs(stat), df);
    return t === 2 ? p2 : p2 / 2;
  },
  /**
   * LINEST(known_y; [known_x]; [const]; [stats]): least-squares coefficients, last x first and the
   * intercept last, as Excel; with stats, the rows below give standard errors, R² and the error of
   * y, F and degrees of freedom, and the regression and residual sums of squares.
   */
  LINEST: (knownY, knownX, withConst, withStats) => {
    const y = numbersOf(knownY);
    const n = y.length;
    let X: number[][];
    if (knownX && !knownX.omitted) {
      const m = rows(knownX);
      X = m.length === n ? m.map((r) => r.map(Number)) : m[0].length === n ? cols(m).map((r) => r.map(Number)) : (() => { throw new FormulaError('#REF!'); })();
    } else X = y.map((_, i) => [i + 1]);
    const c = !withConst || withConst.omitted ? true : truthy(scalar(withConst));
    const p = X[0].length;
    const A: Matrix = X.map((r) => (c ? [...r, 1] : [...r]));
    const At = A[0].map((_, j) => A.map((r) => r[j]));
    let inv: Matrix;
    try {
      inv = inverse(multiply(At, A));
    } catch {
      throw new FormulaError('#NUM!');
    }
    const beta = multiply(inv, multiply(At, y.map((v) => [v]))).map((r) => r[0]);
    const coef = [...beta.slice(0, p).reverse(), c ? beta[p] : 0];
    const stats = withStats && !withStats.omitted && truthy(scalar(withStats));
    if (!stats) return [coef];
    const fit = A.map((r) => r.reduce((s, v, j) => s + v * beta[j], 0));
    const ssres = y.reduce((s, v, i) => s + (v - fit[i]) ** 2, 0);
    const ym = c ? y.reduce((s, v) => s + v, 0) / n : 0;
    const sstot = y.reduce((s, v) => s + (v - ym) ** 2, 0);
    const ssreg = sstot - ssres;
    const df = n - p - (c ? 1 : 0);
    const sey = Math.sqrt(ssres / df);
    const se = inv.map((r, i) => Math.sqrt(r[i] * (ssres / df)));
    const seRow = [...se.slice(0, p).reverse(), c ? se[p] : '#N/A'];
    const pad = (a: unknown[]) => [...a, ...Array(coef.length - a.length).fill('#N/A')];
    return [coef, seRow, pad([ssreg / sstot, sey]), pad([ssreg / p / (ssres / df), df]), pad([ssreg, ssres])].map((r) =>
      r.map((v) => (v === '#N/A' ? new FormulaError('#N/A') : v)),
    );
  },
  /** CONSTANT("g"): a physical constant in SI units (see units/constants.ts); #N/A for an unknown name. */
  CONSTANT: (name) => {
    const c = constantNamed(String(scalar(name) ?? ''));
    if (!c) throw new FormulaError('#N/A');
    return c.value;
  },
  /** INTERPOLATE(x; xs; ys; [extrapolate]): linear interpolation in a table; #N/A outside unless asked. */
  INTERPOLATE: (x, xs, ys, extra) => interpolate(num(x), numbersOf(xs), numbersOf(ys), !!extra && !extra.omitted && truthy(scalar(extra))),
  /**
   * INTERPOLATE2(x; y; xs; ys; table): bilinear interpolation in a table with xs across its top
   * (columns) and ys down its side (rows), as in tables of standards (Kz by height and exposure).
   */
  INTERPOLATE2: (x, y, xsArg, ysArg, table) => {
    const xs = numbersOf(xsArg), ys = numbersOf(ysArg), t = rows(table).map((r) => r.map(Number));
    if (t.length !== ys.length || t[0].length !== xs.length) throw new FormulaError('#REF!');
    const along = t.map((r) => interpolate(num(x), xs, r));
    return interpolate(num(y), ys, along);
  },
};

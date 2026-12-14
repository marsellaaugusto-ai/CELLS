// Descriptive statistics of a list of numbers: the summary, quartiles as Excel computes them
// (CUARTIL.INC), a histogram with a sensible number of bins, the box plot's whiskers and
// outliers, and the points of a normal Q-Q plot.

import { normInv, tInvTwoTail } from './special';

export const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** Sample variance (n − 1). */
export function variance(xs: number[]): number {
  const m = mean(xs);
  return xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1);
}

/** The q-quantile of sorted data, interpolated as PERCENTIL.INC does. */
export function quantile(sorted: number[], q: number): number {
  const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

export const median = (xs: number[]) => quantile([...xs].sort((a, b) => a - b), 0.5);

export interface Summary {
  n: number;
  mean: number;
  sd: number;
  se: number;
  min: number;
  q1: number;
  median: number;
  q3: number;
  max: number;
  /** Skewness and excess kurtosis, as COEFICIENTE.ASIMETRIA and CURTOSIS compute them. */
  skew: number;
  kurt: number;
  /** 95 % confidence interval for the mean (t). */
  ciLow: number;
  ciHigh: number;
}

export function summary(xs: number[]): Summary | null {
  const n = xs.length;
  if (n < 2) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = mean(xs), sd = Math.sqrt(variance(xs)), se = sd / Math.sqrt(n);
  const z = xs.map((x) => (x - m) / (sd || 1));
  // With every value the same there is no shape to measure: no skewness, no kurtosis.
  const skew = n > 2 && sd > 0 ? (n / ((n - 1) * (n - 2))) * z.reduce((t, v) => t + v ** 3, 0) : NaN;
  const kurt = n > 3 && sd > 0 ? ((n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3))) * z.reduce((t, v) => t + v ** 4, 0) - (3 * (n - 1) ** 2) / ((n - 2) * (n - 3)) : NaN;
  const t = tInvTwoTail(0.05, n - 1);
  return { n, mean: m, sd, se, min: s[0], q1: quantile(s, 0.25), median: quantile(s, 0.5), q3: quantile(s, 0.75), max: s[n - 1], skew, kurt, ciLow: m - t * se, ciHigh: m + t * se };
}

export interface Bin {
  from: number;
  to: number;
  count: number;
}

/** A histogram: Freedman–Diaconis width (Sturges when the quartiles coincide), 5 to 40 bins. */
export function histogram(xs: number[], bins?: number): Bin[] {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length, min = s[0], max = s[n - 1];
  if (max === min) return [{ from: min, to: max, count: n }];
  let k = bins;
  if (!k) {
    const iqr = quantile(s, 0.75) - quantile(s, 0.25);
    k = iqr > 0 ? Math.ceil((max - min) / (2 * iqr * n ** (-1 / 3))) : Math.ceil(Math.log2(n) + 1);
    k = Math.min(40, Math.max(5, k));
  }
  const w = (max - min) / k;
  const out = Array.from({ length: k }, (_, i) => ({ from: min + i * w, to: min + (i + 1) * w, count: 0 }));
  for (const x of s) out[Math.min(k - 1, Math.floor((x - min) / w))].count++;
  return out;
}

export interface Box {
  q1: number;
  median: number;
  q3: number;
  /** The whiskers: the farthest data within 1.5 IQR of the box. */
  low: number;
  high: number;
  outliers: number[];
}

export function boxStats(xs: number[]): Box {
  const s = [...xs].sort((a, b) => a - b);
  const q1 = quantile(s, 0.25), q3 = quantile(s, 0.75), iqr = q3 - q1;
  const lo = q1 - 1.5 * iqr, hi = q3 + 1.5 * iqr;
  const inside = s.filter((x) => x >= lo && x <= hi);
  return { q1, median: quantile(s, 0.5), q3, low: inside[0], high: inside[inside.length - 1], outliers: s.filter((x) => x < lo || x > hi) };
}

/** Normal Q-Q plot: theoretical quantile (Blom) against each sorted datum. */
export function qqPoints(xs: number[]): { theory: number; data: number }[] {
  const s = [...xs].sort((a, b) => a - b), n = s.length;
  return s.map((x, i) => ({ theory: normInv((i + 1 - 0.375) / (n + 0.25)), data: x }));
}

/** Ranks from 1, ties getting their average rank (as JERARQUIA.MEDIA). */
export function ranks(xs: number[]): number[] {
  const order = xs.map((x, i) => [x, i] as const).sort((a, b) => a[0] - b[0]);
  const out = new Array<number>(xs.length);
  for (let i = 0; i < order.length; ) {
    let j = i;
    while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j++;
    for (let k = i; k <= j; k++) out[order[k][1]] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return out;
}

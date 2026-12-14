// Monte Carlo: the uncertain data are drawn at random (uniform, triangular or normal) and the
// book is calculated once per draw; the results make a distribution. It runs in chunks so the
// histogram fills while it works. The draws come from a seed: the same seed gives the same runs.
import type { Workbook } from '../model/types';
import type { Dist } from './model';
import { asNumber, resultsWith } from './recalc';
import { normInv } from '../stats/special';

/** A small, fast generator (mulberry32): numbers in [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function draw(d: Dist, next: () => number): number {
  switch (d.kind) {
    case 'uniform':
      return d.min + (d.max - d.min) * next();
    case 'triangular': {
      const { min, mode, max } = d;
      if (max <= min) return min;
      const u = next(), f = (mode - min) / (max - min);
      return u < f ? min + Math.sqrt(u * (max - min) * (mode - min)) : max - Math.sqrt((1 - u) * (max - min) * (max - mode));
    }
    case 'normal': {
      // Box–Muller.
      const u = Math.max(next(), 1e-12), v = next();
      return d.mean + d.sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    }
  }
}

/** The value at cumulative probability u (inverse CDF): how a Latin hypercube's strata become data. */
export function drawAt(d: Dist, u: number): number {
  switch (d.kind) {
    case 'uniform':
      return d.min + (d.max - d.min) * u;
    case 'triangular': {
      const { min, mode, max } = d;
      if (max <= min) return min;
      const f = (mode - min) / (max - min);
      return u < f ? min + Math.sqrt(u * (max - min) * (mode - min)) : max - Math.sqrt((1 - u) * (max - min) * (max - mode));
    }
    case 'normal':
      return d.mean + d.sd * normInv(Math.min(Math.max(u, 1e-12), 1 - 1e-12));
  }
}

/** What's wrong with a distribution, in words (null when it's fine). */
export function distProblem(d: Dist): string | null {
  const bad = (n: number) => !Number.isFinite(n);
  if (d.kind === 'normal') return bad(d.mean) || bad(d.sd) ? 'Faltan la media o el desvío.' : d.sd < 0 ? 'El desvío no puede ser negativo.' : null;
  if (bad(d.min) || bad(d.max)) return 'Faltan el mínimo o el máximo.';
  if (d.min > d.max) return 'El mínimo es mayor que el máximo.';
  if (d.kind === 'triangular' && (bad(d.mode) || d.mode < d.min || d.mode > d.max)) return 'El más probable tiene que estar entre el mínimo y el máximo.';
  return null;
}

/** A first guess for a datum: ±20 % around its value, the most likely at the value. */
export function defaultDist(value: number): Dist {
  const a = value * 0.8, b = value * 1.2;
  return { kind: 'triangular', min: Math.min(a, b), mode: value, max: Math.max(a, b) };
}

/** `n` runs: the result of each (null when it gave an error). */
export function runChunk(wb: Workbook, sheetId: string, dists: Record<string, Dist>, output: string, n: number, next: () => number, strata?: number[][]): (number | null)[] {
  const out: (number | null)[] = [];
  const keys = Object.keys(dists);
  for (let i = 0; i < n; i++) {
    // With a Latin hypercube, run i takes row i of the strata (one u per datum).
    const row = strata?.[i];
    const values = Object.fromEntries(keys.map((k, j) => [k, row ? drawAt(dists[k], row[j]) : draw(dists[k], next)]));
    out.push(asNumber(resultsWith(wb, sheetId, values, [output])[0]));
  }
  return out;
}

export interface SimSummary {
  n: number;
  errors: number;
  mean: number;
  sd: number;
  min: number;
  max: number;
  p5: number;
  p50: number;
  p95: number;
  /** Share of the runs below the threshold. */
  below: number;
  bins: { from: number; to: number; count: number }[];
}

function quantile(sorted: number[], q: number): number {
  const i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
}

export function summarize(results: (number | null)[], threshold: number, binCount = 30): SimSummary | null {
  const ok = results.filter((x): x is number => x !== null).sort((a, b) => a - b);
  if (!ok.length) return null;
  const n = ok.length;
  const mean = ok.reduce((s, x) => s + x, 0) / n;
  const sd = Math.sqrt(ok.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, n - 1));
  const min = ok[0], max = ok[n - 1];
  const width = (max - min) / binCount || 1;
  const bins = Array.from({ length: max === min ? 1 : binCount }, (_, i) => ({ from: min + i * width, to: min + (i + 1) * width, count: 0 }));
  for (const x of ok) bins[Math.min(bins.length - 1, Math.floor((x - min) / width))].count++;
  return {
    n,
    errors: results.length - n,
    mean,
    sd,
    min,
    max,
    p5: quantile(ok, 0.05),
    p50: quantile(ok, 0.5),
    p95: quantile(ok, 0.95),
    below: ok.filter((x) => x < threshold).length / n,
    bins,
  };
}

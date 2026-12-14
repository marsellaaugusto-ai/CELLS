// Where a function drawn on a canvas stops being nice: an asymptote, a jump, a hole, a corner.
// Sampled across an interval, each suspicious spot narrowed down by halving and then named by
// derivativeAt (engine/calculus.ts), which says what is wrong there in words.

import { derivativeAt } from '../engine/calculus';
import type { Fn } from './calculus';

/** A spot as people would write it: whole numbers and short decimals when it's that close. */
function tidy(x: number): number {
  for (const digits of [0, 1, 2, 3, 4]) {
    const r = Math.round(x * 10 ** digits) / 10 ** digits;
    if (Math.abs(r - x) < 1e-9 * Math.max(1, Math.abs(x))) return r;
  }
  return x;
}

/** Notes about the trouble spots of f in [lo, hi] (at most `max`). */
export function troubleSpots(f: Fn, lo: number, hi: number, n = 600, max = 3): string[] {
  if (!(hi > lo)) return [];
  const xs = Array.from({ length: n + 1 }, (_, i) => lo + ((hi - lo) * i) / n);
  const ys = xs.map(f);
  const slopes = xs.slice(1).map((x, i) => (ys[i + 1] - ys[i]) / (x - xs[i]));
  const finiteSlopes = slopes.filter(Number.isFinite).map(Math.abs).sort((a, b) => a - b);
  const typical = finiteSlopes[Math.floor(finiteSlopes.length / 2)] ?? 1;
  const spots: number[] = [];
  const near = (x: number) => spots.some((s) => Math.abs(s - x) < (hi - lo) / n * 3);
  for (let i = 0; i < slopes.length; i++) {
    let l = xs[i], r = xs[i + 1];
    const size = (j: number) => (j < 0 || j >= slopes.length ? 0 : Number.isFinite(slopes[j]) ? Math.abs(slopes[j]) : Infinity);
    // The steepest step of a steep stretch (the one that straddles the asymptote or the jump).
    const bad = (!Number.isFinite(ys[i]) || !Number.isFinite(ys[i + 1]) || size(i) > 50 * (typical + 1)) && size(i) >= size(i - 1) && size(i) >= size(i + 1);
    // A corner: the slope turns sharply between neighbouring steps.
    const calm = (j: number) => j < 0 || j >= slopes.length || (Number.isFinite(slopes[j]) && Math.abs(slopes[j]) < 50 * (typical + 1));
    const turn = i > 0 && calm(i - 2) && calm(i - 1) && calm(i) && calm(i + 1) && Number.isFinite(slopes[i]) && Number.isFinite(slopes[i - 1]) && Math.abs(slopes[i] - slopes[i - 1]) > 0.3 * (typical + 1) &&
      (i < 2 || Math.abs(slopes[i - 1] - slopes[i - 2]) < 0.05 * Math.abs(slopes[i] - slopes[i - 1])) &&
      (i + 1 >= slopes.length || Math.abs(slopes[i + 1] - slopes[i]) < 0.05 * Math.abs(slopes[i] - slopes[i - 1]));
    if (!bad && !turn) continue;
    if (turn) l = xs[i - 1];
    // Narrow the spot down by halving.
    const slope = (p: number, q: number) => (f(q) - f(p)) / (q - p);
    const d0 = (r - l) * 1e-3;
    const sL = slope(l, l + d0), sR = slope(r - d0, r);
    for (let k = 0; k < 50; k++) {
      const m = (l + r) / 2, dm = (r - l) * 1e-3;
      if (turn) {
        // A corner: is the slope just left of m still the left side's?
        const sm = slope(m - dm, m);
        if (Math.abs(sm - sL) < Math.abs(sm - sR)) l = m; else r = m;
      } else {
        // A jump or an asymptote: keep the half where f changes most (or has no value).
        const a1 = Math.abs(slope(l, m)), a2 = Math.abs(slope(m, r));
        const s1 = Number.isFinite(a1) ? a1 : Infinity, s2 = Number.isFinite(a2) ? a2 : Infinity;
        if (s1 >= s2) r = m; else l = m;
      }
    }
    const x = tidy((l + r) / 2);
    if (near(x)) continue;
    const d = derivativeAt(f, x);
    if (!d.error) continue;
    spots.push(x);
    if (spots.length > max) break;
  }
  return spots.slice(0, max).map((x) => derivativeAt(f, x).notes[0]).filter(Boolean);
}

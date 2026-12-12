import { integerSimplex, type Row } from './simplex';
import { violation, type Evaluation, type Problem, type SolveResult } from './problem';

// The solver: it first finds out whether the model is linear (the objective and every constraint
// change in straight lines with the cells), and then uses the simplex method (exact, with branch
// and bound for whole numbers); otherwise a numeric search: Nelder–Mead on the objective plus a
// penalty for each constraint not met, the penalty growing until they are met, from the current
// values. It is written as a generator that yields after each recalculation of the book, so the
// app can run it in short chunks and stop it.

export interface Progress {
  evals: number;
  /** The best feasible objective so far, if any. */
  best?: number;
}

const FEAS = 1e-6;

/** The direction the search goes: maximizing is minimizing −objective. */
const signOf = (p: Problem) => (p.sense === 'max' ? -1 : 1);

export function* solve(p: Problem, maxEvals = 4000): Generator<Progress, SolveResult> {
  const n = p.x0.length;
  let evals = 0;
  const ev = (x: number[]): Evaluation | null => {
    evals++;
    return p.evaluate(x);
  };
  const fail = (status: SolveResult['status'], x = p.x0, e: Evaluation | null = null): SolveResult => ({ status, method: 'nonlinear', x, obj: e?.obj ?? NaN, g: e?.g ?? [], evals });

  const base = ev(p.x0);
  yield { evals };
  if (!base) return fail('error');

  // --- Is it linear? Slopes from a step in each cell, then a check at another point.
  const h = p.x0.map((v) => Math.max(1, Math.abs(v)));
  const slopes: Evaluation[] = [];
  let linear = true;
  for (let i = 0; i < n && linear; i++) {
    const x = [...p.x0];
    x[i] += h[i];
    const e = ev(x);
    yield { evals };
    if (!e) linear = false;
    else slopes.push({ obj: (e.obj - base.obj) / h[i], g: e.g.map((v, k) => (v - base.g[k]) / h[i]) });
  }
  if (linear) {
    const probe = p.x0.map((v, i) => v + h[i] * (0.37 + 0.29 * ((i * 7) % 5)));
    const e = ev(probe);
    yield { evals };
    const predict = (b: number, s: (i: number) => number) => b + probe.reduce((acc, v, i) => acc + s(i) * (v - p.x0[i]), 0);
    const close = (a: number, b: number) => Math.abs(a - b) <= 1e-7 * Math.max(1, Math.abs(a), Math.abs(b));
    linear = !!e && close(e.obj, predict(base.obj, (i) => slopes[i].obj)) && e.g.every((v, k) => close(v, predict(base.g[k], (i) => slopes[i].g[k])));
  }
  if (linear) return yield* linearSolve(p, base, slopes, () => evals, ev);
  return yield* searchSolve(p, ev, () => evals, maxEvals);
}

function* linearSolve(p: Problem, base: Evaluation, slopes: Evaluation[], count: () => number, ev: (x: number[]) => Evaluation | null): Generator<Progress, SolveResult> {
  const n = p.x0.length;
  // In terms of x: objective = c0 + c·x, constraint k = d_k + a_k·x.
  const at0 = (b: number, s: (i: number) => number) => b - p.x0.reduce((acc, v, i) => acc + s(i) * v, 0);
  const c = slopes.map((s) => s.obj);
  const c0 = at0(base.obj, (i) => c[i]);
  const rowsX: Row[] = p.ops.map((op, k) => ({ a: slopes.map((s) => s.g[k]), op, b: -at0(base.g[k], (i) => slopes[i].g[k]) }));
  if (p.sense === 'value') rowsX.push({ a: c, op: '=', b: (p.target ?? 0) - c0 });
  p.binary.forEach((b, i) => b && rowsX.push({ a: c.map((_, j) => (j === i ? 1 : 0)), op: '<=', b: 1 }));
  const goal = p.sense === 'value' ? c.map(() => 0) : c.map((v) => (p.sense === 'max' ? v : -v));

  // Cells that may be negative are split in two parts ≥ 0: x = x⁺ − x⁻.
  const free = p.x0.map((_, i) => !p.nonNegative && !p.binary[i]);
  const widen = (a: number[]) => [...a, ...a.filter((_, i) => free[i]).map((v) => -v)];
  const freeIdx = free.flatMap((f, i) => (f ? [i] : []));
  const rows = rowsX.map((r) => ({ ...r, a: widen(r.a) }));
  const integer = widen(p.integer.map((v, i) => v || p.binary[i]).map((v) => (v ? 1 : 0))).map((v, j) => (j < n ? v === 1 : p.integer[freeIdx[j - n]] || p.binary[freeIdx[j - n]]));
  const r = integerSimplex(widen(goal), rows, integer);
  yield { evals: count() };
  if (r.status !== 'optimal') return { status: r.status, method: 'linear', x: p.x0, obj: base.obj, g: base.g, evals: count() };
  const x = p.x0.map((_, i) => r.x[i] - (free[i] ? r.x[n + freeIdx.indexOf(i)] : 0)).map((v, i) => (p.integer[i] || p.binary[i] ? Math.round(v) : clean(v)));
  const e = ev(x);
  yield { evals: count() };
  if (!e) return { status: 'error', method: 'linear', x, obj: NaN, g: [], evals: count() };
  return { status: 'optimal', method: 'linear', x, obj: e.obj, g: e.g, evals: count(), ...(r.cut ? { cut: true } : {}) };
}

/** 2.9999999999 → 3: what the simplex leaves from rounding. */
const clean = (v: number) => {
  const r = Math.round(v);
  return Math.abs(v - r) < 1e-9 * Math.max(1, Math.abs(v)) ? r : +v.toPrecision(12);
};

function* searchSolve(p: Problem, ev: (x: number[]) => Evaluation | null, count: () => number, maxEvals: number): Generator<Progress, SolveResult> {
  const n = p.x0.length;
  const sign = signOf(p);
  let best: { x: number[]; e: Evaluation; v: number } | null = null;
  const consider = (x: number[], e: Evaluation | null) => {
    if (!e) return;
    const v = violation(p, x, e.g) + (p.sense === 'value' ? Math.abs(e.obj - (p.target ?? 0)) : 0);
    const better = !best || (v <= FEAS && best.v > FEAS) || (v <= FEAS && best.v <= FEAS && sign * e.obj < sign * best.e.obj) || (v > FEAS && v < best.v);
    if (better) best = { x: [...x], e, v };
  };
  const scale = Math.max(1, Math.abs(ev(p.x0)?.obj ?? 1));
  /** What the search minimizes: the objective (as a size near 1) plus the penalty. */
  const penalized = (mu: number) => (x: number[]): number => {
    const e = ev(x);
    consider(x, e);
    if (!e || !Number.isFinite(e.obj)) return Infinity;
    const miss = violationsSquared(p, x, e.g) + (p.sense === 'value' ? ((e.obj - (p.target ?? 0)) / scale) ** 2 : 0);
    return (p.sense === 'value' ? 0 : (sign * e.obj) / scale) + mu * miss;
  };

  let x = [...p.x0];
  for (const mu of [10, 1e3, 1e5, 1e7]) {
    if (count() >= maxEvals) break;
    x = yield* nelderMead(penalized(mu), x, count, maxEvals);
    // Then again from the best point, with a fresh simplex, in case it got stuck.
    if (best) x = [...(best as { x: number[] }).x];
  }
  // Whole numbers: rounded, then a step of ±1 on each while it improves.
  if (best && p.x0.some((_, i) => p.integer[i] || p.binary[i])) {
    let cur = (best as { x: number[] }).x.map((v, i) => (p.integer[i] || p.binary[i] ? Math.round(v) : v));
    consider(cur, ev(cur));
    for (let improved = true; improved && count() < maxEvals; ) {
      improved = false;
      for (let i = 0; i < n; i++) {
        if (!(p.integer[i] || p.binary[i])) continue;
        for (const d of [1, -1]) {
          const y = [...cur];
          y[i] += d;
          const before = best;
          consider(y, ev(y));
          yield { evals: count() };
          if (best !== before) (cur = (best as { x: number[] }).x), (improved = true);
        }
      }
    }
  }
  const b = best as { x: number[]; e: Evaluation; v: number } | null;
  if (!b) return { status: 'error', method: 'nonlinear', x: p.x0, obj: NaN, g: [], evals: count() };
  const x1 = b.x.map((v, i) => (p.integer[i] || p.binary[i] ? Math.round(v) : +v.toPrecision(10)));
  const e = ev(x1) ?? b.e;
  const ok = violation(p, x1, e.g) + (p.sense === 'value' ? Math.abs(e.obj - (p.target ?? 0)) / scale : 0) <= FEAS * Math.max(1, scale);
  return { status: ok ? 'local' : count() >= maxEvals ? 'stopped' : 'infeasible', method: 'nonlinear', x: x1, obj: e.obj, g: e.g, evals: count() };
}

function violationsSquared(p: Problem, x: number[], g: number[]): number {
  let v = 0;
  g.forEach((gk, k) => {
    const op = p.ops[k];
    const miss = op === '<=' ? Math.max(0, gk) : op === '>=' ? Math.max(0, -gk) : gk;
    v += miss * miss;
  });
  x.forEach((xi, i) => {
    if (p.nonNegative || p.binary[i]) v += Math.max(0, -xi) ** 2;
    if (p.binary[i]) v += Math.max(0, xi - 1) ** 2;
  });
  return v;
}

/** Nelder–Mead: a simplex of n + 1 points that reflects, stretches and shrinks downhill. */
function* nelderMead(f: (x: number[]) => number, start: number[], count: () => number, maxEvals: number): Generator<Progress, number[]> {
  const n = start.length;
  const pts: { x: number[]; v: number }[] = [{ x: start, v: f(start) }];
  for (let i = 0; i < n; i++) {
    const x = [...start];
    x[i] += Math.abs(x[i]) > 1e-9 ? 0.1 * x[i] : 0.5;
    pts.push({ x, v: f(x) });
  }
  yield { evals: count() };
  const budget = Math.min(maxEvals, count() + 300 * n + 200);
  while (count() < budget) {
    pts.sort((a, b) => a.v - b.v);
    const spread = Math.abs(pts[n].v - pts[0].v);
    const size = Math.max(...pts.slice(1).map((q) => Math.max(...q.x.map((v, i) => Math.abs(v - pts[0].x[i]) / Math.max(1, Math.abs(pts[0].x[i]))))));
    if (spread <= 1e-12 * Math.max(1, Math.abs(pts[0].v)) && size <= 1e-9) break;
    if (size <= 1e-11) break;
    const centroid = start.map((_, i) => pts.slice(0, n).reduce((s, q) => s + q.x[i], 0) / n);
    const along = (t: number) => centroid.map((c, i) => c + t * (pts[n].x[i] - c));
    const r = along(-1), fr = f(r);
    if (fr < pts[0].v) {
      const e = along(-2), fe = f(e);
      pts[n] = fe < fr ? { x: e, v: fe } : { x: r, v: fr };
    } else if (fr < pts[n - 1].v) {
      pts[n] = { x: r, v: fr };
    } else {
      const k = fr < pts[n].v ? along(-0.5) : along(0.5), fk = f(k);
      if (fk < Math.min(fr, pts[n].v)) pts[n] = { x: k, v: fk };
      else for (let j = 1; j <= n; j++) {
        const x = pts[j].x.map((v, i) => pts[0].x[i] + 0.5 * (v - pts[0].x[i]));
        pts[j] = { x, v: f(x) };
      }
    }
    yield { evals: count() };
  }
  pts.sort((a, b) => a.v - b.v);
  return pts[0].x;
}

/** Runs the solver to the end (for tests and small problems). */
export function solveNow(p: Problem, maxEvals?: number): SolveResult {
  const it = solve(p, maxEvals);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}

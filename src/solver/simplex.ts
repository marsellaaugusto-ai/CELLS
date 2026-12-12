// Linear programming: the two-phase simplex method on a dense tableau (Bland's rule, so it never
// cycles), and branch and bound on top of it for variables that must be whole numbers. Problems
// here are small (the cells a person picks: tens of variables), so dense is simple and fast.

export type Op = '<=' | '>=' | '=';

export interface Row {
  a: number[];
  op: Op;
  b: number;
}

export interface LPResult {
  status: 'optimal' | 'infeasible' | 'unbounded';
  x: number[];
  /** c·x at x. */
  value: number;
}

const EPS = 1e-9;

/** Maximizes c·x subject to the rows and x ≥ 0. */
export function simplex(c: number[], rows: Row[]): LPResult {
  const n = c.length;
  // b ≥ 0 in every row: flip the ones that aren't.
  const norm = rows.map((r) => (r.b < 0 ? { a: r.a.map((v) => -v), op: (r.op === '<=' ? '>=' : r.op === '>=' ? '<=' : '=') as Op, b: -r.b } : r));
  const m = norm.length;
  const slackCols = norm.filter((r) => r.op !== '=').length;
  const artCols = norm.filter((r) => r.op !== '<=').length;
  const width = n + slackCols + artCols + 1; // + right-hand side
  const T: number[][] = [];
  const basis: number[] = [];
  const isArt = new Array(width - 1).fill(false);
  let s = n, art = n + slackCols;
  for (const r of norm) {
    const row = new Array(width).fill(0);
    for (let j = 0; j < n; j++) row[j] = r.a[j] ?? 0;
    row[width - 1] = r.b;
    if (r.op === '<=') {
      row[s] = 1;
      basis.push(s++);
    } else {
      if (r.op === '>=') row[s++] = -1;
      row[art] = 1;
      isArt[art] = true;
      basis.push(art++);
    }
    T.push(row);
  }

  /** Pivots to maximize the objective row (held as z − c·x = 0); false when unbounded. */
  const run = (obj: number[], allowed: (j: number) => boolean): boolean => {
    for (let guard = 0; guard < 50_000; guard++) {
      let enter = -1;
      for (let j = 0; j < width - 1; j++) if (allowed(j) && obj[j] < -EPS) { enter = j; break; }
      if (enter < 0) return true;
      let leave = -1, best = Infinity;
      for (let i = 0; i < T.length; i++) {
        const v = T[i][enter];
        if (v > EPS) {
          const ratio = T[i][width - 1] / v;
          if (ratio < best - EPS || (Math.abs(ratio - best) <= EPS && basis[i] < basis[leave])) (best = ratio), (leave = i);
        }
      }
      if (leave < 0) return false;
      pivot(leave, enter, obj);
    }
    return true;
  };
  const pivot = (i: number, j: number, obj: number[]) => {
    const p = T[i][j];
    for (let k = 0; k < width; k++) T[i][k] /= p;
    for (let r = 0; r < T.length; r++) if (r !== i && Math.abs(T[r][j]) > 0) sub(T[r], T[i], T[r][j]);
    if (Math.abs(obj[j]) > 0) sub(obj, T[i], obj[j]);
    basis[i] = j;
  };
  const sub = (row: number[], by: number[], f: number) => {
    for (let k = 0; k < width; k++) row[k] -= f * by[k];
  };

  // Phase 1: take the artificial variables to zero.
  if (artCols) {
    const obj = new Array(width).fill(0);
    for (let j = 0; j < width - 1; j++) if (isArt[j]) obj[j] = 1;
    T.forEach((row, i) => isArt[basis[i]] && sub(obj, row, 1));
    run(obj, () => true);
    if (obj[width - 1] < -1e-7 * Math.max(1, ...norm.map((r) => Math.abs(r.b)))) return { status: 'infeasible', x: new Array(n).fill(0), value: 0 };
    // An artificial still in the basis (at 0): swap it for a real column, or drop its row.
    for (let i = T.length - 1; i >= 0; i--) {
      if (!isArt[basis[i]]) continue;
      const j = T[i].findIndex((v, k) => k < width - 1 && !isArt[k] && Math.abs(v) > EPS);
      if (j >= 0) pivot(i, j, new Array(width).fill(0));
      else (T.splice(i, 1), basis.splice(i, 1));
    }
  }

  // Phase 2: the real objective.
  const obj = new Array(width).fill(0);
  for (let j = 0; j < n; j++) obj[j] = -c[j];
  T.forEach((row, i) => basis[i] < n && Math.abs(c[basis[i]]) > 0 && sub(obj, row, -c[basis[i]]));
  const bounded = run(obj, (j) => !isArt[j]);
  const x = new Array(n).fill(0);
  T.forEach((row, i) => basis[i] < n && (x[basis[i]] = row[width - 1]));
  const value = c.reduce((acc, cj, j) => acc + cj * x[j], 0);
  void m;
  return { status: bounded ? 'optimal' : 'unbounded', x, value };
}

export interface MILPResult extends LPResult {
  /** Branch and bound nodes visited (1 without whole numbers). */
  nodes: number;
  /** It stopped at its limit of nodes: the best found so far, maybe not the best. */
  cut?: boolean;
}

/** Maximizes c·x subject to the rows and x ≥ 0, with the variables flagged as whole numbers. */
export function integerSimplex(c: number[], rows: Row[], integer: boolean[], maxNodes = 3000): MILPResult {
  let best: LPResult | null = null;
  let nodes = 0, cut = false, unbounded = false;
  const stack: Row[][] = [rows];
  while (stack.length) {
    if (nodes >= maxNodes) {
      cut = true;
      break;
    }
    const here = stack.pop()!;
    nodes++;
    const r = simplex(c, here);
    if (r.status === 'infeasible') continue;
    if (r.status === 'unbounded') {
      unbounded = true;
      continue;
    }
    if (best && r.value <= best.value + 1e-9 * Math.max(1, Math.abs(best.value))) continue;
    // The most fractional variable is split first.
    let pick = -1, frac = 1e-6;
    r.x.forEach((v, j) => {
      const f = Math.abs(v - Math.round(v));
      if (integer[j] && f > frac) (frac = f), (pick = j);
    });
    if (pick < 0) {
      best = { ...r, x: r.x.map((v, j) => (integer[j] ? Math.round(v) : v)) };
      continue;
    }
    const v = r.x[pick];
    const unit = (j: number) => c.map((_, k) => (k === j ? 1 : 0));
    stack.push([...here, { a: unit(pick), op: '<=', b: Math.floor(v) }]);
    stack.push([...here, { a: unit(pick), op: '>=', b: Math.ceil(v) }]);
  }
  if (best) return { ...best, nodes, ...(cut ? { cut } : {}) };
  return { status: unbounded ? 'unbounded' : 'infeasible', x: new Array(c.length).fill(0), value: 0, nodes, ...(cut ? { cut } : {}) };
}

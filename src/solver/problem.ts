import type { Op } from './simplex';

// The problem the solver works on, apart from the sheet: n numbers to choose, an objective and
// constraints, each worked out by recalculating the book with those numbers.

export type Sense = 'max' | 'min' | 'value';

export interface Evaluation {
  obj: number;
  /** Each constraint as left − right (≤ 0, ≥ 0 or = 0, by its op). */
  g: number[];
}

export interface Problem {
  x0: number[];
  /** The book with these values; null when a result isn't a number. */
  evaluate(x: number[]): Evaluation | null;
  ops: Op[];
  sense: Sense;
  /** For sense 'value'. */
  target?: number;
  integer: boolean[];
  binary: boolean[];
  nonNegative: boolean;
}

export type Method = 'linear' | 'nonlinear';

export interface SolveResult {
  status: 'optimal' | 'local' | 'infeasible' | 'unbounded' | 'stopped' | 'error';
  method: Method;
  x: number[];
  obj: number;
  g: number[];
  /** Recalculations of the book. */
  evals: number;
  /** Branch and bound stopped at its limit: maybe not the best whole numbers. */
  cut?: boolean;
}

/** How far a point is from meeting the constraints (0 when it meets them all). */
export function violation(p: Pick<Problem, 'ops' | 'nonNegative' | 'binary' | 'integer'>, x: number[], g: number[]): number {
  let v = 0;
  g.forEach((gk, k) => {
    const op = p.ops[k];
    v += op === '<=' ? Math.max(0, gk) : op === '>=' ? Math.max(0, -gk) : Math.abs(gk);
  });
  x.forEach((xi, i) => {
    if (p.nonNegative || p.binary[i]) v += Math.max(0, -xi);
    if (p.binary[i]) v += Math.max(0, xi - 1);
    if (p.integer[i] || p.binary[i]) v += Math.abs(xi - Math.round(xi));
  });
  return v;
}

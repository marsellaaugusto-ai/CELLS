// Linear systems A·x = b, read with the Rouché–Frobenius theorem: comparing the rank of A with
// the rank of the augmented matrix [A | b] tells whether there is one solution, infinitely many
// (with as many free parameters as unknowns minus the rank) or none.

import { rank, rref, type Matrix } from './linalg';

export type SystemKind = 'unique' | 'infinite' | 'none';

export interface SystemInfo {
  kind: SystemKind;
  rankA: number;
  rankAb: number;
  unknowns: number;
  /** Free parameters of the solution (0 when it is unique). */
  free: number;
  /** The solution when it is unique; with free parameters, the one that sets them all to 0. */
  solution?: number[];
}

export const SYSTEM_NAMES: Record<SystemKind, string> = {
  unique: 'Compatible determinado: una única solución',
  infinite: 'Compatible indeterminado: infinitas soluciones',
  none: 'Incompatible: no tiene solución',
};

/** [A | b] from a coefficient matrix and a column (or row) of right-hand sides. */
export function augment(a: Matrix, b: Matrix): Matrix {
  const rhs = b.length === a.length ? b.map((r) => r[0]) : b[0]?.length === a.length && b.length === 1 ? b[0] : null;
  if (!rhs) throw new Error('b tiene que tener un número por ecuación.');
  return a.map((row, i) => [...row, rhs[i]]);
}

/** Classifies (and solves) the system whose augmented matrix is `ab`: each row a₁x₁ + … + aₙxₙ = c. */
export function classify(ab: Matrix): SystemInfo {
  const unknowns = ab[0].length - 1;
  const a = ab.map((r) => r.slice(0, unknowns));
  const rankA = rank(a), rankAb = rank(ab);
  if (rankA < rankAb) return { kind: 'none', rankA, rankAb, unknowns, free: 0 };
  const { r, pivots } = rref(ab);
  const solution = Array(unknowns).fill(0);
  pivots.forEach((col, row) => {
    if (col < unknowns) solution[col] = r[row][unknowns];
  });
  const free = unknowns - rankA;
  return { kind: free ? 'infinite' : 'unique', rankA, rankAb, unknowns, free, solution: solution.map((x) => (Math.abs(x) < 1e-12 ? 0 : x)) };
}

/** The classification in one sentence, with the ranks that decide it. */
export function systemText(info: SystemInfo): string {
  const ranks = `rg A = ${info.rankA}, rg [A|b] = ${info.rankAb}, ${info.unknowns} incógnitas`;
  if (info.kind === 'infinite') return `Compatible indeterminado: ${info.free} ${info.free === 1 ? 'parámetro libre' : 'parámetros libres'} (${ranks})`;
  return `${SYSTEM_NAMES[info.kind]} (${ranks})`;
}

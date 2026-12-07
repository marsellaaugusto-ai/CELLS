import FormulaParser from 'fast-formula-parser';
import * as la from './linalg';
import { conicInfo, CONIC_NAMES } from './conics';
import { augment, classify, systemText } from './systems';

// Matrix functions for the sheet, on top of linalg.ts. Those that return a matrix, a row or a
// column (MINVERSA, AUTOVALORES, FORMA.JORDAN…) spill it into the cells beside the formula.
// Spanish names (RANGO.MATRIZ, TRAZA, AUTOVALORES…) are in translate.ts.

const { FormulaError } = FormulaParser;

interface Arg {
  value: unknown;
  omitted?: boolean;
}

/** Plain number grid from a range or array argument. */
function matrix(arg: Arg | undefined): la.Matrix {
  if (!arg) throw new FormulaError('#VALUE!');
  const v = arg.value;
  const rows = Array.isArray(v) ? (v as unknown[][]) : [[v]];
  return rows.map((row) =>
    row.map((x) => {
      if (x instanceof FormulaError) throw x;
      if (x === null || x === undefined) return 0;
      if (typeof x !== 'number') throw new FormulaError('#VALUE!');
      return x;
    }),
  );
}

const flag = (arg: Arg | undefined) => !!arg && !arg.omitted && !!arg.value;

/** Runs the math, turning its errors into the sheet's (#VALUE!, #NUM!). */
function run<T>(f: () => T): T {
  try {
    return f();
  } catch (e) {
    if (e instanceof la.LinalgError) throw new FormulaError(e.code);
    throw e;
  }
}

const short = (x: number) => String(Number(x.toPrecision(10)));

/** A complex number as Excel writes it: 3+2i, 3-2i, 2i, -i. A real one stays a number. */
export function complexValue(z: la.Complex): number | string {
  if (z.im === 0) return z.re;
  const im = Math.abs(z.im) === 1 ? '' : short(Math.abs(z.im));
  if (z.re === 0) return `${z.im < 0 ? '-' : ''}${im}i`;
  return `${short(z.re)}${z.im < 0 ? '-' : '+'}${im}i`;
}

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (k: number) => String(k).split('').map((d) => SUPERSCRIPT[Number(d)]).join('');

/** A polynomial (highest degree first) as text: λ³ - 6λ² + 11λ - 6. */
export function polyText(coef: number[], x = 'λ'): string {
  const n = coef.length - 1;
  const terms: string[] = [];
  coef.forEach((c, i) => {
    if (c === 0) return;
    const k = n - i;
    const abs = Math.abs(c);
    const num = abs === 1 && k > 0 ? '' : short(abs);
    const power = k === 0 ? '' : k === 1 ? x : `${x}${sup(k)}`;
    const sign = c < 0 ? '-' : '+';
    terms.push(terms.length ? ` ${sign} ${num}${power}` : `${c < 0 ? '-' : ''}${num}${power}`);
  });
  return terms.join('') || '0';
}

const column = <T>(xs: T[]): T[][] => xs.map((x) => [x]);

export const MATRIX_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  MINVERSE: (m) => run(() => la.inverse(matrix(m))),
  /** Rank: how many rows (or columns) are linearly independent. */
  MRANK: (m) => run(() => la.rank(matrix(m))),
  /** Nullity: the dimension of the null space (columns − rank). */
  MNULLITY: (m) => run(() => la.nullity(matrix(m))),
  MTRACE: (m) => run(() => la.trace(matrix(m))),
  MNORM: (m) => run(() => la.frobenius(matrix(m))),
  MPOWER: (m, k) => run(() => la.power(matrix(m), Number(k?.value))),
  MUNIT: (n) => {
    const k = Number(n?.value);
    if (!Number.isInteger(k) || k < 1 || k > 200) throw new FormulaError('#VALUE!');
    return la.identity(k);
  },
  /** Reduced row echelon form. */
  RREF: (m) => run(() => la.rref(matrix(m)).r),
  /** A basis of the null space, as columns; the zero vector when the null space is {0}. */
  NULLSPACE: (m) =>
    run(() => {
      const a = matrix(m);
      const basis = la.nullSpace(a);
      if (!basis.length) return column(Array(a[0].length).fill(0));
      return basis[0].map((_, i) => basis.map((v) => v[i][0]));
    }),
  /** Eigenvalues in a column, each as many times as its multiplicity; complex ones as text (1+2i). */
  EIGENVALUES: (m) => run(() => column(la.eigenvalueList(matrix(m)).map(complexValue))),
  /** Eigenvectors of the real eigenvalues, as columns (unit length), in the order of AUTOVALORES. */
  EIGENVECTORS: (m) => run(() => la.eigenvectors(matrix(m)).vectors),
  /**
   * Characteristic polynomial det(A − λI), highest degree first, in a row; with a second argument
   * VERDADERO, as text: -λ³ + 6λ² - 11λ + 6.
   */
  CHARPOLY: (m, asText) =>
    run(() => {
      const a = matrix(m);
      const sign = la.square(a) % 2 ? -1 : 1;
      const coef = la.charPoly(a).map((c) => (c === 0 ? 0 : sign * c));
      return flag(asText) ? polyText(coef) : [coef];
    }),
  /** Minimal polynomial (monic), highest degree first, in a row; or as text. */
  MINPOLY: (m, asText) =>
    run(() => {
      const coef = la.minimalPoly(matrix(m));
      return flag(asText) ? polyText(coef) : [coef];
    }),
  JORDAN: (m) => run(() => la.jordanForm(matrix(m))),
  /** Signature of a symmetric matrix: (positive, negative, zero) eigenvalues, in a row. */
  SIGNATURE: (m) => run(() => [la.signature(matrix(m))]),
  ISSYMMETRIC: (m) => run(() => la.isSymmetric(matrix(m))),
  ISINVERTIBLE: (m) => run(() => la.isInvertible(matrix(m))),
  ISORTHOGONAL: (m) => run(() => la.isOrthogonal(matrix(m))),
  ISDIAGONALIZABLE: (m) => run(() => la.isDiagonalizable(matrix(m))),
  ISPOSDEF: (m) => run(() => la.isPositiveDefinite(matrix(m))),

  // ---- conics, by their 3×3 matrix (engine/conics.ts) ----
  /** What the conic [x y 1]·M·[x y 1]ᵀ = 0 is: Elipse, Hipérbola, Parábola, Dos rectas… */
  CONICTYPE: (m) => CONIC_NAMES[conicInfo(conic(m)).kind],
  /** Its centre (x, y) in a row; #NUM! for a parabola, which has none. */
  CONICCENTER: (m) => {
    const c = conicInfo(conic(m)).center;
    if (!c) throw new FormulaError('#NUM!');
    return [[c.x, c.y]];
  },
  /** The reduced equation, e.g. 2x'² + 8y'² − 8 = 0. */
  CONICREDUCED: (m) => {
    const t = conicInfo(conic(m)).canonical;
    if (t === '—') throw new FormulaError('#N/A');
    return t;
  },

  // ---- linear systems A·x = b (engine/systems.ts) ----
  /** Rouché–Frobenius: compatible determinado, indeterminado (k parámetros) o incompatible. */
  SYSTEMTYPE: (a, b) => run(() => systemText(classify(system(a, b)))),
  /** The solution in a column; with free parameters, the one that sets them to 0; #NUM! if there is none. */
  SOLVE: (a, b) =>
    run(() => {
      const info = classify(system(a, b));
      if (!info.solution) throw new FormulaError('#NUM!');
      return column(info.solution);
    }),
};

/** A conic's matrix: 3×3 numbers. */
function conic(arg: Arg | undefined): la.Matrix {
  const m = matrix(arg);
  if (m.length !== 3 || m.some((r) => r.length !== 3)) throw new FormulaError('#VALUE!');
  return m;
}

/** [A | b] from SOLVE(A; b), or the augmented matrix alone when b is left out. */
function system(a: Arg | undefined, b: Arg | undefined): la.Matrix {
  const m = matrix(a);
  if (!b || b.omitted) {
    if (m[0].length < 2) throw new FormulaError('#VALUE!');
    return m;
  }
  try {
    return augment(m, matrix(b));
  } catch (e) {
    if (e instanceof FormulaError) throw e;
    throw new FormulaError('#VALUE!');
  }
}

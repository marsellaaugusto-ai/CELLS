import { parseKey, toKey } from '../model/address';
import type { Value } from '../model/types';
import { isError } from '../model/types';
import { parseFormula, type Node } from '../equations/parse';
import { maxOf, minOf } from '../model/extremes';

// Iterative calculation: how Cells settles formulas that depend on themselves, like the
// temperatures of a plate where each cell is the average of its four neighbours. Excel calls
// this "Enable iterative calculation". Every cell caught in a loop is recalculated in turn
// (row by row, using the newest values: the Gauss-Seidel method) until no value changes by
// more than `maxChange`, or the limits run out. A next recalculation goes on from where this
// one stopped, as in Excel when you press F9.
//
// Fields of a few thousand cells need hundreds of sweeps, so formulas are compiled once into
// plain JavaScript functions. Formulas the compiler doesn't know fall back to the full engine.

export interface IterationSettings {
  /** Iterate formulas that depend on themselves instead of showing #CIRC!. */
  on: boolean;
  /** At most this many sweeps per recalculation. */
  maxIterations: number;
  /** Stop when no cell changes by more than this. */
  maxChange: number;
}

export const DEFAULT_ITERATION: IterationSettings = { on: true, maxIterations: 1000, maxChange: 0.001 };

/** How long one recalculation may iterate, so a slow computer never freezes. */
const TIME_BUDGET_MS = 1500;

export interface IterationReport {
  /** How many cells are part of a loop. */
  cells: number;
  /** Sweeps done in this recalculation. */
  iterations: number;
  /** The largest change in the last sweep. */
  change: number;
  converged: boolean;
}

type Fn = () => Value;
/**
 * Finds where a referenced cell's value lives, once, at compile time: sheet name (undefined for
 * the formula's own sheet) and key → a function that reads its current value.
 */
export type Resolve = (sheet: string | undefined, key: string) => Fn;

class Fail {
  constructor(readonly error: string) {}
}

const toNum = (v: Value): number => {
  if (typeof v === 'number') return v;
  if (v === null || v === '') return 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (isError(v)) throw new Fail(v.error);
  const n = Number(String(v).replace(',', '.'));
  if (isNaN(n)) throw new Fail('#VALUE!');
  return n;
};

const truthy = (v: Value) => (typeof v === 'string' ? v.length > 0 : toNum(v) !== 0);

function cellsOf(from: string, to: string): string[] {
  const a = parseKey(from), b = parseKey(to);
  const out: string[] = [];
  for (let r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r); r++)
    for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++) out.push(toKey(r, c));
  return out;
}

/** The numbers an argument holds: one for a value, every number for a range (others skipped). */
type Many = () => number[];

const UNARY: Record<string, (x: number) => number> = {
  ABS: Math.abs, SQRT: Math.sqrt, EXP: Math.exp, LN: Math.log, LOG10: Math.log10,
  SIN: Math.sin, COS: Math.cos, TAN: Math.tan, ASIN: Math.asin, ACOS: Math.acos, ATAN: Math.atan,
  SINH: Math.sinh, COSH: Math.cosh, TANH: Math.tanh, INT: Math.floor, SIGN: Math.sign,
};

const AGGREGATE: Record<string, (xs: number[]) => number> = {
  SUM: (xs) => xs.reduce((a, b) => a + b, 0),
  AVERAGE: (xs) => {
    if (!xs.length) throw new Fail('#DIV/0!');
    return xs.reduce((a, b) => a + b, 0) / xs.length;
  },
  MAX: (xs) => (xs.length ? maxOf(xs) : 0),
  MIN: (xs) => (xs.length ? minOf(xs) : 0),
  PRODUCT: (xs) => xs.reduce((a, b) => a * b, 1),
};

/**
 * Compiles a formula tree into a function, or returns null if it uses something the compiler
 * doesn't know (the engine then calculates that cell).
 */
export function compile(tree: Node, read: Resolve): Fn | null {
  try {
    return value(tree, read);
  } catch (e) {
    if (e instanceof Unsupported) return null;
    throw e;
  }
}

class Unsupported {}

function value(n: Node, read: Resolve): Fn {
  switch (n.t) {
    case 'num': {
      const v = n.v;
      return () => v;
    }
    case 'str': {
      const v = n.v;
      return () => v;
    }
    case 'bool': {
      const v = n.v;
      return () => v;
    }
    case 'ref':
      return read(n.sheet, n.key);
    case 'par':
      return value(n.a, read);
    case 'neg': {
      const a = value(n.a, read);
      return () => -toNum(a());
    }
    case 'pct': {
      const a = value(n.a, read);
      return () => toNum(a()) / 100;
    }
    case 'op':
      return operator(n.o, value(n.a, read), value(n.b, read));
    case 'fn':
      return call(n.f, n.args, read);
    default:
      throw new Unsupported();
  }
}

function operator(o: string, a: Fn, b: Fn): Fn {
  switch (o) {
    case '+': return () => toNum(a()) + toNum(b());
    case '-': return () => toNum(a()) - toNum(b());
    case '*': return () => toNum(a()) * toNum(b());
    case '/': return () => {
      const d = toNum(b());
      if (d === 0) throw new Fail('#DIV/0!');
      return toNum(a()) / d;
    };
    case '^': return () => toNum(a()) ** toNum(b());
    case '<': return () => toNum(a()) < toNum(b());
    case '>': return () => toNum(a()) > toNum(b());
    case '<=': return () => toNum(a()) <= toNum(b());
    case '>=': return () => toNum(a()) >= toNum(b());
    case '=': return () => a() === b() || toNum(a()) === toNum(b());
    case '<>': return () => !(a() === b() || toNum(a()) === toNum(b()));
    default: throw new Unsupported();
  }
}

function many(n: Node, read: Resolve): Many {
  if (n.t === 'range') {
    const cells = cellsOf(n.from, n.to).map((k) => read(n.sheet, k));
    return () => {
      const out: number[] = [];
      for (const cell of cells) {
        const v = cell();
        if (isError(v)) throw new Fail(v.error);
        if (typeof v === 'number') out.push(v);
      }
      return out;
    };
  }
  const one = value(n, read);
  return () => [toNum(one())];
}

function call(f: string, args: Node[], read: Resolve): Fn {
  if (AGGREGATE[f]) {
    const parts = args.map((a) => many(a, read)), agg = AGGREGATE[f];
    return () => agg(parts.flatMap((p) => p()));
  }
  if (UNARY[f] && args.length === 1) {
    const a = value(args[0], read), g = UNARY[f];
    return () => {
      const v = g(toNum(a()));
      if (!Number.isFinite(v)) throw new Fail('#NUM!');
      return v;
    };
  }
  const v = args.map((a) => value(a, read));
  switch (f) {
    case 'PI': return () => Math.PI;
    case 'POWER': return () => toNum(v[0]()) ** toNum(v[1]());
    case 'MOD': return () => {
      const n = toNum(v[0]()), d = toNum(v[1]());
      if (d === 0) throw new Fail('#DIV/0!');
      return n - d * Math.floor(n / d);
    };
    case 'IF': return () => (truthy(v[0]()) ? (v[1] ? v[1]() : true) : v[2] ? v[2]() : false);
    case 'AND': return () => v.every((x) => truthy(x()));
    case 'OR': return () => v.some((x) => truthy(x()));
    case 'NOT': return () => !truthy(v[0]());
    default: throw new Unsupported();
  }
}

export interface LoopCell {
  id: string;
  /** Calculates the cell from the current values (compiled, or the full engine). */
  run: () => Value;
}

/** Compiles a cell's formula for iteration; null if the full engine has to calculate it. */
export function compileCell(raw: string, read: Resolve): Fn | null {
  try {
    const fn = compile(parseFormula(raw), read);
    if (!fn) return null;
    return () => {
      try {
        const v = fn();
        return typeof v === 'number' && !Number.isFinite(v) ? { error: '#NUM!' } : v;
      } catch (e) {
        if (e instanceof Fail) return { error: e.error };
        throw e;
      }
    };
  } catch {
    return null;
  }
}

/**
 * Sweeps the loop cells until they settle. `cache` holds every cell's value and is updated in
 * place; loop cells must already hold a starting value (the last result, or 0).
 */
export function iterate(cells: LoopCell[], cache: Map<string, Value>, settings: IterationSettings): IterationReport {
  const start = performance.now();
  let iterations = 0;
  let change = Infinity;
  while (iterations < settings.maxIterations) {
    change = 0;
    for (const c of cells) {
      const before = cache.get(c.id);
      const after = c.run();
      cache.set(c.id, after);
      if (typeof after === 'number' && typeof before === 'number') change = Math.max(change, Math.abs(after - before));
      else if (after !== before && !(before != null && isError(after) && isError(before) && after.error === before.error)) change = Infinity;
    }
    iterations++;
    if (change <= settings.maxChange) break;
    if (performance.now() - start > TIME_BUDGET_MS) break;
  }
  return { cells: cells.length, iterations, change, converged: change <= settings.maxChange };
}

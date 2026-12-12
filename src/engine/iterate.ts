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
export type Resolve = ((sheet: string | undefined, key: string) => Fn) & {
  /** A name in the formula (a program's variable, see programs/): how to read it, or null if unknown. */
  named?: (name: string) => Fn | null;
};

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
    case 'name': {
      const f = read.named?.(n.name);
      if (!f) throw new Unsupported();
      return f;
    }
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
    case 'NA': return () => ({ error: '#N/A' });
    case 'ISEVEN': return () => Math.trunc(toNum(v[0]())) % 2 === 0;
    case 'ISODD': return () => Math.abs(Math.trunc(toNum(v[0]())) % 2) === 1;
    case 'QUOTIENT': return () => {
      const d = toNum(v[1]());
      if (d === 0) throw new Fail('#DIV/0!');
      return Math.trunc(toNum(v[0]()) / d);
    };
    case 'TRUNC': return () => {
      const x = toNum(v[0]()), k = 10 ** (v[1] ? toNum(v[1]()) : 0);
      return Math.trunc(x * k) / k;
    };
    case 'TRUE': return () => true;
    case 'FALSE': return () => false;
    case 'ROUND': return () => {
      const x = toNum(v[0]()), d = v[1] ? toNum(v[1]()) : 0, k = 10 ** d;
      return Math.sign(x) * Math.round(Math.abs(x) * k) / k;
    };
    case 'IFERROR': return () => {
      try {
        const x = v[0]();
        return isError(x) ? v[1]() : x;
      } catch (e) {
        if (e instanceof Fail) return v[1]();
        throw e;
      }
    };
    case 'ISERROR': return () => {
      try {
        return isError(v[0]());
      } catch (e) {
        if (e instanceof Fail) return true;
        throw e;
      }
    };
    case 'ISNUMBER': return () => {
      try {
        return typeof v[0]() === 'number';
      } catch (e) {
        if (e instanceof Fail) return false;
        throw e;
      }
    };
    default: throw new Unsupported();
  }
}

export interface LoopCell {
  id: string;
  /** Calculates the cell from the current values (compiled, or the full engine). */
  run: () => Value;
}

/**
 * Formulas already read, by their text: a recalculation reads the same ones again (thousands in
 * a field), so each is parsed once. Kept small enough not to grow without end.
 */
const trees = new Map<string, Node>();
function treeOf(raw: string): Node {
  let t = trees.get(raw);
  if (!t) {
    if (trees.size > 50_000) trees.clear();
    t = parseFormula(raw);
    trees.set(raw, t);
  }
  return t;
}

/** Compiles a cell's formula for iteration; null if the full engine has to calculate it. */
export function compileCell(raw: string, read: Resolve): Fn | null {
  try {
    const fn = compile(treeOf(raw), read);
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
 *
 * When to stop: a field that converges slowly changes little from one sweep to the next while
 * still being far from its solution, so "nothing changed more than maxChange" is not enough. The
 * rate at which the changes shrink (ρ) tells how far the values still are from where they are
 * going: about change·ρ/(1−ρ). The sweeps stop when that is below maxChange.
 *
 * To get there sooner, once the changes shrink steadily the sweeps over-relax (SOR): each cell
 * moves ω times as far as Gauss-Seidel would, with ω worked out from ρ. The solution is the
 * same; it takes several times fewer sweeps. If the changes start growing, ω goes back to 1.
 */
export function iterate(cells: LoopCell[], cache: Map<string, Value>, settings: IterationSettings): IterationReport {
  const start = performance.now();
  let iterations = 0;
  let change = Infinity;
  let omega = 1;
  let growing = 0;
  const ratios: number[] = [];
  let estimate = Infinity;
  while (iterations < settings.maxIterations) {
    const last = change;
    change = 0;
    for (const c of cells) {
      const before = cache.get(c.id);
      let after = c.run();
      if (typeof after === 'number' && typeof before === 'number') {
        if (omega !== 1) after = before + omega * (after - before);
        change = Math.max(change, Math.abs(after - before));
      } else if (after !== before && !(before != null && isError(after) && isError(before) && after.error === before.error)) change = Infinity;
      cache.set(c.id, after);
    }
    iterations++;
    if (change === 0) break;
    // How fast the changes shrink, from the last sweeps.
    if (Number.isFinite(change) && Number.isFinite(last) && last > 0) {
      ratios.push(change / last);
      if (ratios.length > 5) ratios.shift();
    } else ratios.length = 0;
    const rho = ratios.length >= 3 ? Math.max(...ratios.slice(-3)) : NaN;
    estimate = rho < 1 ? (change * rho) / (1 - rho) : Infinity;
    if (change <= settings.maxChange && estimate <= settings.maxChange) break;
    if (omega === 1 && ratios.length === 5 && iterations >= 20) {
      // Shrinking steadily and slowly: over-relax.
      const lo = Math.min(...ratios), hi = Math.max(...ratios);
      if (lo > 0.5 && hi < 0.9999 && hi - lo < 0.02) omega = Math.min(1.9, 2 / (1 + Math.sqrt(1 - hi)));
      if (omega !== 1) ratios.length = 0;
    } else if (omega !== 1) {
      growing = change > last ? growing + 1 : 0;
      if (growing >= 4) {
        omega = 1;
        growing = 0;
        ratios.length = 0;
      }
    }
    if (performance.now() - start > TIME_BUDGET_MS) break;
  }
  return { cells: cells.length, iterations, change, converged: change === 0 || (change <= settings.maxChange && estimate <= settings.maxChange) };
}

/**
 * Splits the cells that came out circular into the real loops (cells that, through others, read
 * themselves) and those that only read a loop. The loops are iterated; the rest is worked out
 * once afterwards, in the order its cells read one another. `deps` null: unknown references
 * (a formula the compiler doesn't know), so the cell is iterated with the loops to be safe.
 */
export function splitLoops<T extends LoopCell & { deps: string[] | null }>(cells: T[]): { loop: T[]; after: T[] } {
  const byId = new Map(cells.map((c) => [c.id, c]));
  // Each cell's references among these cells, worked out once.
  const out = new Map(cells.map((c) => [c.id, (c.deps ?? []).filter((d) => byId.has(d))]));
  const edges = (c: T) => out.get(c.id)!;
  // Tarjan's strongly connected components, without recursion (fields have thousands of cells).
  const index = new Map<string, number>(), low = new Map<string, number>(), onStack = new Set<string>();
  const stack: string[] = [];
  const cyclic = new Set<string>();
  let next = 0;
  for (const root of cells) {
    if (index.has(root.id)) continue;
    const work: { id: string; i: number }[] = [{ id: root.id, i: 0 }];
    index.set(root.id, next);
    low.set(root.id, next++);
    stack.push(root.id);
    onStack.add(root.id);
    while (work.length) {
      const top = work[work.length - 1];
      const adj = edges(byId.get(top.id)!);
      if (top.i < adj.length) {
        const w = adj[top.i++];
        if (!index.has(w)) {
          index.set(w, next);
          low.set(w, next++);
          stack.push(w);
          onStack.add(w);
          work.push({ id: w, i: 0 });
        } else if (onStack.has(w)) low.set(top.id, Math.min(low.get(top.id)!, index.get(w)!));
        continue;
      }
      work.pop();
      if (work.length) low.set(work[work.length - 1].id, Math.min(low.get(work[work.length - 1].id)!, low.get(top.id)!));
      if (low.get(top.id) === index.get(top.id)) {
        const comp: string[] = [];
        let w: string;
        do {
          w = stack.pop()!;
          onStack.delete(w);
          comp.push(w);
        } while (w !== top.id);
        const self = edges(byId.get(top.id)!).includes(top.id);
        if (comp.length > 1 || self) comp.forEach((id) => cyclic.add(id));
      }
    }
  }
  for (const c of cells) if (c.deps === null) cyclic.add(c.id);
  const loop = cells.filter((c) => cyclic.has(c.id));
  // The rest, each after the cells it reads (they don't form loops, so this order exists).
  const rest = cells.filter((c) => !cyclic.has(c.id));
  const restIds = new Set(rest.map((c) => c.id));
  const done = new Set<string>();
  const after: T[] = [];
  const visit = (root: T) => {
    const work: { c: T; i: number }[] = [{ c: root, i: 0 }];
    done.add(root.id);
    while (work.length) {
      const top = work[work.length - 1];
      const reads = edges(top.c);
      if (top.i < reads.length) {
        const d = reads[top.i++];
        if (!restIds.has(d)) continue;
        if (!done.has(d)) {
          done.add(d);
          work.push({ c: byId.get(d)!, i: 0 });
        }
        continue;
      }
      work.pop();
      after.push(top.c);
    }
  };
  for (const c of rest) if (!done.has(c.id)) visit(c);
  return { loop, after };
}

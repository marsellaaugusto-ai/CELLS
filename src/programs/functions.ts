import FormulaParser from 'fast-formula-parser';
import type { Value } from '../model/types';
import { isError } from '../model/types';
import type { Arg } from '../engine/args';
import { fromEngine } from '../engine/values';
import { runProgram, RUN_BUDGET_MS } from './run';
import { analyze } from './structure';
import { RUN_ANY } from './names';
import type { Program, PValue } from './types';

// Each program is a sheet function: =COLLATZ(A1) gives its first output (a matrix spills),
// =COLLATZ(A1; "pasos") another one by name. =PROGRAMA("COLLATZ"; A1) does the same, for a
// program chosen by a cell. Programs can call programs, a few levels deep.

const { FormulaError } = FormulaParser;
type Fns = Record<string, (...args: never[]) => unknown>;

const MAX_DEPTH = 8;
let depth = 0;
let deadline = 0;

const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/** An argument as it travels on a wire: a value, or a matrix for a range of more than one cell. */
function fromArg(arg: Arg | undefined): PValue {
  if (!arg || arg.omitted) return null;
  const v = arg.value;
  if (Array.isArray(v)) {
    const m = (Array.isArray(v[0]) ? v : [v]) as unknown[][];
    if (m.length === 1 && m[0].length === 1) return cellValue(m[0][0]);
    return m.map((row) => row.map(cellValue));
  }
  return cellValue(v);
}

/** A value from a range keeps an empty cell empty (fromEngine would make it 0). */
const cellValue = (v: unknown): Value => (v === null || v === undefined ? null : fromEngine(v));

function toResult(v: PValue): unknown {
  if (Array.isArray(v)) return v.map((row) => row.map((x) => (x !== null && typeof x === 'object' && isError(x) ? new FormulaError(x.error) : x ?? '')));
  if (v !== null && typeof v === 'object' && isError(v)) return new FormulaError(v.error);
  return v ?? '';
}

/** The output asked for: the first one, or one by its name. */
function pick(outputs: { name: string; value: PValue }[], which: PValue | undefined): PValue {
  if (!outputs.length) return { error: '#N/A' };
  if (which === undefined || which === null || which === '') return outputs[0].value;
  if (typeof which === 'number') return outputs[which - 1]?.value ?? { error: '#VALUE!' };
  const want = plain(String(which));
  return outputs.find((o) => plain(o.name) === want)?.value ?? { error: '#VALUE!' };
}

/**
 * The book's programs as sheet functions, plus PROGRAMA. `base` are the sheet's functions,
 * which the programs' formulas use too.
 */
export function programFunctions(programs: Program[] | undefined, base: Fns): Fns {
  const list = programs ?? [];
  const byName = new Map(list.map((p) => [p.name.toUpperCase(), p]));
  const all: Fns = { ...base };
  // The same call in several cells (=COLLATZ(A1) and =COLLATZ(A1;"pasos")) runs once.
  const cache = new Map<string, PValue[]>();

  const call = (p: Program | undefined, args: Arg[]): unknown => {
    if (!p) return new FormulaError('#NAME?');
    const a = analyze(p);
    const n = a.inputs.length;
    if (args.length > n + 1) return new FormulaError('#N/A');
    const values = Array.from({ length: n }, (_, i) => fromArg(args[i]));
    const which = args.length > n ? fromArg(args[n]) : undefined;
    const key = `${p.id}\u0001${JSON.stringify(values)}`;
    let outs = cache.get(key);
    if (!outs) {
      if (depth >= MAX_DEPTH) return new FormulaError('#NUM!');
      const outer = depth === 0;
      if (outer) deadline = performance.now() + RUN_BUDGET_MS;
      depth++;
      try {
        const r = runProgram(p, values, { functions: all, deadline });
        outs = r.outputs.map((o) => o.value);
        cache.set(key, outs);
      } finally {
        depth--;
      }
    }
    return toResult(pick(a.outputs.map((o, i) => ({ name: o.name, value: outs![i] })), which));
  };

  const own: Fns = {};
  for (const p of list) own[p.name.toUpperCase()] = ((...args: Arg[]) => call(p, args)) as Fns[string];
  own[RUN_ANY] = ((name: Arg, ...args: Arg[]) => {
    const v = fromArg(name);
    return call(typeof v === 'string' ? byName.get(v.trim().toUpperCase()) : undefined, args);
  }) as Fns[string];
  Object.assign(all, own);
  return own;
}

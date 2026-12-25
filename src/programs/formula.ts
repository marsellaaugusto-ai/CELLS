import FormulaParser from 'fast-formula-parser';
import type { Value } from '../model/types';
import { isError } from '../model/types';
import { compileCell } from '../engine/iterate';
import { translateFormula } from '../engine/translate';
import { fromEngine, toEngine } from '../engine/values';
import { asMatrix } from '../engine/spill';
import type { PValue } from './types';

// A node's formula, calculated with its variables' values. Formulas the iteration compiler knows
// (arithmetic, SI, RESIDUO, ES.PAR…) run as plain JavaScript, fast enough for thousands of rounds;
// the rest go through the same engine as the sheet, so every function of the sheet works here.

const { FormulaError } = FormulaParser;

/** Variable values by name in lower case. */
export type Bindings = Map<string, PValue>;

export const isMatrix = (v: PValue): v is Value[][] => Array.isArray(v);

/** A formula ready to run many times with different values for its variables. */
export interface Runnable {
  run(b: Bindings): PValue;
}

type Fns = Record<string, (...args: never[]) => unknown>;

const IDENT_START = /[A-Za-z_À-ɏ]/;
const IDENT_PART = /[\w.À-ɏ]/;

/** The formula with its names (not functions, nor what is between quotes) changed by `name`; undefined leaves one as it is. */
export function mapNames(src: string, name: (word: string) => string | undefined): string {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < src.length) {
        if (src[j] === ch) {
          if (src[j + 1] === ch) j += 2;
          else break;
        } else j++;
      }
      out += src.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (IDENT_START.test(ch) && !IDENT_PART.test(src[i - 1] ?? '')) {
      let j = i + 1;
      while (j < src.length && IDENT_PART.test(src[j])) j++;
      const word = src.slice(i, j);
      const call = /^\s*\(/.test(src.slice(j));
      out += (call ? undefined : name(word)) ?? word;
      i = j;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

/**
 * The formula in the engine's terms, with each variable renamed _V0, _V1…: the engine reads a
 * bare n as the column N, so names can't go through as they are.
 */
const renamed = (formula: string, index: Map<string, number>): string =>
  mapNames(translateFormula(formula.replace(/^=/, '')), (word) => {
    const n = index.get(word.toLowerCase());
    return n === undefined ? undefined : `_V${n}`;
  });

/** Runs formulas for one program run: one engine instance, the sheet's functions and the book's programs. */
export class FormulaRunner {
  private current: PValue[] = [];
  private parser: InstanceType<typeof FormulaParser>;
  private cache = new Map<string, Runnable>();

  constructor(functions: Fns) {
    const slot = (sheet: string) => (sheet.charCodeAt(0) === 0 ? Number(sheet.slice(1)) : -1);
    this.parser = new FormulaParser({
      functions,
      onVariable: (name: string) => {
        const m = /^_V(\d+)$/.exec(name);
        if (!m) throw new FormulaError('#NAME?');
        const i = Number(m[1]);
        const v = this.current[i];
        if (v === undefined) throw new FormulaError('#NAME?');
        const sheet = `\u0000${i}`;
        if (isMatrix(v)) return { sheet, from: { row: 1, col: 1 }, to: { row: v.length, col: v[0]?.length ?? 1 } };
        return { sheet, row: 1, col: 1 };
      },
      onCell: ({ sheet, row, col }: { sheet: string; row: number; col: number }) => {
        const i = slot(sheet);
        if (i < 0) return new FormulaError('#REF!');
        const v = this.current[i];
        return toEngine(isMatrix(v) ? (v[row - 1]?.[col - 1] ?? null) : (v as Value));
      },
      onRange: (ref: { sheet: string; from: { row: number; col: number }; to: { row: number; col: number } }) => {
        const i = slot(ref.sheet);
        if (i < 0) throw new FormulaError('#REF!');
        const v = this.current[i];
        const m: Value[][] = isMatrix(v) ? v : [[v as Value]];
        const out: unknown[][] = [];
        for (let r = ref.from.row - 1; r < ref.to.row; r++) {
          const row: unknown[] = [];
          for (let c = ref.from.col - 1; c < ref.to.col; c++) row.push(toEngine(m[r]?.[c] ?? null));
          out.push(row);
        }
        return out;
      },
    });
  }

  /** The formula, prepared once for this run; `vars` are the names it reads. */
  prepare(formula: string, vars: string[]): Runnable {
    const key = `${vars.join('\u0001')}\u0002${formula}`;
    let r = this.cache.get(key);
    if (!r) {
      r = this.build(formula, vars);
      this.cache.set(key, r);
    }
    return r;
  }

  private build(formula: string, vars: string[]): Runnable {
    const names = vars.map((v) => v.toLowerCase());
    const index = new Map(names.map((n, i) => [n, i]));
    const engineText = renamed(formula, index);
    // Fast path: compiled, reading the variables' current values.
    let b: Bindings = new Map();
    const read = Object.assign(() => () => ({ error: '#REF!' }) as Value, {
      named: (name: string) => {
        const n = name.toLowerCase();
        return index.has(n) ? () => b.get(n) as Value : null;
      },
    });
    const compiled = compileCell(formula, read);
    const engine = (bind: Bindings): PValue => {
      const prev = this.current;
      this.current = names.map((n) => bind.get(n) ?? { error: '#NAME?' });
      try {
        const out = this.parser.parse(engineText, { sheet: '\u0000', row: 1, col: 1 }, true);
        return asMatrix(out, fromEngine) ?? fromEngine(out);
      } catch (e) {
        if (e instanceof FormulaError) return { error: (e as { error: string }).error };
        const message = String((e as { details?: { message?: string } })?.details?.message ?? (e as Error)?.message ?? '');
        return { error: /is not implemented/.test(message) ? '#NAME?' : '#VALUE!' };
      } finally {
        this.current = prev;
      }
    };
    return {
      run(bind: Bindings): PValue {
        if (compiled && names.every((n) => !isMatrix(bind.get(n) ?? null))) {
          b = bind;
          const v = compiled();
          // The compiler gives up on text it can't read as a number (1+2i): let the engine try.
          if (!(isError(v) && v.error === '#VALUE!')) return v;
        }
        return engine(bind);
      },
    };
  }
}

/** Is it true, as a condition (SI's rules: a non-zero number, TRUE, non-empty text)? */
export function truthy(v: PValue): boolean {
  if (isMatrix(v)) return truthy(v[0]?.[0] ?? null);
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0;
  if (typeof v === 'string') return /^(true|verdadero)$/i.test(v);
  return false;
}

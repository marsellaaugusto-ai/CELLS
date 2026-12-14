import FormulaParser from 'fast-formula-parser';
import { calcNote } from './calcContext';

// Reading the arguments of the sheet's numeric functions (calculus on data, statistics): blocks
// and series of numbers, optional numbers and words. A bad argument throws the sheet's error with
// a note that says what was wrong.

const { FormulaError } = FormulaParser;

export interface Arg {
  value: unknown;
  omitted?: boolean;
}

export const given = (a: Arg | undefined) => !!a && !a.omitted && a.value !== null && a.value !== undefined && a.value !== '';

/** A block of numbers; an empty or text cell is #VALUE! with a note saying which. */
export function block(arg: Arg | undefined): number[][] {
  if (!arg) throw new FormulaError('#VALUE!');
  const v = arg.value;
  const rows = Array.isArray(v) ? (v as unknown[][]) : [[v]];
  return rows.map((row, i) =>
    row.map((x, j) => {
      if (x instanceof FormulaError) throw x;
      if (typeof x !== 'number') {
        calcNote(`Hay una celda ${x === null || x === undefined || x === '' ? 'vacía' : 'con texto'} en el bloque (fila ${i + 1}, columna ${j + 1}): todas tienen que ser números.`);
        throw new FormulaError('#VALUE!');
      }
      return x;
    }),
  );
}

/** A row or a column of numbers, and how to give a result back in the same shape. */
export function series(arg: Arg | undefined): { v: number[]; shape: (out: number[]) => number[][] } {
  const b = block(arg);
  if (b.length === 1) return { v: b[0], shape: (out) => [out] };
  if (b[0].length === 1) return { v: b.map((r) => r[0]), shape: (out) => out.map((x) => [x]) };
  calcNote('Los datos tienen que ser una sola fila o una sola columna. Para un bloque usá DERIVADA.PARCIAL.');
  throw new FormulaError('#VALUE!');
}

export function number(arg: Arg | undefined, fallback: number): number {
  if (!given(arg)) return fallback;
  const v = Array.isArray(arg!.value) ? (arg!.value as unknown[][])[0]?.[0] : arg!.value;
  if (v instanceof FormulaError) throw v;
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v);
  if (!Number.isFinite(n)) throw new FormulaError('#VALUE!');
  return n;
}

export function word(arg: Arg | undefined): string {
  if (!given(arg)) return '';
  const v = Array.isArray(arg!.value) ? (arg!.value as unknown[][])[0]?.[0] : arg!.value;
  return String(v).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

/** Every number in the argument, skipping empty and text cells (as PROMEDIO does); errors pass. */
export function numbersIn(arg: Arg | undefined): number[] {
  if (!arg) return [];
  const v = arg.value;
  const out: number[] = [];
  for (const x of (Array.isArray(v) ? (v as unknown[][]).flat() : [v])) {
    if (x instanceof FormulaError) throw x;
    if (typeof x === 'number') out.push(x);
  }
  return out;
}

/** The columns of a block, each with its numbers only. */
export function columnsIn(arg: Arg | undefined): number[][] {
  const v = arg?.value;
  if (!Array.isArray(v)) return [numbersIn(arg)];
  const rows = v as unknown[][];
  return rows[0].map((_, j) => numbersIn({ value: rows.map((r) => [r[j]]) }));
}

// How the formula engine hands arguments to the functions Cells adds, and reading them as
// Excel does: a number (TRUE → 1, "3" → 3), every value of a range, a range as a grid.
// Arguments arrive wrapped by the parser: { value, isArray, isRangeRef, isCellRef }.

import FormulaParser from 'fast-formula-parser';

export const { FormulaError } = FormulaParser;

export interface Arg {
  value: unknown;
  isRangeRef?: boolean;
  isArray?: boolean;
  omitted?: boolean;
}

export const isErr = (v: unknown) => v instanceof FormulaError;

export function flat(arg: Arg | undefined): unknown[] {
  if (!arg) return [];
  const v = arg.value;
  return Array.isArray(v) ? (v as unknown[][]).flat() : [v];
}

export function grid(arg: Arg): unknown[][] {
  const v = arg.value;
  return Array.isArray(v) ? (v as unknown[][]) : [[v]];
}

export function num(arg: Arg | undefined, fallback?: number): number {
  if (!arg || arg.omitted || arg.value === null || arg.value === undefined) {
    if (fallback !== undefined) return fallback;
    throw new FormulaError('#VALUE!');
  }
  const v = Array.isArray(arg.value) ? (arg.value as unknown[][])[0][0] : arg.value;
  if (isErr(v)) throw v;
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = Number(String(v).replace(',', '.'));
  if (String(v).trim() === '' || isNaN(n)) throw new FormulaError('#VALUE!');
  return n;
}

export const scalar = (arg: Arg | undefined) => (arg ? (Array.isArray(arg.value) ? (arg.value as unknown[][])[0][0] : arg.value) : undefined);

export const numbers = (args: Arg[]) => args.flatMap(flat).filter((v): v is number => typeof v === 'number');

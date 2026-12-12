import FormulaParser from 'fast-formula-parser';
import type { Value } from '../model/types';
import { isError } from '../model/types';

// Values between the formula engine (fast-formula-parser) and Cells: errors are FormulaError
// objects there and { error } here; a reference comes back wrapped with its value.

const { FormulaError } = FormulaParser;

export function fromEngine(v: unknown): Value {
  if (v instanceof FormulaError) return { error: (v as { error: string }).error };
  // Where a matrix can't spill, its top-left value stands for it.
  if (Array.isArray(v)) return fromEngine(Array.isArray(v[0]) ? v[0][0] : v[0]);
  if (v === undefined || v === null) return 0;
  // A formula that is just a reference (=M17) comes back as the reference with its value.
  if (typeof v === 'object' && 'value' in v) return fromEngine((v as { value: unknown }).value);
  if (typeof v === 'number') return Number.isFinite(v) ? v : { error: '#NUM!' };
  if (typeof v === 'string' || typeof v === 'boolean') return v;
  return { error: '#VALUE!' };
}

export function toEngine(v: Value): unknown {
  return isError(v) ? new FormulaError(v.error) : v;
}

import SSF from 'ssf';
import type { Cell, Value } from './types';
import { isError } from './types';

/**
 * What a cell holds, as the active cell's outline shows it (see components/ActiveOutline.tsx):
 * something typed (a number, a text, a date), something calculated (a formula, part of a spilled
 * matrix, data that comes from outside), nothing yet, an error, or a cell of a protected group.
 */
export type CellKind = 'num' | 'txt' | 'fx' | 'date' | 'empty' | 'err' | 'spill' | 'lock' | 'ext';

export const CELL_KINDS: { id: CellKind; label: string }[] = [
  { id: 'num', label: 'Número' },
  { id: 'txt', label: 'Texto' },
  { id: 'fx', label: 'Fórmula' },
  { id: 'date', label: 'Fecha' },
  { id: 'empty', label: 'Vacía' },
  { id: 'err', label: 'Error' },
  { id: 'spill', label: 'Parte de una matriz' },
  { id: 'lock', label: 'Protegida' },
  { id: 'ext', label: 'Dato externo' },
];

/** Formulas whose value comes from outside the workbook and updates by itself. */
const EXTERNAL = /\b(COTIZACION|ENLACE)\s*\(/i;

function isDateCode(code: string | undefined): boolean {
  if (!code) return false;
  try {
    return SSF.is_date(code);
  } catch {
    return false;
  }
}

/**
 * @param spilled the cell shows part of a matrix spilled from another cell (not its anchor)
 * @param locked  the cell belongs to a protected group that isn't open for editing
 */
export function cellKind(cell: Cell | undefined, v: Value, { spilled = false, locked = false } = {}): CellKind {
  if (isError(v)) return 'err';
  if (locked) return 'lock';
  if (spilled) return 'spill';
  const raw = cell?.raw ?? '';
  if (raw.startsWith('=')) return EXTERNAL.test(raw) ? 'ext' : 'fx';
  if (v === null || v === undefined || v === '') return 'empty';
  if (typeof v === 'number') return isDateCode(cell?.fmt?.numFmtCode) ? 'date' : 'num';
  return 'txt';
}

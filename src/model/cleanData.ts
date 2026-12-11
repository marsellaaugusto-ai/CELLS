// Limpiar datos, as Excel's Data tools: Quitar duplicados (keep the first of each repeated row)
// and Texto en columnas (split one column at a separator).
import { toKey, type Rect } from './address';
import { shiftFormula } from './shift';
import type { Cell, Sheet, Value } from './types';
import { isError } from './types';

/** How two cells compare: by what they show, without telling capitals apart (as Excel). */
const norm = (v: Value | undefined) =>
  v === null || v === undefined ? '' : isError(v) ? v.error : typeof v === 'string' ? v.trim().toLowerCase() : `${typeof v}:${v}`;

export interface Dedupe {
  /** The new cells of the block (it is cleared, then these are written). */
  cells: Record<string, Cell>;
  removed: number;
  kept: number;
}

/**
 * The block with its repeated rows taken out: rows are compared on the columns `cols` (all of the
 * block when empty); the first of each stays and the rest move up, formulas following their row.
 */
export function removeDuplicates(sheet: Sheet, values: Record<string, Value>, rect: Rect, cols: number[], header: boolean): Dedupe {
  const on = cols.length ? cols : Array.from({ length: rect.c1 - rect.c0 + 1 }, (_, i) => rect.c0 + i);
  const seen = new Set<string>();
  const keep: number[] = [];
  for (let r = rect.r0; r <= rect.r1; r++) {
    if (header && r === rect.r0) {
      keep.push(r);
      continue;
    }
    const id = JSON.stringify(on.map((c) => norm(values[toKey(r, c)] ?? sheet.cells[toKey(r, c)]?.raw)));
    if (seen.has(id)) continue;
    seen.add(id);
    keep.push(r);
  }
  const cells: Record<string, Cell> = {};
  keep.forEach((from, i) => {
    const to = rect.r0 + i;
    for (let c = rect.c0; c <= rect.c1; c++) {
      const cell = sheet.cells[toKey(from, c)];
      if (cell) cells[toKey(to, c)] = to === from ? cell : { ...cell, raw: shiftFormula(cell.raw, to - from, 0) };
    }
  });
  return { cells, removed: rect.r1 - rect.r0 + 1 - keep.length, kept: keep.length - (header ? 1 : 0) };
}

export interface Split {
  /** The texts to write from the column's top cell, as a paste. */
  rows: string[][];
  /** How many columns the split takes. */
  width: number;
  /** Cells to the right that hold something and would be written over. */
  covered: string[];
}

/** Texto en columnas: each cell of the first column of `rect` cut at `sep` (runs of it count as one when `merge`). */
export function splitColumn(sheet: Sheet, rect: Rect, sep: string, merge: boolean): Split {
  const rows: string[][] = [];
  if (!sep) return { rows, width: 0, covered: [] };
  const esc = sep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(merge ? `(?:${esc})+` : esc);
  for (let r = rect.r0; r <= rect.r1; r++) {
    const raw = sheet.cells[toKey(r, rect.c0)]?.raw ?? '';
    // A formula is left whole: what it writes is calculated, not typed.
    rows.push(raw.startsWith('=') ? [raw] : raw.split(re).map((s) => s.trim()));
  }
  const width = Math.max(1, ...rows.map((r) => r.length));
  const covered: string[] = [];
  for (let r = rect.r0; r <= rect.r1; r++)
    for (let c = rect.c0 + 1; c < rect.c0 + width; c++) if (sheet.cells[toKey(r, c)]?.raw) covered.push(toKey(r, c));
  return { rows, width, covered };
}

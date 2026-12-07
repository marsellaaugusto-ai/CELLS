import { parseKey, toKey, type Rect } from '../model/address';
import type { Sheet } from '../model/types';
import { relativeForm } from '../equations/audit';
import { parseFormula } from '../equations/parse';

// A "copied block" is a run of cells holding the same formula once references are read
// relative to each cell (the R1C1 form Excel uses). Copying =C2*D2 down a column gives
// =C3*D3, =C4*D4…: one formula, written once per row. That is what lets the notation write
// Total_i = Cantidad_i · Precio_i, with i running over the rows of the block.
//
// Index convention (as in matrix algebra): i counts rows, j counts columns.

export interface Block {
  rect: Rect;
  /** The formula changes row by row: it has an index i. */
  alongRows: boolean;
  /** The formula changes column by column: it has an index j. */
  alongCols: boolean;
}

/** How far a run is followed from the cell, each way. Enough for real sheets, cheap to check. */
const MAX_RUN = 2000;

/** Reads (and remembers) the relative form of each formula of a sheet. */
export function relativeForms(sheet: Sheet) {
  const cache = new Map<string, string | null>();
  return (key: string): string | null => {
    if (cache.has(key)) return cache.get(key)!;
    const raw = sheet.cells[key]?.raw;
    let form: string | null = null;
    if (raw && raw.length > 1 && raw.startsWith('=')) {
      try {
        form = relativeForm(parseFormula(raw), key);
      } catch {
        form = null;
      }
    }
    cache.set(key, form);
    return form;
  };
}

/** How far the same form runs from (r, c), stepping by (dr, dc). */
function run(formAt: (key: string) => string | null, form: string, r: number, c: number, dr: number, dc: number): number {
  let n = 0;
  while (n < MAX_RUN) {
    const rr = r + dr * (n + 1), cc = c + dc * (n + 1);
    if (rr < 0 || cc < 0 || formAt(toKey(rr, cc)) !== form) break;
    n++;
  }
  return n;
}

/** The copied block a formula cell belongs to, or null if its formula is written only once. */
export function copiedBlock(sheet: Sheet, key: string, formAt = relativeForms(sheet)): Block | null {
  const form = formAt(key);
  if (!form) return null;
  const { r, c } = parseKey(key);
  const rows = { r0: r - run(formAt, form, r, c, -1, 0), r1: r + run(formAt, form, r, c, 1, 0) };
  const cols = { c0: c - run(formAt, form, r, c, 0, -1), c1: c + run(formAt, form, r, c, 0, 1) };
  const tall = rows.r1 > rows.r0, wide = cols.c1 > cols.c0;
  if (!tall && !wide) return null;

  // Both ways: a 2D block (a field, like the temperatures of a wall) only if the whole
  // rectangle shares the form. Otherwise keep the longer direction.
  if (tall && wide) {
    const rect = { ...rows, ...cols };
    let full = true;
    for (let rr = rect.r0; rr <= rect.r1 && full; rr++)
      for (let cc = rect.c0; cc <= rect.c1 && full; cc++) full = formAt(toKey(rr, cc)) === form;
    if (full) return { rect, alongRows: true, alongCols: true };
    return rows.r1 - rows.r0 >= cols.c1 - cols.c0
      ? { rect: { ...rows, c0: c, c1: c }, alongRows: true, alongCols: false }
      : { rect: { r0: r, r1: r, ...cols }, alongRows: false, alongCols: true };
  }
  return tall
    ? { rect: { ...rows, c0: c, c1: c }, alongRows: true, alongCols: false }
    : { rect: { r0: r, r1: r, ...cols }, alongRows: false, alongCols: true };
}

/** How many cells a block holds. */
export const blockSize = (b: Block) => (b.rect.r1 - b.rect.r0 + 1) * (b.rect.c1 - b.rect.c0 + 1);

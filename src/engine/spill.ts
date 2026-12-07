import { parseKey, toKey } from '../model/address';
import type { Value } from '../model/types';
import { maxOf } from '../model/extremes';

// Dynamic arrays, as in Excel 365: a formula that returns a matrix (MINVERSA, MMULT,
// TRANSPONER, =A1:B3*2…) writes it into the cells to its right and below. That is the
// "spill". The formula lives only in the top-left cell (the anchor); the other cells are
// empty and just show the matrix. If one of them has something written, the anchor shows
// #SPILL! and nothing spills.

/** The size of a spilled matrix, from its anchor. */
export interface SpillArea {
  rows: number;
  cols: number;
}

/** Spilled matrices per sheet: sheetId → anchor key ("B4") → its size. */
export type Spills = Record<string, Record<string, SpillArea>>;

/** Larger matrices are refused (#SPILL!), so a typo like =A:A*2 can't freeze the page. */
export const MAX_SPILL_CELLS = 10_000;

/** Every key a spill covers, the anchor first. */
export function spillKeys(anchor: string, area: SpillArea): string[] {
  const { r, c } = parseKey(anchor);
  const out: string[] = [];
  for (let i = 0; i < area.rows; i++) for (let j = 0; j < area.cols; j++) out.push(toKey(r + i, c + j));
  return out;
}

/** The rectangle a spill covers. */
export function spillRect(anchor: string, area: SpillArea) {
  const { r, c } = parseKey(anchor);
  return { r0: r, c0: c, r1: r + area.rows - 1, c1: c + area.cols - 1 };
}

/** Whether a spill reaches into the rectangle r0..r1 × c0..c1. */
export function spillTouches(anchor: string, area: SpillArea, r0: number, c0: number, r1: number, c1: number): boolean {
  const { r, c } = parseKey(anchor);
  return r <= r1 && r + area.rows - 1 >= r0 && c <= c1 && c + area.cols - 1 >= c0;
}

/** Each cell a spill covers (anchor excluded) → its anchor, for one sheet. */
export function spillTargets(bySheet: Record<string, SpillArea> | undefined): Map<string, string> {
  const out = new Map<string, string>();
  for (const [anchor, area] of Object.entries(bySheet ?? {})) for (const key of spillKeys(anchor, area).slice(1)) out.set(key, anchor);
  return out;
}

export function sameSpills(a: Spills, b: Spills): boolean {
  const flat = (s: Spills) =>
    Object.entries(s)
      .flatMap(([sheet, m]) => Object.entries(m).map(([k, v]) => `${sheet}!${k}:${v.rows}x${v.cols}`))
      .sort()
      .join('|');
  return flat(a) === flat(b);
}

/** A matrix as rows of values: a 1×1 result is not a matrix. Null when it isn't one. */
export function asMatrix(v: unknown, convert: (x: unknown) => Value): Value[][] | null {
  if (!Array.isArray(v) || v.length === 0) return null;
  const rows = (Array.isArray(v[0]) ? v : [v]) as unknown[][];
  const cols = maxOf(rows.map((r) => (Array.isArray(r) ? r.length : 0)));
  if (cols === 0 || (rows.length === 1 && cols === 1)) return null;
  return rows.map((r) => Array.from({ length: cols }, (_, j) => (Array.isArray(r) && j < r.length ? convert(r[j]) : { error: '#N/A' })));
}

// Autosuma, as Excel's Σ button: a SUM of the numbers next to the selection.
import { toKey, type Rect } from './address';
import type { Sheet, Value } from './types';
import { rectLabel } from './address';

const isNum = (v: Value | undefined) => typeof v === 'number';

/**
 * The formulas to write. On one empty cell: the numbers right above it (or, when there are none,
 * right to its left). On a block: the sum of each column goes in the row under it.
 */
export function autoSum(sheet: Sheet, values: Record<string, Value>, rect: Rect): { key: string; raw: string; range?: Rect }[] {
  const at = (r: number, c: number) => values[toKey(r, c)];
  if (rect.r0 === rect.r1 && rect.c0 === rect.c1) {
    const { r0: r, c0: c } = rect;
    let top = r;
    while (top > 0 && isNum(at(top - 1, c))) top--;
    if (top < r) {
      const range = { r0: top, c0: c, r1: r - 1, c1: c };
      return [{ key: toKey(r, c), raw: `=SUM(${rectLabel(range)})`, range }];
    }
    let left = c;
    while (left > 0 && isNum(at(r, left - 1))) left--;
    if (left < c) {
      const range = { r0: r, c0: left, r1: r, c1: c - 1 };
      return [{ key: toKey(r, c), raw: `=SUM(${rectLabel(range)})`, range }];
    }
    return [{ key: toKey(r, c), raw: '=SUM()' }];
  }
  // A block: totals under each column that holds numbers (in its last row when that row is empty).
  const lastEmpty = Array.from({ length: rect.c1 - rect.c0 + 1 }, (_, j) => at(rect.r1, rect.c0 + j)).every((v) => v === null || v === undefined || v === '');
  const row = lastEmpty && rect.r1 > rect.r0 ? rect.r1 : rect.r1 + 1;
  const out: { key: string; raw: string }[] = [];
  for (let c = rect.c0; c <= rect.c1; c++) {
    let any = false;
    for (let r = rect.r0; r < row; r++) any ||= isNum(at(r, c));
    if (any && !sheet.cells[toKey(row, c)]?.raw) out.push({ key: toKey(row, c), raw: `=SUM(${rectLabel({ r0: rect.r0, c0: c, r1: row - 1, c1: c })})` });
  }
  return out;
}

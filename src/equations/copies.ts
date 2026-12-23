// A value copied down a column (or along a row): =O5 under O5, =O6 under that, and so on. In a
// diagram it is one datum with the value of its origin, not a chain of formulas that copy.
// Pure: no DOM.

import { parseKey, toKey } from '../model/address';
import type { Sheet } from '../model/types';

/** The cell a formula copies, when it is just its neighbour above or to the left (=C4, =+C4). */
export function copiedNeighbour(raw: string | undefined, key: string): string | null {
  const m = raw ? /^=\+?\$?([A-Z]+)\$?(\d+)$/i.exec(raw.trim()) : null;
  if (!m) return null;
  const { r, c } = parseKey(key);
  const from = `${m[1].toUpperCase()}${m[2]}`;
  const p = parseKey(from);
  return (p.c === c && p.r === r - 1) || (p.r === r && p.c === c - 1) ? from : null;
}

/** Where a copied value comes from, and how many cells of the run hold it (the origin too). */
export function copyOrigin(sheet: Sheet, key: string): { origin: string; count: number } | null {
  let at = copiedNeighbour(sheet.cells[key]?.raw, key);
  if (!at) return null;
  let origin = at;
  for (let guard = 0; at && guard < 10000; guard++) {
    origin = at;
    at = copiedNeighbour(sheet.cells[at]?.raw, at);
  }
  // The run: from the origin on, the cells that copy the previous one.
  const o = parseKey(origin), k = parseKey(key);
  const down = k.c === o.c;
  let count = 1;
  for (let i = 1; i < 100000; i++) {
    const next = down ? toKey(o.r + i, o.c) : toKey(o.r, o.c + i);
    if (!copiedNeighbour(sheet.cells[next]?.raw, next)) break;
    count++;
  }
  return { origin, count };
}

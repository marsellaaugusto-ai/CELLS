// The small badges that a mouse selection shows while it is being used (see SelBadge.tsx):
//   • the quick sum under a block of numbers;
//   • while dragging the fill handle: how many rows or columns it adds and what it will write;
//   • while dragging the block's border: where it lands and whether it covers cells with data.
// Each returns the badge's text, worked out from the sheet; the grid only places it.

import { rectLabel, toKey, type Rect } from '../model/address';
import { coveredCells } from '../model/moveBlock';
import type { Sheet } from '../model/types';
import { seriesOf } from '../state/fill';
import { shownNumber } from '../engine/exact';

const fmt = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });

export interface QuickSum {
  sum: number;
  avg: number;
  /** Cells holding a number. */
  nums: number;
  /** Cells holding anything. */
  count: number;
}

/** «Σ 22.948 · x̄ 5.737 · 4 de 5»: the last part only when some of the cells aren't numbers. */
export function sumBadge(s: QuickSum): string {
  const f = (x: number) => shownNumber(x, (y) => fmt.format(y));
  const parts = [`Σ ${f(s.sum)}`, `x̄ ${f(s.avg)}`];
  if (s.count > s.nums) parts.push(`${s.nums} de ${s.count}`);
  return parts.join(' · ');
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** «+3 filas · serie 1.800, 2.100…», «+2 columnas · copia», or null while nothing is added yet. */
export function fillBadge(sheet: Sheet, src: Rect, dest: Rect): string | null {
  const vertical = dest.r0 !== src.r0 || dest.r1 !== src.r1;
  const added = vertical ? dest.r1 - dest.r0 - (src.r1 - src.r0) : dest.c1 - dest.c0 - (src.c1 - src.c0);
  if (added <= 0) return null;
  const head = `+${vertical ? plural(added, 'fila', 'filas') : plural(added, 'columna', 'columnas')}`;
  // What the first line of the fill writes: a series, formulas moved to each place, or copies.
  const raw = (r: number, c: number) => sheet.cells[toKey(r, c)]?.raw ?? '';
  const line = vertical
    ? Array.from({ length: src.r1 - src.r0 + 1 }, (_, i) => raw(src.r0 + i, src.c0))
    : Array.from({ length: src.c1 - src.c0 + 1 }, (_, i) => raw(src.r0, src.c0 + i));
  if (line.some((t) => t.startsWith('='))) return `${head} · fórmulas ajustadas`;
  const series = seriesOf(line);
  if (!series) return `${head} · copia`;
  // The first two new cells of that line (after the block, or before it when the fill goes up or left).
  const forward = vertical ? dest.r1 > src.r1 : dest.c1 > src.c1;
  const steps = forward ? [line.length, line.length + 1] : [-1, -2];
  const show = (t: string) => (t.trim() !== '' && Number.isFinite(Number(t)) ? fmt.format(Number(t)) : t);
  return `${head} · serie ${steps.slice(0, added).map((i) => show(series(i))).join(', ')}${added > 2 ? '…' : ''}`;
}

/** «→ C4:D5», and «· pisa 4 celdas» (with `warn`) when it would write over cells with data. */
export function moveBadge(sheet: Sheet, src: Rect, dest: Rect): { text: string; warn: boolean } | null {
  if (dest.r0 === src.r0 && dest.c0 === src.c0) return null;
  const covered = coveredCells(sheet, { sheetId: '', src, to: { r: dest.r0, c: dest.c0 } }).length;
  const at = `→ ${rectLabel(dest)}`;
  return covered ? { text: `${at} · pisa ${plural(covered, 'celda', 'celdas')}`, warn: true } : { text: at, warn: false };
}

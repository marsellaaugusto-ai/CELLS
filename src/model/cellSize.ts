// The size of a block of cells (right click → Tamaño de las celdas): the width of its columns and
// the height of its rows, in pixels at 100 %. Square cells (as wide as they are tall) suit
// simulations: cellular automata, heat maps, a grid of points, a board.

import { colName, type Rect } from './address';
import type { Sheet, SheetLayout } from './types';

export const CELL_MIN = 8;
export const CELL_MAX = 600;
/** Rows past this many keep their height (a whole column chosen in a huge sheet). */
const MAX_ROWS = 20000;

export interface SizePreset {
  label: string;
  w: number;
  h: number;
}

/** Square cells, from a pixel grid to a board. */
export const SQUARE_PRESETS: SizePreset[] = [8, 12, 16, 20, 28, 40, 60].map((s) => ({ label: `${s}`, w: s, h: s }));

/** The usual rectangles: the sheet's normal cell and a few variations of it. */
export const RECT_PRESETS: SizePreset[] = [
  { label: 'Normal', w: 112, h: 28 },
  { label: 'Angosta', w: 64, h: 28 },
  { label: 'Ancha', w: 180, h: 28 },
  { label: 'Alta', w: 112, h: 48 },
];

export const clampSize = (px: number) => Math.round(Math.min(CELL_MAX, Math.max(CELL_MIN, Number.isFinite(px) ? px : CELL_MIN)));

/** The width and height the block's first column and row have now (`base` for those never changed). */
export function sizeOf(sheet: Sheet, rect: Rect, base: { w: number; h: number }): { w: number; h: number } {
  return { w: sheet.layout?.colWidths?.[rect.c0] ?? base.w, h: sheet.layout?.rowHeights?.[rect.r0] ?? base.h };
}

/** The columns and rows the block covers, in words: «el ancho de las columnas B a F y el alto de las filas 2 a 10». */
export function sizeScope(rect: Rect): string {
  const cols = rect.c0 === rect.c1 ? `la columna ${colName(rect.c0)}` : `las columnas ${colName(rect.c0)} a ${colName(rect.c1)}`;
  const rows = rect.r0 === rect.r1 ? `la fila ${rect.r0 + 1}` : `las filas ${rect.r0 + 1} a ${rect.r1 + 1}`;
  return `el ancho de ${cols} y el alto de ${rows}`;
}

/**
 * The layout change that gives every column of `rect` the width `w` and every row the height `h`
 * (null: back to the normal size). One change, so one Ctrl+Z undoes it.
 */
export function sizePatch(sheet: Sheet, rect: Rect, w: number | null, h: number | null): Partial<SheetLayout> {
  const cols: Record<string, number> = { ...sheet.layout?.colWidths };
  const rows: Record<string, number> = { ...sheet.layout?.rowHeights };
  for (let c = rect.c0; c <= rect.c1; c++) {
    if (w === null) delete cols[c];
    else cols[c] = clampSize(w);
  }
  for (let r = rect.r0; r <= Math.min(rect.r1, rect.r0 + MAX_ROWS - 1); r++) {
    if (h === null) delete rows[r];
    else rows[r] = clampSize(h);
  }
  return { colWidths: cols, rowHeights: rows };
}

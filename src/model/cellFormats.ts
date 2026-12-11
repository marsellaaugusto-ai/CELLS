// Format-only edits on a block of cells, as Excel's Borders menu, Clear Formats and the
// Format Painter do. They return the new cells of the sheet and never touch values.
import { rectKeys, toKey, type Rect } from './address';
import type { BorderSide, Cell, CellFormat, Sheet } from './types';

export type BorderKind = 'all' | 'outer' | 'inner' | 'top' | 'bottom' | 'left' | 'right' | 'none';
type Side = 'top' | 'right' | 'bottom' | 'left';
type Cells = Sheet['cells'];

const clean = (fmt: CellFormat): CellFormat | undefined => {
  const out = { ...fmt };
  for (const k of Object.keys(out) as (keyof CellFormat)[]) if (out[k] === undefined) delete out[k];
  return Object.keys(out).length ? out : undefined;
};

/** Puts `fmt` on a cell, dropping the cell when it ends up empty. */
function withFmt(cells: Cells, key: string, fmt: CellFormat | undefined): Cells {
  const prev: Cell | undefined = cells[key];
  const next = { ...cells };
  const cell: Cell = { ...(prev ?? { raw: '' }), fmt };
  if (!fmt) delete cell.fmt;
  if (!cell.raw && Object.keys(cell).every((k) => k === 'raw')) delete next[key];
  else next[key] = cell;
  return next;
}

/** Which sides of the cell (r, c) the kind of border draws, inside `rect`. */
export function sidesFor(kind: BorderKind, rect: Rect, r: number, c: number): Side[] {
  const edge = { top: r === rect.r0, bottom: r === rect.r1, left: c === rect.c0, right: c === rect.c1 };
  const all: Side[] = ['top', 'right', 'bottom', 'left'];
  switch (kind) {
    case 'all':
    case 'none':
      return all;
    case 'outer':
      return all.filter((s) => edge[s]);
    case 'inner':
      return all.filter((s) => !edge[s]);
    default:
      return edge[kind] ? [kind] : [];
  }
}

/** Draws (or with 'none' takes off) the borders of a block. */
export function applyBorders(cells: Cells, rect: Rect, kind: BorderKind, side: BorderSide = { style: 'thin' }): Cells {
  let out = cells;
  for (let r = rect.r0; r <= rect.r1; r++)
    for (let c = rect.c0; c <= rect.c1; c++) {
      const sides = sidesFor(kind, rect, r, c);
      if (!sides.length) continue;
      const key = toKey(r, c);
      const fmt = out[key]?.fmt ?? {};
      const border = { ...fmt.border };
      for (const s of sides) {
        if (kind === 'none') delete border[s];
        else border[s] = side;
      }
      out = withFmt(out, key, clean({ ...fmt, border: Object.keys(border).length ? border : undefined }));
    }
  return out;
}

/** Takes every format off the block and keeps the values. */
export function clearFormats(cells: Cells, rect: Rect): Cells {
  let out = cells;
  for (const key of rectKeys(rect)) if (out[key]?.fmt) out = withFmt(out, key, undefined);
  return out;
}

/** Copies the formats of `src` onto `dest`, repeating the pattern when `dest` is bigger (Format Painter). */
export function copyFormats(from: Cells, src: Rect, cells: Cells, dest: Rect): Cells {
  const h = src.r1 - src.r0 + 1, w = src.c1 - src.c0 + 1;
  // A single cell clicked with the painter takes the whole source block.
  const to = dest.r0 === dest.r1 && dest.c0 === dest.c1 ? { r0: dest.r0, c0: dest.c0, r1: dest.r0 + h - 1, c1: dest.c0 + w - 1 } : dest;
  let out = cells;
  for (let r = to.r0; r <= to.r1; r++)
    for (let c = to.c0; c <= to.c1; c++) {
      const fmt = from[toKey(src.r0 + ((r - to.r0) % h), src.c0 + ((c - to.c0) % w))]?.fmt;
      out = withFmt(out, toKey(r, c), fmt ? { ...fmt } : undefined);
    }
  return out;
}

// The selection, as in Excel and Google Sheets: a block from `anchor` (where it started) to
// `focus` (the corner that moves with Shift + arrows or a drag), and the active cell inside it,
// which is where typing goes and what the formula bar shows. The active cell is the anchor
// unless Tab or Enter moved it through the block (data entry in a selected block).

import { colName, rectLabel, rectOf, type Pos, type Rect } from '../model/address';

export interface Selection {
  anchor: Pos;
  focus: Pos;
  /** The active cell when it isn't the anchor (moved by Tab / Enter inside the block). */
  active?: Pos;
  /** Other blocks kept with Ctrl + click (Excel's multiple selection); the block above is the current one. */
  more?: Rect[];
}

export const activeOf = (s: Selection): Pos => s.active ?? s.anchor;

/** Every block selected: the extra ones (Ctrl + click) and the current one, last. */
export const blocksOf = (s: Selection): Rect[] => [...(s.more ?? []), rectOf(s.anchor, s.focus)];

/** Ctrl + click on `p`: the current block is kept and a new one starts at `p`. */
export const addBlock = (s: Selection, p: Pos): Selection => ({ anchor: p, focus: p, more: [...(s.more ?? []), rectOf(s.anchor, s.focus)] });

export type Step = 'down' | 'up' | 'right' | 'left';

/**
 * Tab / Enter (and with Shift, backwards) inside a selected block: the active cell moves on and
 * wraps, down a column then to the next one for Enter, along a row then to the next one for Tab.
 * Null when the selection is a single cell (then the move leaves it, as usual).
 */
export function stepInBlock(sel: Selection, step: Step): Selection | null {
  const b = rectOf(sel.anchor, sel.focus);
  if (b.r0 === b.r1 && b.c0 === b.c1) return null;
  let { r, c } = activeOf(sel);
  const rows = b.r1 - b.r0 + 1, cols = b.c1 - b.c0 + 1;
  // Position along the walk: column by column for Enter, row by row for Tab.
  const vertical = step === 'down' || step === 'up';
  const dir = step === 'down' || step === 'right' ? 1 : -1;
  let i = vertical ? (c - b.c0) * rows + (r - b.r0) : (r - b.r0) * cols + (c - b.c0);
  i = (i + dir + rows * cols) % (rows * cols);
  if (vertical) {
    c = b.c0 + Math.floor(i / rows);
    r = b.r0 + (i % rows);
  } else {
    r = b.r0 + Math.floor(i / cols);
    c = b.c0 + (i % cols);
  }
  return { ...sel, active: { r, c } };
}

const sameRect = (a: Rect, b: Rect) => a.r0 === b.r0 && a.c0 === b.c0 && a.r1 === b.r1 && a.c1 === b.c1;
const inside = (x: Rect, r: number, c: number) => r >= x.r0 && r <= x.r1 && c >= x.c0 && c <= x.c1;

/** The selection made of these blocks, the last one current (its first cell active). */
export function fromBlocks(blocks: Rect[]): Selection {
  const last = blocks[blocks.length - 1];
  return { anchor: { r: last.r0, c: last.c0 }, focus: { r: last.r1, c: last.c1 }, ...(blocks.length > 1 ? { more: blocks.slice(0, -1) } : {}) };
}

/** A block without one cell: up to four blocks around it (above, below, left, right). */
function without(x: Rect, r: number, c: number): Rect[] {
  if (!inside(x, r, c)) return [x];
  const out: Rect[] = [];
  if (r > x.r0) out.push({ ...x, r1: r - 1 });
  if (c > x.c0) out.push({ r0: r, c0: x.c0, r1: r, c1: c - 1 });
  if (c < x.c1) out.push({ r0: r, c0: c + 1, r1: r, c1: x.c1 });
  if (r < x.r1) out.push({ ...x, r0: r + 1 });
  return out;
}

export const isSelected = (s: Selection, p: Pos) => blocksOf(s).some((x) => inside(x, p.r, p.c));

/**
 * Ctrl + click on a cell that is already selected takes it out (as in Excel 365): the blocks
 * holding it are split around it. When nothing would be left, the cell stays selected alone.
 */
export function removeCell(s: Selection, p: Pos): Selection {
  const left = blocksOf(s).flatMap((x) => without(x, p.r, p.c));
  return left.length ? fromBlocks(left) : { anchor: p, focus: p };
}

/** Ctrl + click on a row number or column letter: those whole lines become one more block. */
export function addLines(s: Selection, line: Rect): Selection {
  const kept = blocksOf(s).filter((x) => !sameRect(x, line));
  return { anchor: { r: line.r0, c: line.c0 }, focus: { r: line.r1, c: line.c1 }, ...(kept.length ? { more: kept } : {}) };
}

/** "B2:D5", "A1, C1:E3"; whole columns as "C:E" and whole rows as "3:5" (as in Excel). */
export function selectionLabel(s: Selection, rows: number, cols: number): string {
  return blocksOf(s)
    .map((x) => {
      const allRows = x.r0 === 0 && x.r1 >= rows - 1;
      const allCols = x.c0 === 0 && x.c1 >= cols - 1;
      if (allRows && allCols) return 'Todo';
      if (allRows) return `${colName(x.c0)}:${colName(x.c1)}`;
      if (allCols) return `${x.r0 + 1}:${x.r1 + 1}`;
      return rectLabel(x);
    })
    .join(', ');
}

const colOf = (letters: string) => [...letters.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

/**
 * What is typed in the name box: cells and ranges ("B2", "b2:d10", "$A$1"), whole columns ("C",
 * "C:E") and rows ("3", "3:5"), several separated by commas or semicolons. Null when a part
 * can't be read or falls outside the sheet.
 */
export function parseSelection(text: string, rows: number, cols: number): Rect[] | null {
  const parts = text.split(/[;,]/).map((t) => t.replace(/\$/g, '').trim()).filter(Boolean);
  if (!parts.length) return null;
  const out: Rect[] = [];
  for (const part of parts) {
    let m: RegExpExecArray | null;
    let x: Rect | null = null;
    if ((m = /^([A-Za-z]{1,3})(\d+)(?::([A-Za-z]{1,3})(\d+))?$/.exec(part))) {
      const r0 = +m[2] - 1, c0 = colOf(m[1]);
      const r1 = m[3] ? +m[4] - 1 : r0, c1 = m[3] ? colOf(m[3]) : c0;
      x = { r0: Math.min(r0, r1), c0: Math.min(c0, c1), r1: Math.max(r0, r1), c1: Math.max(c0, c1) };
    } else if ((m = /^([A-Za-z]{1,3}):([A-Za-z]{1,3})$/.exec(part) ?? /^([A-Za-z])$/.exec(part))) {
      // "C:E", or one letter alone ("C"); a longer word is a name, not columns.
      const a = colOf(m[1]), b = m[2] ? colOf(m[2]) : a;
      x = { r0: 0, r1: rows - 1, c0: Math.min(a, b), c1: Math.max(a, b) };
    } else if ((m = /^(\d+)(?::(\d+))?$/.exec(part))) {
      const a = +m[1] - 1, b = m[2] ? +m[2] - 1 : a;
      x = { c0: 0, c1: cols - 1, r0: Math.min(a, b), r1: Math.max(a, b) };
    }
    if (!x || x.r0 < 0 || x.c0 < 0 || x.r1 >= rows || x.c1 >= cols) return null;
    out.push(x);
  }
  return out;
}

/** Ctrl + . : the active cell goes to the block's next corner, clockwise (as in Excel). */
export function nextCorner(s: Selection): Selection {
  const b = rectOf(s.anchor, s.focus);
  const corners: Pos[] = [{ r: b.r0, c: b.c0 }, { r: b.r0, c: b.c1 }, { r: b.r1, c: b.c1 }, { r: b.r1, c: b.c0 }];
  const a = activeOf(s);
  const i = corners.findIndex((p) => p.r === a.r && p.c === a.c);
  const next = corners[(i + 1) % 4];
  // The corner becomes the anchor, so Shift + arrows now grow the block from the opposite side.
  const far = corners[(corners.indexOf(next) + 2) % 4];
  return { anchor: next, focus: far, ...(s.more ? { more: s.more } : {}) };
}

// The selection, as in Excel and Google Sheets: a block from `anchor` (where it started) to
// `focus` (the corner that moves with Shift + arrows or a drag), and the active cell inside it,
// which is where typing goes and what the formula bar shows. The active cell is the anchor
// unless Tab or Enter moved it through the block (data entry in a selected block).

import { rectOf, type Pos, type Rect } from '../model/address';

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

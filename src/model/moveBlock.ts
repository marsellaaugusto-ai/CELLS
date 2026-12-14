// Moving a block of cells, as dragging its border does in Excel: the cells go with their formats,
// their formulas are kept as written, and every formula in the book that pointed at a moved cell
// (or at a range all inside the block) now points at its new place. So do charts, canvases, names,
// merges, groups, exercise answers and the variable dictionary inside the block.

import { parseKey, toKey, type Rect } from './address';
import { rewriteDeep, rewriteRefs, type Ref, type RefMap } from './structure';
import { SHEET_LIMITS, type Sheet, type Workbook } from './types';
import { rewriteConditional } from './condStructure';

export interface BlockMove {
  sheetId: string;
  /** The block that moves. */
  src: Rect;
  /** Where its top-left cell goes. */
  to: { r: number; c: number };
}

/** Where the block lands, or null when part of it would fall off the sheet. */
export function landing(mv: BlockMove): Rect | null {
  const dr = mv.to.r - mv.src.r0, dc = mv.to.c - mv.src.c0;
  const dest = { r0: mv.src.r0 + dr, c0: mv.src.c0 + dc, r1: mv.src.r1 + dr, c1: mv.src.c1 + dc };
  if (dest.r0 < 0 || dest.c0 < 0 || dest.r1 >= SHEET_LIMITS.rows || dest.c1 >= SHEET_LIMITS.cols) return null;
  return dest;
}

const inRect = (r: number, c: number, x: Rect) => r >= x.r0 && r <= x.r1 && c >= x.c0 && c <= x.c1;
const rectInside = (a: Rect, x: Rect) => a.r0 >= x.r0 && a.r1 <= x.r1 && a.c0 >= x.c0 && a.c1 <= x.c1;
const shiftRect = (a: Rect, dr: number, dc: number): Rect => ({ r0: a.r0 + dr, c0: a.c0 + dc, r1: a.r1 + dr, c1: a.c1 + dc });

/** Cells (outside the block too) that the moved block would cover, other than its own. */
export function coveredCells(sheet: Sheet, mv: BlockMove): string[] {
  const dest = landing(mv);
  if (!dest) return [];
  return Object.entries(sheet.cells)
    .filter(([key, cell]) => {
      const { r, c } = parseKey(key);
      return inRect(r, c, dest) && !inRect(r, c, mv.src) && cell.raw !== '';
    })
    .map(([key]) => key);
}

export function moveBlock(wb: Workbook, mv: BlockMove): Workbook {
  const target = wb.sheets.find((s) => s.id === mv.sheetId);
  const dest = landing(mv);
  const dr = mv.to.r - mv.src.r0, dc = mv.to.c - mv.src.c0;
  if (!target || !dest || (dr === 0 && dc === 0)) return wb;
  const { src } = mv;
  const name = target.name;

  const shift = (a: Ref): Ref => ({ ...a, r: a.r + dr, c: a.c + dc });
  const map: RefMap = {
    cell: (a) => (inRect(a.r, a.c, src) ? shift(a) : a),
    range: (a, b) => {
      const box = { r0: Math.min(a.r, b.r), c0: Math.min(a.c, b.c), r1: Math.max(a.r, b.r), c1: Math.max(a.c, b.c) };
      return rectInside(box, src) ? [shift(a), shift(b)] : [a, b];
    },
  };
  const fix = (own: string) => (f: string) => rewriteRefs(f, own, name, map);

  const sheets = wb.sheets.map((s): Sheet => {
    const own = fix(s.name);
    const rewritten: Sheet['cells'] = {};
    for (const [key, cell] of Object.entries(s.cells)) {
      const raw = cell.raw.startsWith('=') ? own(cell.raw) : cell.raw;
      rewritten[key] = raw === cell.raw ? cell : { ...cell, raw };
    }
    const layout = s.layout && {
      ...s.layout,
      ...(s.layout.charts ? { charts: rewriteDeep(s.layout.charts, own) } : {}),
      ...(s.layout.canvases ? { canvases: rewriteDeep(s.layout.canvases, own) } : {}),
      ...(s.layout.views3d ? { views3d: rewriteDeep(s.layout.views3d, own) } : {}),
      ...(s.layout.sparklines ? { sparklines: rewriteDeep(s.layout.sparklines, own) } : {}),
      // Conditional formatting: its formulas follow, and the rules of the block go with it.
      ...(s.layout.conditional ? { conditional: rewriteConditional(s.layout.conditional, own, s.id === mv.sheetId ? { from: src, dr, dc } : undefined) } : {}),
    };
    if (s.id !== mv.sheetId) return { ...s, cells: rewritten, ...(layout ? { layout } : {}) };

    // The block itself: lifted out, then set down over whatever was there.
    const cells: Sheet['cells'] = {};
    const lifted: Sheet['cells'] = {};
    for (const [key, cell] of Object.entries(rewritten)) {
      const { r, c } = parseKey(key);
      if (inRect(r, c, src)) lifted[toKey(r + dr, c + dc)] = cell;
      else if (!inRect(r, c, dest)) cells[key] = cell;
    }
    Object.assign(cells, lifted);

    const L = layout ?? {};
    const moved = <T extends { rect: Rect }>(xs: T[] | undefined) => xs?.map((x) => (rectInside(x.rect, src) ? { ...x, rect: shiftRect(x.rect, dr, dc) } : x));
    const nextLayout = {
      ...L,
      ...(L.merges ? { merges: L.merges.map((m) => (rectInside(m, src) ? shiftRect(m, dr, dc) : m)) } : {}),
      ...(L.groups ? { groups: moved(L.groups) } : {}),
    };
    const next: Sheet = { ...s, cells, ...(s.layout ? { layout: nextLayout } : {}) };
    if (s.exercise) {
      const answers: typeof s.exercise.answers = {};
      for (const [key, a] of Object.entries(s.exercise.answers)) {
        const { r, c } = parseKey(key);
        const k = inRect(r, c, src) ? toKey(r + dr, c + dc) : key;
        answers[k] = { ...a, solution: a.solution.startsWith('=') ? own(a.solution) : a.solution };
      }
      next.exercise = { ...s.exercise, answers };
    }
    return next;
  });

  const names = wb.names && Object.fromEntries(Object.entries(wb.names).map(([k, ref]) => [k, rewriteRefs(`=${ref}`, name, name, map).slice(1)]));
  const vars = wb.vars && Object.fromEntries(
    Object.entries(wb.vars).map(([id, v]) => {
      const [sid, where] = id.split('!');
      if (sid !== mv.sheetId || where.startsWith('col:') || where.startsWith('row:')) return [id, v];
      if (where.startsWith('blk:')) {
        const [a, b] = where.slice(4).split(':').map(parseKey);
        const box = { r0: a.r, c0: a.c, r1: b.r, c1: b.c };
        if (!rectInside(box, src)) return [id, v];
        const n = shiftRect(box, dr, dc);
        return [`${sid}!blk:${toKey(n.r0, n.c0)}:${toKey(n.r1, n.c1)}`, v];
      }
      const { r, c } = parseKey(where);
      return [inRect(r, c, src) ? `${sid}!${toKey(r + dr, c + dc)}` : id, v];
    }),
  );
  return { ...wb, sheets, ...(names ? { names } : {}), ...(vars ? { vars } : {}) };
}

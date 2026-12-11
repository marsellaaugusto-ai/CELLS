// Groups: blocks of cells protected from accidental changes. A group still calculates as always
// (its cells read data, work and give their values); only editing it directly is held back. To
// change it, the group is opened ("Editar grupo", with a double click on it), edited, and closed.
// Which changes an edit makes to which cells is worked out here, so every way of changing the
// sheet (typing, pasting, filling, clearing, sorting, formatting...) is held back the same way.

import { inRect, parseKey, rectLabel, type Rect } from './address';
import type { Workbook } from './types';
import type { Edit } from '../state/workbook';
import { SHEET_LIMITS } from './types';

export interface CellGroup {
  id: string;
  name: string;
  rect: Rect;
}

/** The group a cell belongs to, if any. */
export function groupAt(groups: CellGroup[] | undefined, r: number, c: number): CellGroup | undefined {
  return groups?.find((g) => inRect(g.rect, r, c));
}

const overlaps = (a: Rect, b: Rect) => a.r0 <= b.r1 && b.r0 <= a.r1 && a.c0 <= b.c1 && b.c0 <= a.c1;

/** The cells an edit writes or changes the format of, by sheet; 'sheet' for a whole sheet (deleting it). */
export function touched(edit: Edit): { sheetId: string; rect: Rect | 'sheet'; insertAt?: { axis: 'row' | 'col'; at: number } }[] {
  switch (edit.type) {
    case 'slider':
    case 'setCell': {
      const { r, c } = parseKey(edit.key);
      return [{ sheetId: edit.sheetId, rect: { r0: r, c0: c, r1: r, c1: c } }];
    }
    case 'format':
    case 'borders':
    case 'clearFormat':
    case 'replaceRect':
    case 'copyFormat':
    case 'clear':
    case 'sortRows':
    case 'merge':
    case 'unmerge':
      return [{ sheetId: edit.sheetId, rect: edit.rect }];
    case 'paste': {
      const w = Math.max(1, ...edit.rows.map((r) => r.length));
      return [{ sheetId: edit.sheetId, rect: { r0: edit.r, c0: edit.c, r1: edit.r + Math.max(1, edit.rows.length) - 1, c1: edit.c + w - 1 } }];
    }
    case 'deleteSheet':
      return [{ sheetId: edit.sheetId, rect: 'sheet' }];
    case 'moveBlock': {
      const { src, to } = edit;
      const dest = { r0: to.r, c0: to.c, r1: to.r + src.r1 - src.r0, c1: to.c + src.c1 - src.c0 };
      return [{ sheetId: edit.sheetId, rect: src }, { sheetId: edit.sheetId, rect: dest }];
    }
    case 'structure': {
      // Deleting: the rows/columns that go. Inserting: the row/column it goes before — a group
      // that starts there just moves, one it falls inside would be split (see blockedBy).
      const span = edit.kind === 'delete' ? [edit.at, edit.at + edit.count - 1] : [edit.at, edit.at];
      const all = SHEET_LIMITS.rows + SHEET_LIMITS.cols;
      const rect = edit.axis === 'row' ? { r0: span[0], r1: span[1], c0: 0, c1: all } : { c0: span[0], c1: span[1], r0: 0, r1: all };
      return [{ sheetId: edit.sheetId, rect, ...(edit.kind === 'insert' ? { insertAt: { axis: edit.axis, at: edit.at } } : {}) }];
    }
    default:
      return [];
  }
}

/**
 * The closed group an edit would change, if any (the edit is then held back). `open` is the group
 * being edited: its cells can change.
 */
export function blockedBy(wb: Workbook, edit: Edit, open: string | null): CellGroup | null {
  for (const t of touched(edit)) {
    const groups = wb.sheets.find((s) => s.id === t.sheetId)?.layout?.groups ?? [];
    const hit = groups.find((g) => {
      if (g.id === open) return false;
      if (t.rect === 'sheet') return true;
      // Inserting before a group's first row/column only moves it; inside it, it would split it.
      if (t.insertAt) {
        const [a, b] = t.insertAt.axis === 'row' ? [g.rect.r0, g.rect.r1] : [g.rect.c0, g.rect.c1];
        return t.insertAt.at > a && t.insertAt.at <= b;
      }
      return overlaps(g.rect, t.rect);
    });
    if (hit) return hit;
  }
  return null;
}

/** A name for a new group: "Grupo 1", "Grupo 2"... the first not taken. */
export function nextGroupName(groups: CellGroup[] | undefined): string {
  const taken = new Set((groups ?? []).map((g) => g.name));
  for (let i = 1; ; i++) if (!taken.has(`Grupo ${i}`)) return `Grupo ${i}`;
}

/** Why a new group can't be made over `rect`, or null when it can (groups don't overlap). */
export function cannotGroup(groups: CellGroup[] | undefined, rect: Rect): string | null {
  const hit = groups?.find((g) => overlaps(g.rect, rect));
  return hit ? `${rectLabel(rect)} se superpone con «${hit.name}» (${rectLabel(hit.rect)}).` : null;
}

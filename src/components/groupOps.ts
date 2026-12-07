// Making, renaming and removing groups (model/groups.ts): each is one change to the sheet's
// layout, so it is undone with Ctrl+Z and reaches everyone editing the book.

import { rectLabel, type Rect } from '../model/address';
import { cannotGroup, nextGroupName, type CellGroup } from '../model/groups';
import { newId, type Sheet } from '../model/types';
import type { Edit } from '../state/workbook';

type EditFn = (e: Edit) => void;
const groupsOf = (sheet: Sheet) => sheet.layout?.groups ?? [];
const save = (sheet: Sheet, edit: EditFn, groups: CellGroup[]) => edit({ type: 'layout', sheetId: sheet.id, patch: { groups } });

/** Groups the cells of `rect`; returns why not, or null when done. */
export function makeGroup(sheet: Sheet, rect: Rect, edit: EditFn, name?: string): string | null {
  const why = cannotGroup(groupsOf(sheet), rect);
  if (why) return why;
  save(sheet, edit, [...groupsOf(sheet), { id: newId(), name: name?.trim() || nextGroupName(groupsOf(sheet)), rect }]);
  return null;
}

export function renameGroup(sheet: Sheet, id: string, name: string, edit: EditFn) {
  if (!name.trim()) return;
  save(sheet, edit, groupsOf(sheet).map((g) => (g.id === id ? { ...g, name: name.trim() } : g)));
}

/** Undoes a group: its cells stay as they are, now editable directly. */
export function ungroup(sheet: Sheet, id: string, edit: EditFn) {
  save(sheet, edit, groupsOf(sheet).filter((g) => g.id !== id));
}

export const lockedText = (g: CellGroup) =>
  `«${g.name}» (${rectLabel(g.rect)}) es un grupo protegido: sigue calculando, pero para cambiarlo hacé doble clic sobre él → Editar grupo.`;

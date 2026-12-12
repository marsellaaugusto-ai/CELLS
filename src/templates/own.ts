import { parseLiteral } from '../engine/evaluate';
import { newId, type Sheet, type Workbook } from '../model/types';

// Plantillas propias: a book saved as a starting point, kept in this browser. Opening one makes a
// new book (a new id, today's date); the template itself never changes.

export interface OwnTemplate {
  id: string;
  name: string;
  savedAt: string;
  wb: Workbook;
}

const KEY = 'cells:templates';

function read(): OwnTemplate[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export const ownTemplates = (): OwnTemplate[] => read();

/** The book without the numbers typed in it: titles, formulas, formats and lists stay. */
export function withoutNumbers(wb: Workbook): Workbook {
  const sheets = wb.sheets.map((s): Sheet => {
    const cells: Sheet['cells'] = {};
    for (const [key, cell] of Object.entries(s.cells)) {
      const typedNumber = !cell.raw.startsWith('=') && typeof parseLiteral(cell.raw) === 'number';
      if (!typedNumber) cells[key] = cell;
      else if (cell.fmt || cell.validation || cell.note) cells[key] = { ...cell, raw: '' };
    }
    return { ...s, cells };
  });
  return { ...wb, sheets };
}

/** Saves a book as a template. Throws when the browser has no room for it. */
export function saveTemplate(wb: Workbook, name: string, opts: { clearNumbers?: boolean } = {}): OwnTemplate {
  const kept: Workbook = { ...(opts.clearNumbers ? withoutNumbers(wb) : wb), name };
  // Values brought from other books belong to this one.
  delete kept.links;
  const t: OwnTemplate = { id: newId(), name, savedAt: new Date().toISOString(), wb: kept };
  localStorage.setItem(KEY, JSON.stringify([t, ...read().filter((x) => x.name !== name)]));
  return t;
}

export function removeTemplate(id: string) {
  localStorage.setItem(KEY, JSON.stringify(read().filter((t) => t.id !== id)));
}

/** A new book from a template. */
export function fromTemplate(wb: Workbook, name = wb.name): Workbook {
  const copy: Workbook = JSON.parse(JSON.stringify(wb));
  return { ...copy, id: newId(), name, updatedAt: new Date().toISOString() };
}

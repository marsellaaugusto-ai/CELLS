// Buscar y reemplazar (Ctrl+F, Ctrl+H) in a sheet: in what the cells show or in what was typed
// (formulas included), with or without telling capitals apart and matching the whole cell.
import { parseKey, toKey } from './address';
import type { Sheet, Value } from './types';
import { isError } from './types';

export interface FindOptions {
  matchCase?: boolean;
  wholeCell?: boolean;
  /** Look in what was typed (formulas) instead of what the cells show. */
  inFormulas?: boolean;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function pattern(query: string, o: FindOptions, global = false) {
  const body = o.wholeCell ? `^${escape(query)}$` : escape(query);
  return new RegExp(body, (o.matchCase ? '' : 'i') + (global ? 'g' : ''));
}

const shown = (v: Value | undefined) => (v === null || v === undefined ? '' : isError(v) ? v.error : String(v));

/** The cells that match, by rows (as Excel searches by default). */
export function findCells(sheet: Sheet, values: Record<string, Value>, query: string, o: FindOptions = {}): string[] {
  if (!query) return [];
  const re = pattern(query, o);
  const keys = Object.keys(sheet.cells).filter((k) => {
    const raw = sheet.cells[k].raw;
    const text = o.inFormulas || !raw.startsWith('=') ? raw : shown(values[k]);
    return re.test(o.inFormulas ? raw : text);
  });
  // Formulas that spill write to other cells too; their shown values are searched as well.
  if (!o.inFormulas)
    for (const k of Object.keys(values)) if (!sheet.cells[k] && re.test(shown(values[k]))) keys.push(k);
  return keys
    .map((k) => ({ k, ...parseKey(k) }))
    .sort((a, b) => a.r - b.r || a.c - b.c)
    .map((x) => toKey(x.r, x.c));
}

/** The text of a cell with the matches replaced (always in what was typed, as Excel does). */
export function replaceIn(raw: string, query: string, by: string, o: FindOptions = {}): string {
  if (!query) return raw;
  if (o.wholeCell) return pattern(query, o).test(raw) ? by : raw;
  return raw.replace(pattern(query, o, true), () => by);
}

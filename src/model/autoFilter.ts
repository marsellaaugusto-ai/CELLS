import { toKey, type Rect } from './address';
import { formatValue } from '../engine/format';
import { moveIndex, moveRect, type StructureChange } from './structure';
import { currentRegion } from './charts';
import type { Sheet, Value } from './types';

// Filtros en encabezados (autofilter): a block of rows with a header row, where each column can
// leave out some of its values. A column's choice is kept as the values it hides, so a value that
// shows up later (a new row, a recalculated formula) is seen rather than silently left out.
// A filter read from an .xlsx says which values to show instead; it turns into "hide" the first
// time that column is changed here.

export interface FilterColumn {
  /** The texts (as the cells show them, '' for empty) whose rows are left out. */
  hide?: string[];
  /** Only these texts are seen (as Excel stores a filter). */
  show?: string[];
}

export interface AutoFilter {
  /** The header row and the rows under it. */
  ref: Rect;
  /** By column number (0 = A). */
  cols?: Record<string, FilterColumn>;
}

/** The label of the empty value in a filter's list. */
export const BLANKS = '(Vacías)';

const coll = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

/** What a cell shows, the text a filter matches. */
export function cellText(sheet: Sheet, values: Record<string, Value>, r: number, c: number): string {
  const key = toKey(r, c);
  return formatValue(values[key] ?? null, sheet.cells[key]?.fmt).trim();
}

/** The filter's rows now: rows typed right under it join it, as Excel does when the filter is applied again. */
export function filterExtent(sheet: Sheet, values: Record<string, Value>, f: AutoFilter): Rect {
  const rect = { ...f.ref };
  const filled = (r: number) => {
    for (let c = rect.c0; c <= rect.c1; c++) if (cellText(sheet, values, r, c) !== '') return true;
    return false;
  };
  while (rect.r1 + 1 < sheet.rows && filled(rect.r1 + 1)) rect.r1++;
  return rect;
}

/** A number written in either style ("1000.5", "1.000,5", "1,000.5"), or NaN. */
function loose(s: string): number {
  const t = s.replace(/[\s$%]/g, '');
  if (t === '') return NaN;
  const forms = [t, t.replace(/\./g, '').replace(',', '.'), t.replace(/,/g, '')];
  for (const x of forms) if (/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(x)) return Number(x);
  return NaN;
}

function listed(text: string, v: Value, list: string[]): boolean {
  if (list.includes(text)) return true;
  return typeof v === 'number' && list.some((s) => Math.abs(loose(s) - v) < 1e-9 * Math.max(1, Math.abs(v)));
}

/** Whether one column's choice keeps this row. */
function keeps(col: FilterColumn | undefined, text: string, v: Value): boolean {
  if (!col) return true;
  if (col.show) return listed(text, v, col.show);
  return !col.hide?.includes(text);
}

function rowKept(sheet: Sheet, values: Record<string, Value>, f: AutoFilter, r: number, skip?: number): boolean {
  for (const [k, col] of Object.entries(f.cols ?? {})) {
    const c = Number(k);
    if (c === skip) continue;
    if (!keeps(col, cellText(sheet, values, r, c), values[toKey(r, c)] ?? null)) return false;
  }
  return true;
}

/** The rows the filter leaves out. */
export function filteredRows(sheet: Sheet, values: Record<string, Value>, f: AutoFilter | undefined): Set<number> {
  const out = new Set<number>();
  if (!f || !Object.keys(f.cols ?? {}).length) return out;
  const { r0, r1 } = filterExtent(sheet, values, f);
  for (let r = r0 + 1; r <= r1; r++) if (!rowKept(sheet, values, f, r)) out.add(r);
  return out;
}

export interface Choice {
  text: string;
  /** How many rows have it. */
  count: number;
  /** Whether it is ticked now. */
  on: boolean;
}

/**
 * The values of a column for its list: the ones in rows the other columns keep (as Excel does),
 * numbers in order, then texts A→Z, then the empty ones.
 */
export function columnChoices(sheet: Sheet, values: Record<string, Value>, f: AutoFilter, c: number): Choice[] {
  const { r0, r1 } = filterExtent(sheet, values, f);
  const seen = new Map<string, { count: number; num: number; v: Value }>();
  for (let r = r0 + 1; r <= r1; r++) {
    if (!rowKept(sheet, values, f, r, c)) continue;
    const text = cellText(sheet, values, r, c);
    const v = values[toKey(r, c)] ?? null;
    const e = seen.get(text);
    if (e) e.count++;
    else seen.set(text, { count: 1, num: typeof v === 'number' ? v : NaN, v });
  }
  const col = f.cols?.[c];
  return [...seen.entries()]
    .sort(([a, x], [b, y]) => {
      if (a === '' || b === '') return a === b ? 0 : a === '' ? 1 : -1;
      const nx = !isNaN(x.num), ny = !isNaN(y.num);
      if (nx && ny) return x.num - y.num;
      if (nx !== ny) return nx ? -1 : 1;
      return coll.compare(a, b);
    })
    .map(([text, e]) => ({ text, count: e.count, on: keeps(col, text, e.v) }));
}

/** The filter with one column's hidden values set (none: the column no longer filters). */
export function withColumn(f: AutoFilter, c: number, hide: string[]): AutoFilter {
  const cols = { ...f.cols };
  if (hide.length) cols[c] = { hide: [...hide] };
  else delete cols[c];
  return Object.keys(cols).length ? { ref: f.ref, cols } : { ref: f.ref };
}

/** Whether a column of the filter leaves something out. */
export const columnActive = (f: AutoFilter | undefined, c: number) => !!f?.cols?.[c];

/** The filter after rows or columns are inserted or deleted (null: its header row or all its columns are gone). */
export function moveFilter(f: AutoFilter | undefined, ch: StructureChange): AutoFilter | undefined {
  if (!f) return f;
  if (ch.axis === 'row' && ch.kind === 'delete' && f.ref.r0 >= ch.at && f.ref.r0 < ch.at + ch.count) return undefined;
  const ref = moveRect(f.ref, ch);
  if (!ref) return undefined;
  if (ch.axis === 'row' || !f.cols) return { ...f, ref };
  const cols: Record<string, FilterColumn> = {};
  for (const [k, col] of Object.entries(f.cols)) {
    const c = moveIndex(Number(k), ch);
    if (c !== null) cols[c] = col;
  }
  return Object.keys(cols).length ? { ref, cols } : { ref };
}

/** A new filter for the selection: one cell takes its whole block of filled cells (as Ctrl+Mayús+L does in Excel). */
export function filterFor(sheet: Sheet, values: Record<string, Value>, sel: Rect): AutoFilter {
  const ref = sel.r0 === sel.r1 && sel.c0 === sel.c1 ? currentRegion(sheet, values, sel) : sel;
  return { ref: ref.r1 > ref.r0 ? ref : { ...ref, r1: Math.min(sheet.rows - 1, ref.r0 + 1) } };
}

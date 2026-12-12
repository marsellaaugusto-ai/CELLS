import { colName, parseKey, toKey } from '../model/address';
import type { Sheet, Value } from '../model/types';
import type { Unit } from '../units/units';
import { currentRegion } from '../components/gridNav';
import { analyzeLine, median, type Item, type LineSummary, type Mark } from './lineStats';
import { isColumnTotal } from './sumChecks';

// Análisis de contexto: the row and the column of the active cell, inside its block of data, on a
// heat scale, with what stands out marked (values far from the rest, gaps, text among numbers,
// missing or different units). It only paints; nothing in the book changes.

export interface ContextLine {
  label: string;
  /** A record (a row of a table whose columns are different quantities): its values aren't compared. */
  record?: boolean;
  /** The text at the head of the line (its title), if any. */
  title?: string;
  summary: LineSummary;
}

export interface Context {
  marks: Map<string, Mark>;
  column: ContextLine;
  row: ContextLine;
}

const MAX = 3000;

export function contextAt(sheet: Sheet, values: Record<string, Value>, units: Record<string, Unit> | undefined, r: number, c: number): Context {
  const hiddenR = new Set(sheet.layout?.hiddenRows ?? []);
  const hiddenC = new Set(sheet.layout?.hiddenCols ?? []);
  const used = (i: number, j: number) => {
    const k = toKey(i, j);
    const v = values[k];
    return (v !== null && v !== undefined && v !== '') || !!sheet.cells[k]?.raw;
  };
  const region = currentRegion(used, r, c, Math.min(sheet.rows, r + MAX), Math.min(sheet.cols, c + 300));
  const item = (i: number, j: number, inColumn = false): Item => {
    const key = toKey(i, j);
    const v = values[key] ?? null;
    // The total at the foot of a column isn't one more datum of it.
    const skip = v === '' || (inColumn && typeof v === 'number' && isColumnTotal(sheet, values, key));
    const u = units?.[key];
    return { key, value: skip ? null : (v as Item['value']), unit: u?.fromHeader ? undefined : u };
  };
  const colItems: Item[] = [];
  for (let i = region.r0; i <= Math.min(region.r1, region.r0 + MAX); i++) if (!hiddenR.has(i)) colItems.push(item(i, c, true));
  const rowItems: Item[] = [];
  for (let j = region.c0; j <= Math.min(region.c1, region.c0 + 300); j++) if (!hiddenC.has(j)) rowItems.push(item(r, j));
  // A line crosses lines of other quantities (a row of a table of loads, lengths and stresses):
  // when those lines have other units, or typical values far apart, its values aren't comparable.
  const typical = (items: Item[]) => {
    const xs = items.map((it) => it.value).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    return xs.length ? median(xs.map(Math.abs)) : null;
  };
  const isRecord = (line: Item[], crossOf: (key: string) => Item[]) => {
    const nums = line.filter((it) => typeof it.value === 'number');
    if (nums.length < 2) return false;
    const dims = new Set(nums.filter((it) => it.unit?.label).map((it) => JSON.stringify(it.unit!.dim)));
    if (dims.size > 1) return true;
    // Each crossing line measured without this one's own cell, so an odd value doesn't decide it.
    const meds = nums.map((it) => typical(crossOf(it.key).filter((x) => x.key !== it.key))).filter((m): m is number => m !== null && m > 0);
    return meds.length >= 2 && Math.max(...meds) / Math.min(...meds) > 20;
  };
  const colOf = (key: string) => {
    const j = parseKey(key).c;
    const out: Item[] = [];
    for (let i = region.r0; i <= Math.min(region.r1, region.r0 + MAX); i++) if (!hiddenR.has(i)) out.push(item(i, j));
    return out;
  };
  const rowOf = (key: string) => {
    const i = parseKey(key).r;
    const out: Item[] = [];
    for (let j = region.c0; j <= Math.min(region.c1, region.c0 + 300); j++) if (!hiddenC.has(j)) out.push(item(i, j));
    return out;
  };
  const rowRecord = isRecord(rowItems, colOf);
  const colRecord = !rowRecord && isRecord(colItems, rowOf);
  const empty = { marks: new Map<string, Mark>(), summary: { count: 0, flags: [] } };
  const col = colRecord ? empty : analyzeLine(colItems);
  const row = rowRecord ? empty : analyzeLine(rowItems);
  const marks = new Map(row.marks);
  for (const [k, m] of col.marks) marks.set(k, { ...marks.get(k), ...m, flag: m.flag ?? marks.get(k)?.flag, why: m.why ?? marks.get(k)?.why });
  const titleOf = (items: Item[]) => {
    const t = items.find((it) => typeof it.value === 'string' && it.value.trim());
    return t && items.indexOf(t) < items.findIndex((it) => typeof it.value === 'number') ? String(t.value) : undefined;
  };
  return {
    marks,
    column: { label: `Columna ${colName(c)}`, title: titleOf(colItems), summary: col.summary, ...(colRecord ? { record: true } : {}) },
    row: { label: `Fila ${r + 1}`, title: titleOf(rowItems), summary: row.summary, ...(rowRecord ? { record: true } : {}) },
  };
}

/** The heat scale: blue (low) → pale yellow → red (high), as Excel's three-color scale. */
export function heatColor(t: number, alpha: number): string {
  const stops = [
    [44, 123, 182],
    [255, 255, 191],
    [215, 25, 28],
  ];
  const x = Math.min(1, Math.max(0, t)) * 2;
  const i = Math.min(1, Math.floor(x));
  const f = x - i;
  const [a, b] = [stops[i], stops[i + 1]];
  const ch = a.map((v, k) => Math.round(v + (b[k] - v) * f));
  return `rgba(${ch[0]}, ${ch[1]}, ${ch[2]}, ${alpha})`;
}

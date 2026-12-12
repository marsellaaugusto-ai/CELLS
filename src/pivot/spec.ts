import { colName, parseKey, toKey, type Rect } from '../model/address';
import type { Value } from '../model/types';
import { AGG_LABELS, AGGREGATES, groupBy, pivotBy } from '../engine/pivot';

// A pivot table as the card sees it (which columns go down, across and into the values, with
// what function, totals and order) and the formula it becomes: AGRUPARPOR when nothing goes
// across, PIVOTARPOR when something does. The formula is the table: it is read back to edit it.

export interface PivotSpec {
  /** The source sheet's name, and its table with the header row. */
  sheet: string;
  source: Rect;
  /** Absolute column numbers. */
  rows: number[];
  cols: number[];
  values: number[];
  /** English name of the function (SUM, AVERAGE…). */
  fn: string;
  /** 0 none, 1 grand total, 2 also subtotals. */
  totals: number;
  sort: 'fields' | 'values-desc';
}

export interface Field {
  col: number;
  name: string;
  /** Most of its values are numbers. */
  numeric: boolean;
}

const quoted = (name: string) => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(name) ? name : `'${name.replace(/'/g, "''")}'`);
const span = (r: Rect, c0: number, c1: number) => `${toKey(r.r0, c0)}:${toKey(r.r1, c1)}`;

/** The headers of a table and what kind of data each column holds. */
export function fieldsOf(values: Record<string, Value>, source: Rect): Field[] {
  const out: Field[] = [];
  for (let c = source.c0; c <= source.c1; c++) {
    const head = values[toKey(source.r0, c)];
    let n = 0, filled = 0;
    for (let r = source.r0 + 1; r <= source.r1; r++) {
      const v = values[toKey(r, c)];
      if (v === null || v === undefined || v === '') continue;
      filled++;
      if (typeof v === 'number') n++;
    }
    out.push({ col: c, name: head === null || head === undefined || head === '' ? `Columna ${colName(c)}` : String(head), numeric: filled > 0 && n >= filled * 0.8 });
  }
  return out;
}

/** A first proposal: the first text column down, the first number column summed. */
export function suggest(sheet: string, source: Rect, fields: Field[]): PivotSpec {
  const text = fields.find((f) => !f.numeric);
  const num = fields.find((f) => f.numeric);
  return { sheet, source, rows: text ? [text.col] : [], cols: [], values: num ? [num.col] : [], fn: 'SUM', totals: 1, sort: 'fields' };
}

/** One argument: the chosen columns of the table, as a range or ELEGIRCOLS. */
function columnsArg(spec: PivotSpec, cols: number[], prefix: string): string {
  const sorted = [...cols];
  const contiguous = sorted.every((c, i) => i === 0 || c === sorted[i - 1] + 1);
  if (contiguous) return prefix + span(spec.source, sorted[0], sorted[sorted.length - 1]);
  const lo = Math.min(...cols), hi = Math.max(...cols);
  return `ELEGIRCOLS(${prefix}${span(spec.source, lo, hi)}; ${cols.map((c) => c - lo + 1).join('; ')})`;
}

/** The formula of the table, written from a cell of sheet `here`. */
export function pivotFormula(spec: PivotSpec, here: string): string {
  if (!spec.rows.length || !spec.values.length) throw new Error('Elegí al menos un campo para las filas y uno para los valores.');
  const prefix = here.toLowerCase() === spec.sheet.toLowerCase() ? '' : `${quoted(spec.sheet)}!`;
  const fn = AGG_LABELS.find((a) => a.en === spec.fn)?.es ?? spec.fn;
  const rows = columnsArg(spec, spec.rows, prefix), vals = columnsArg(spec, spec.values, prefix);
  const sort = spec.sort === 'values-desc' ? -(spec.rows.length + 1) : 1;
  if (!spec.cols.length) return `=AGRUPARPOR(${rows}; ${vals}; ${fn}; 3; ${spec.totals}; ${sort})`;
  const cols = columnsArg(spec, spec.cols, prefix);
  return `=PIVOTARPOR(${rows}; ${cols}; ${vals}; ${fn}; 3; ${spec.totals}; ${sort}; ${spec.totals ? 1 : 0}; 1)`;
}

/** The table the formula will show, computed here (to preview it and size its format). */
export function pivotPreview(spec: PivotSpec, values: Record<string, Value>): unknown[][] {
  const grid = (cols: number[]) => {
    const out: unknown[][] = [];
    for (let r = spec.source.r0; r <= spec.source.r1; r++) out.push(cols.map((c) => values[toKey(r, c)] ?? null));
    return out;
  };
  const agg = AGGREGATES[spec.fn];
  const sort = spec.sort === 'values-desc' ? -(spec.rows.length + 1) : 1;
  return spec.cols.length
    ? pivotBy(grid(spec.rows), grid(spec.cols), grid(spec.values), agg, { headers: 3, rowTotalDepth: spec.totals, rowSortOrder: sort, colTotalDepth: spec.totals ? 1 : 0 })
    : groupBy(grid(spec.rows), grid(spec.values), agg, { headers: 3, totalDepth: spec.totals, sortOrder: sort });
}

/** Splits the arguments of a call at its top level. */
function splitArgs(s: string): string[] {
  const out: string[] = [];
  let depth = 0, quote = '', cur = '';
  for (const ch of s) {
    if (quote) {
      if (ch === quote) quote = '';
    } else if (ch === '"' || ch === "'") quote = ch;
    else if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ';' && depth === 0) {
      out.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}

interface ColumnsRef {
  sheet?: string;
  rect: Rect;
  cols: number[];
}

function readColumns(arg: string): ColumnsRef | null {
  const choose = /^ELEGIRCOLS\((.*)\)$/i.exec(arg);
  const parts = choose ? splitArgs(choose[1]) : [arg];
  const m = /^(?:(?:'((?:[^']|'')+)'|([^!'()]+))!)?\$?([A-Z]+\$?\d+):\$?([A-Z]+\$?\d+)$/i.exec(parts[0]);
  if (!m) return null;
  const a = parseKey(m[3].replace(/\$/g, '').toUpperCase()), b = parseKey(m[4].replace(/\$/g, '').toUpperCase());
  const rect = { r0: a.r, c0: a.c, r1: b.r, c1: b.c };
  const all = Array.from({ length: b.c - a.c + 1 }, (_, i) => a.c + i);
  const cols = choose ? parts.slice(1).map((p) => a.c + Number(p) - 1) : all;
  if (cols.some((c) => !Number.isInteger(c) || c < a.c || c > b.c)) return null;
  return { sheet: (m[1] ?? m[2])?.replace(/''/g, "'"), rect, cols };
}

/** Reads a formula written by pivotFormula (or alike) back into a spec; null if it isn't one. */
export function readPivot(raw: string, here: string): PivotSpec | null {
  const m = /^=\s*(AGRUPARPOR|PIVOTARPOR|GROUPBY|PIVOTBY)\s*\((.*)\)\s*$/is.exec(raw);
  if (!m) return null;
  const across = /^(PIVOTARPOR|PIVOTBY)$/i.test(m[1]);
  const args = splitArgs(m[2]);
  const refs = (across ? args.slice(0, 3) : args.slice(0, 2)).map(readColumns);
  if (refs.some((r) => !r)) return null;
  const [rows, cols, vals] = across ? refs : [refs[0], null, refs[1]];
  const fnName = (across ? args[3] : args[2])?.replace(/^"|"$/g, '').toUpperCase() ?? '';
  const fn = AGG_LABELS.find((a) => a.es === fnName || a.en === fnName)?.en ?? (AGGREGATES[fnName] ? fnName : null);
  if (!fn) return null;
  const totals = Number((across ? args[5] : args[4]) || 1);
  const sortArg = Number((across ? args[6] : args[5]) || 1);
  const r0 = rows!.rect.r0, r1 = rows!.rect.r1;
  const all = [rows!, ...(cols ? [cols] : []), vals!];
  return {
    sheet: rows!.sheet ?? here,
    source: { r0, r1, c0: Math.min(...all.map((x) => x.rect.c0)), c1: Math.max(...all.map((x) => x.rect.c1)) },
    rows: rows!.cols,
    cols: cols?.cols ?? [],
    values: vals!.cols,
    fn,
    totals: Number.isFinite(totals) ? Math.max(0, Math.min(2, Math.abs(totals))) : 1,
    sort: sortArg < 0 ? 'values-desc' : 'fields',
  };
}

/** How many header rows a pivot's output has (to draw them as headers). */
export const headerRows = (spec: PivotSpec) => (spec.cols.length ? spec.cols.length + 1 : 1);

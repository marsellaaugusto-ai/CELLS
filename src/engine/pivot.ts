// Pivot tables as formulas, as Excel 365's GROUPBY and PIVOTBY (AGRUPARPOR, PIVOTARPOR): the
// rows of a table grouped by one or more fields, each group's values summed (or counted,
// averaged…), with totals and subtotals, sorted, filtered; PIVOTBY also spreads a field across
// the columns. They spill, so the table follows its data. The function is passed by name
// (=AGRUPARPOR(A2:A50; C2:C50; SUMA)); translate.ts turns that name into text for the engine.

import { FormulaError, grid, isErr, num, scalar, type Arg } from './args';

export type Agg = (xs: unknown[], all?: unknown[]) => unknown;

const nums = (xs: unknown[]) => {
  const out: number[] = [];
  for (const v of xs) {
    if (isErr(v)) throw v;
    if (typeof v === 'number') out.push(v);
  }
  return out;
};
const sum = (xs: number[]) => xs.reduce((s, v) => s + v, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : new FormulaError('#DIV/0!'));
const variance = (xs: number[], sample: boolean) => {
  const n = xs.length;
  if (n < (sample ? 2 : 1)) return new FormulaError('#DIV/0!');
  const m = sum(xs) / n;
  return sum(xs.map((v) => (v - m) ** 2)) / (sample ? n - 1 : n);
};
const root = (v: number | InstanceType<typeof FormulaError>) => (typeof v === 'number' ? Math.sqrt(v) : v);

/** The functions a pivot can use, by English name (the Spanish ones are translated before). */
export const AGGREGATES: Record<string, Agg> = {
  SUM: (xs) => sum(nums(xs)),
  AVERAGE: (xs) => mean(nums(xs)),
  COUNT: (xs) => nums(xs).length,
  COUNTA: (xs) => xs.filter((v) => v !== null && v !== undefined && v !== '').length,
  MAX: (xs) => (nums(xs).length ? Math.max(...nums(xs)) : 0),
  MIN: (xs) => (nums(xs).length ? Math.min(...nums(xs)) : 0),
  MEDIAN: (xs) => {
    const s = nums(xs).sort((a, b) => a - b);
    if (!s.length) return new FormulaError('#NUM!');
    const h = s.length >> 1;
    return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
  },
  PRODUCT: (xs) => nums(xs).reduce((p, v) => p * v, 1),
  'STDEV.S': (xs) => root(variance(nums(xs), true)),
  'STDEV.P': (xs) => root(variance(nums(xs), false)),
  'VAR.S': (xs) => variance(nums(xs), true),
  'VAR.P': (xs) => variance(nums(xs), false),
  /** The group's share of the whole (all: the values it is measured against). */
  PERCENTOF: (xs, all) => {
    const whole = sum(nums(all ?? xs));
    return whole === 0 ? new FormulaError('#DIV/0!') : sum(nums(xs)) / whole;
  },
  ARRAYTOTEXT: (xs) => xs.filter((v) => v !== '' && v !== null && v !== undefined).map(String).join(', '),
};

/** The names the card offers, in Spanish, with the English one the engine uses. */
export const AGG_LABELS: { en: string; es: string; label: string }[] = [
  { en: 'SUM', es: 'SUMA', label: 'Suma' },
  { en: 'COUNTA', es: 'CONTARA', label: 'Cantidad' },
  { en: 'AVERAGE', es: 'PROMEDIO', label: 'Promedio' },
  { en: 'MAX', es: 'MAX', label: 'Máximo' },
  { en: 'MIN', es: 'MIN', label: 'Mínimo' },
  { en: 'MEDIAN', es: 'MEDIANA', label: 'Mediana' },
  { en: 'STDEV.S', es: 'DESVEST.M', label: 'Desvío' },
  { en: 'PERCENTOF', es: 'PORCENTAJEDE', label: '% del total' },
];

const keyOf = (v: unknown) => (typeof v === 'string' ? `s:${v.trim().toLowerCase()}` : `v:${String(v ?? '')}`);

/** Numbers before text, text without case, empties last (as Excel sorts). */
export function compareCells(a: unknown, b: unknown): number {
  const blank = (v: unknown) => v === '' || v === null || v === undefined;
  if (blank(a) || blank(b)) return blank(a) === blank(b) ? 0 : blank(a) ? 1 : -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'number') return -1;
  if (typeof b === 'number') return 1;
  return String(a).localeCompare(String(b), 'es', { sensitivity: 'base', numeric: true });
}

export interface Source {
  /** Field columns (each row one record). */
  fields: unknown[][];
  values: unknown[][];
  fieldHeaders?: string[];
  valueHeaders?: string[];
}

/**
 * Splits off the header row. Mode as Excel: 0 none, 1 there are headers (not shown), 2 none but
 * make them, 3 there are headers and they are shown; undefined: headers when the first row of
 * values is text over a number.
 */
export function withHeaders(parts: unknown[][][], mode: number | undefined): { rows: unknown[][][]; headers?: string[][]; show: boolean } {
  const values = parts[parts.length - 1];
  const auto = values.length > 1 && values[0].every((v) => typeof v === 'string') && values[1].some((v) => typeof v === 'number');
  const has = mode === undefined ? auto : mode === 1 || mode === 3;
  const show = mode === undefined ? auto : mode >= 2;
  if (has) return { rows: parts.map((p) => p.slice(1)), headers: parts.map((p) => p[0].map((v) => String(v ?? ''))), show };
  const made = parts.map((p, i) => p[0].map((_, j) => (i === parts.length - 1 ? `Valor ${j + 1}` : `Campo ${j + 1}`)));
  return { rows: parts, headers: show ? made : undefined, show };
}

interface Group {
  key: unknown[];
  rows: number[];
}

/** The distinct keys (as tuples) of the given rows, in first-seen order. */
function groups(fields: unknown[][], rows: number[], depth: number): Group[] {
  const map = new Map<string, Group>();
  for (const i of rows) {
    const key = fields[i].slice(0, depth);
    const k = key.map(keyOf).join('|');
    let g = map.get(k);
    if (!g) map.set(k, (g = { key, rows: [] }));
    g.rows.push(i);
  }
  return [...map.values()];
}

/** Sorts groups level by level; `by` is a column of the output (1-based; negative: descending). */
function sortGroups(gs: Group[], order: number, measure: (g: Group, col: number) => unknown): Group[] {
  const col = Math.abs(order) - 1;
  const dir = order < 0 ? -1 : 1;
  const width = gs[0]?.key.length ?? 0;
  return [...gs].sort((a, b) => {
    if (col < width) {
      // By a field: the levels before it keep their order.
      for (let l = 0; l < col; l++) {
        const c = compareCells(a.key[l], b.key[l]);
        if (c) return c;
      }
      const c = dir * compareCells(a.key[col], b.key[col]);
      if (c) return c;
      for (let l = col + 1; l < width; l++) {
        const d = compareCells(a.key[l], b.key[l]);
        if (d) return d;
      }
      return 0;
    }
    // By a value: within the same parents.
    for (let l = 0; l < width - 1; l++) {
      const c = compareCells(a.key[l], b.key[l]);
      if (c) return c;
    }
    return dir * compareCells(measure(a, col - width), measure(b, col - width));
  });
}

/** Rows of a grouping with their subtotals (depth ≥ 2) and grand total (depth ≥ 1). */
function layoutRows(fields: unknown[][], rows: number[], levels: number, totalDepth: number, order: number, measure: (rows: number[], col: number) => unknown) {
  const out: { key: unknown[]; rows: number[]; total?: number }[] = [];
  const atTop = totalDepth < 0;
  const depth = Math.abs(totalDepth);
  const walk = (subset: number[], level: number, prefix: unknown[]) => {
    const gs = groups(fields, subset, level + 1).filter((g) => prefix.every((p, i) => keyOf(p) === keyOf(g.key[i])));
    const sorted = sortGroups(gs, order, (g, col) => measure(g.rows, col));
    for (const g of sorted) {
      if (level + 1 === levels) {
        out.push({ key: g.key, rows: g.rows });
        continue;
      }
      // Total depth d: the grand total and the subtotals of the first d − 1 fields.
      const sub = level + 1 <= depth - 1 ? { key: g.key, rows: g.rows, total: level + 1 } : null;
      if (sub && atTop) out.push(sub);
      walk(g.rows, level + 1, g.key);
      if (sub && !atTop) out.push(sub);
    }
  };
  walk(rows, 0, []);
  if (depth >= 1) {
    const grand = { key: [], rows, total: 0 };
    if (atTop) out.unshift(grand);
    else out.push(grand);
  }
  return out;
}

export interface GroupByOptions {
  headers?: number;
  totalDepth?: number;
  sortOrder?: number;
  filter?: unknown[];
}

/** GROUPBY: one row per group, a column per field and per value. */
export function groupBy(fieldRows: unknown[][], valueRows: unknown[][], agg: Agg, opts: GroupByOptions = {}): unknown[][] {
  if (!fieldRows.length || fieldRows.length !== valueRows.length) throw new FormulaError('#VALUE!');
  const h = withHeaders([fieldRows, valueRows], opts.headers);
  const [fields, values] = h.rows;
  const levels = fields[0]?.length ?? 0;
  const nv = values[0]?.length ?? 0;
  const keep = fields.map((_, i) => i).filter((i) => !opts.filter || truthy(opts.filter[i + (h.headers && opts.filter.length > fields.length ? 1 : 0)]));
  const allOf = (col: number) => keep.map((i) => values[i][col]);
  const measure = (rows: number[], col: number) => agg(rows.map((i) => values[i][col]), allOf(col));
  const lines = layoutRows(fields, keep, levels, opts.totalDepth ?? 1, opts.sortOrder ?? 1, measure);
  const out: unknown[][] = [];
  if (h.show && h.headers) out.push([...h.headers[0], ...h.headers[1]]);
  for (const l of lines) {
    const label = l.total === 0 ? ['Total', ...Array(levels - 1).fill('')] : l.total !== undefined ? [...l.key, ...Array(levels - l.key.length).fill('')] : l.key;
    out.push([...label.map((v) => v ?? ''), ...Array.from({ length: nv }, (_, c) => measure(l.rows, c))]);
  }
  if (!out.length) throw new FormulaError('#CALC!');
  return out;
}

export interface PivotByOptions {
  headers?: number;
  rowTotalDepth?: number;
  rowSortOrder?: number;
  colTotalDepth?: number;
  colSortOrder?: number;
  filter?: unknown[];
}

/** PIVOTBY: the groups of one field down, of another across, each crossing aggregated. */
export function pivotBy(rowRows: unknown[][], colRows: unknown[][], valueRows: unknown[][], agg: Agg, opts: PivotByOptions = {}): unknown[][] {
  if (!rowRows.length || rowRows.length !== valueRows.length || colRows.length !== valueRows.length) throw new FormulaError('#VALUE!');
  const h = withHeaders([rowRows, colRows, valueRows], opts.headers);
  const [rf, cf, values] = h.rows;
  const rl = rf[0].length, cl = cf[0].length, nv = values[0].length;
  const keep = rf.map((_, i) => i).filter((i) => !opts.filter || truthy(opts.filter[i + (h.headers && opts.filter.length > rf.length ? 1 : 0)]));
  // Percent of: measured against the column (the whole column key), as Excel's default.
  const measure = (rows: number[], col: number, within: number[]) => agg(rows.map((i) => values[i][col]), within.map((i) => values[i][col]));
  const colLines = layoutRows(cf, keep, cl, opts.colTotalDepth ?? 1, opts.colSortOrder ?? 1, (rows, c) => measure(rows, c, keep));
  const rowLines = layoutRows(rf, keep, rl, opts.rowTotalDepth ?? 1, opts.rowSortOrder ?? 1, (rows, c) => measure(rows, c, keep));
  const out: unknown[][] = [];
  // Header rows: one per column field, then the value names if there are several.
  for (let level = 0; level < cl; level++) {
    const row: unknown[] = Array(rl).fill('');
    for (const c of colLines) {
      const text = c.total === 0 ? (level === 0 ? 'Total' : '') : c.key.length > level ? c.key[level] ?? '' : '';
      for (let v = 0; v < nv; v++) row.push(v === 0 ? text : '');
    }
    out.push(row);
  }
  if (nv > 1 || (h.show && h.headers)) {
    const row: unknown[] = h.show && h.headers ? [...h.headers[0]] : Array(rl).fill('');
    for (let c = 0; c < colLines.length; c++) for (let v = 0; v < nv; v++) row.push(h.headers ? h.headers[2][v] : `Valor ${v + 1}`);
    out.push(row);
  }
  for (const r of rowLines) {
    const label = r.total === 0 ? ['Total', ...Array(rl - 1).fill('')] : r.total !== undefined ? [...r.key, ...Array(rl - r.key.length).fill('')] : r.key;
    const line: unknown[] = label.map((v) => v ?? '');
    const inRow = new Set(r.rows);
    for (const c of colLines) {
      const cell = c.rows.filter((i) => inRow.has(i));
      for (let v = 0; v < nv; v++) line.push(cell.length ? measure(cell, v, c.rows) : '');
    }
    out.push(line);
  }
  return out;
}

const truthy = (v: unknown) => (typeof v === 'string' ? v.length > 0 && v.toUpperCase() !== 'FALSE' : Boolean(v));

/** The function argument: its name (as text after translation) or an error. */
function aggOf(a: Arg): Agg {
  const v = scalar(a);
  if (isErr(v)) throw v;
  const f = AGGREGATES[String(v ?? '').toUpperCase()];
  if (!f) throw new FormulaError('#VALUE!');
  return f;
}
const opt = (a: Arg | undefined) => (a && !a.omitted && scalar(a) !== '' && scalar(a) !== null && scalar(a) !== undefined ? num(a) : undefined);
const column = (a: Arg | undefined) => (a && !a.omitted ? grid(a).map((r) => r[0]) : undefined);

export const PIVOT_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  /** GROUPBY(row_fields; values; function; [headers]; [total_depth]; [sort_order]; [filter]). */
  GROUPBY: (fields, values, fn, headers, total, sort, filter) =>
    groupBy(grid(fields), grid(values), aggOf(fn), { headers: opt(headers), totalDepth: opt(total), sortOrder: opt(sort), filter: column(filter) }),
  /** PIVOTBY(row_fields; col_fields; values; function; [headers]; [row_total]; [row_sort]; [col_total]; [col_sort]; [filter]). */
  PIVOTBY: (rows, cols, values, fn, headers, rowTotal, rowSort, colTotal, colSort, filter) =>
    pivotBy(grid(rows), grid(cols), grid(values), aggOf(fn), {
      headers: opt(headers),
      rowTotalDepth: opt(rowTotal),
      rowSortOrder: opt(rowSort),
      colTotalDepth: opt(colTotal),
      colSortOrder: opt(colSort),
      filter: column(filter),
    }),
  /** PERCENTOF(subset; all): the share of a part in the whole. */
  PERCENTOF: (part, all) => AGGREGATES.PERCENTOF(grid(part).flat(), grid(all).flat()),
};

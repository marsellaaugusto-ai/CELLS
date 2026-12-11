import { parseKey, rectLabel, toKey, type Rect } from './address';
import type { Value } from './types';

// Charts placed on a sheet, as in Excel and Google Sheets: a range of data and how to draw it.
// They live in the sheet's layout, so they are saved and shared with the book.

export type ChartType = 'column' | 'bar' | 'line' | 'area' | 'scatter' | 'pie' | 'waterfall' | 'cashflow';

export interface ChartSpec {
  id: string;
  type: ChartType;
  /** The data, e.g. "A1:C8". */
  range: string;
  title?: string;
  /** Read the series along rows instead of down columns. */
  byRow?: boolean;
  /** Stack columns, bars and areas on top of each other. */
  stacked?: boolean;
}

export const CHART_TYPES: { id: ChartType; label: string }[] = [
  { id: 'column', label: 'Columnas' },
  { id: 'bar', label: 'Barras' },
  { id: 'line', label: 'Líneas' },
  { id: 'area', label: 'Área' },
  { id: 'scatter', label: 'Dispersión (X-Y)' },
  { id: 'pie', label: 'Torta' },
  { id: 'waterfall', label: 'Cascada' },
  { id: 'cashflow', label: 'Flujo de fondos' },
];

export function parseRange(text: string): Rect | null {
  const m = /^\s*\$?([A-Za-z]+)\$?(\d+)\s*(?::\s*\$?([A-Za-z]+)\$?(\d+))?\s*$/.exec(text);
  if (!m) return null;
  const a = parseKey(`${m[1].toUpperCase()}${m[2]}`);
  const b = m[3] ? parseKey(`${m[3].toUpperCase()}${m[4]}`) : a;
  return { r0: Math.min(a.r, b.r), c0: Math.min(a.c, b.c), r1: Math.max(a.r, b.r), c1: Math.max(a.c, b.c) };
}

export const rangeText = (rect: Rect) => rectLabel(rect);

export interface ChartSeries {
  name: string;
  /** One value per category (or per point, for scatter); null where the cell isn't a number. */
  values: (number | null)[];
}

export interface ChartData {
  /** Category labels, or the X values for a scatter chart. */
  categories: string[];
  xs: (number | null)[];
  series: ChartSeries[];
  /** Whether the first column held X numbers (scatter) rather than labels. */
  numericX: boolean;
}

const isText = (v: Value | undefined): v is string => typeof v === 'string' && v.trim() !== '';
const label = (v: Value | undefined) => (v === null || v === undefined ? '' : typeof v === 'object' ? v.error : String(v));

/**
 * The series and categories in a range, read the way Google Sheets does: a first row with text
 * names the series, a first column with text labels the categories. For a scatter chart, a
 * first column of numbers is the X axis.
 */
export function chartData(values: Record<string, Value>, rect: Rect, spec: Pick<ChartSpec, 'type' | 'byRow'>): ChartData {
  const rows = rect.r1 - rect.r0 + 1, cols = rect.c1 - rect.c0 + 1;
  // The grid as [line][position]: lines are the series direction.
  const at = (i: number, j: number) => (spec.byRow ? values[toKey(rect.r0 + i, rect.c0 + j)] : values[toKey(rect.r0 + j, rect.c0 + i)]);
  const lines = spec.byRow ? rows : cols, len = spec.byRow ? cols : rows;

  const headerRow = Array.from({ length: lines }, (_, i) => at(i, 0)).some((v, i) => (lines === 1 || i > 0) && isText(v));
  const first = headerRow ? 1 : 0;
  const firstLine = Array.from({ length: len - first }, (_, j) => at(0, j + first));
  const labelsInFirst = lines > 1 && firstLine.some(isText);
  const xInFirst = spec.type === 'scatter' && lines > 1 && !labelsInFirst && firstLine.some((v) => typeof v === 'number');

  const pos = Array.from({ length: len - first }, (_, j) => j + first);
  let categories = pos.map((j) => (labelsInFirst || xInFirst ? label(at(0, j)) : ''));
  if (!labelsInFirst && !xInFirst) {
    // A single column with names to its left (a list of products and prices) reads like Sheets: use them.
    categories = pos.map((j) => {
      if (!spec.byRow && cols === 1) {
        const r = rect.r0 + j;
        for (let c = rect.c0 - 1; c >= 0; c--) if (isText(values[toKey(r, c)])) return String(values[toKey(r, c)]);
        return String(r + 1);
      }
      return String(j - first + 1);
    });
  }
  const xs = pos.map((j) => (xInFirst ? (typeof at(0, j) === 'number' ? (at(0, j) as number) : null) : j - first + 1));
  const series: ChartSeries[] = [];
  for (let i = labelsInFirst || xInFirst ? 1 : 0; i < lines; i++) {
    const name = headerRow ? label(at(i, 0)) : spec.byRow ? `Fila ${rect.r0 + i + 1}` : `Columna ${toKey(0, rect.c0 + i).replace(/\d+$/, '')}`;
    series.push({ name: name || `Serie ${series.length + 1}`, values: pos.map((j) => (typeof at(i, j) === 'number' ? (at(i, j) as number) : null)) });
  }
  return { categories, xs, series: series.filter((s) => s.values.some((v) => v !== null)), numericX: xInFirst };
}

/** Round axis ticks covering [min, max]: 0, 5, 10… */
export function niceTicks(min: number, max: number, count = 5): number[] {
  if (!(Number.isFinite(min) && Number.isFinite(max))) return [0, 1];
  if (min === max) {
    const pad = Math.abs(min) || 1;
    [min, max] = [min - pad, max + pad];
  }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const ticks: number[] = [];
  for (let v = Math.floor(min / step) * step; v <= max + step * 1e-9; v += step) ticks.push(Math.abs(v) < step * 1e-9 ? 0 : +v.toPrecision(12));
  if (ticks[ticks.length - 1] < max) ticks.push(+(ticks[ticks.length - 1] + step).toPrecision(12));
  return ticks;
}

/** The block of filled cells around a cell, bounded by empty rows and columns (Excel's Ctrl+A). */
export function currentRegion(sheet: { cells: Record<string, { raw: string }> }, values: Record<string, Value>, at: Rect): Rect {
  const filled = (r: number, c: number) => r >= 0 && c >= 0 && (sheet.cells[toKey(r, c)]?.raw ?? '').trim() !== '' && values[toKey(r, c)] !== undefined;
  const rect = { ...at };
  for (let grew = true; grew; ) {
    grew = false;
    const rowHas = (r: number) => { for (let c = rect.c0 - 1; c <= rect.c1 + 1; c++) if (filled(r, c)) return true; return false; };
    const colHas = (c: number) => { for (let r = rect.r0 - 1; r <= rect.r1 + 1; r++) if (filled(r, c)) return true; return false; };
    if (rect.r0 > 0 && rowHas(rect.r0 - 1)) { rect.r0--; grew = true; }
    if (rowHas(rect.r1 + 1)) { rect.r1++; grew = true; }
    if (rect.c0 > 0 && colHas(rect.c0 - 1)) { rect.c0--; grew = true; }
    if (colHas(rect.c1 + 1)) { rect.c1++; grew = true; }
  }
  return rect;
}

/** A first choice of chart type for some data, as Sheets suggests one: lines for long series, columns otherwise. */
export function guessChartType(values: Record<string, Value>, rect: Rect): ChartType {
  const d = chartData(values, rect, { type: 'scatter' });
  if (d.numericX && d.series.length) return 'scatter';
  return rect.r1 - rect.r0 > 14 ? 'line' : 'column';
}

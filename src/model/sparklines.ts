// Minigráficos (sparklines): a small line, columns or win/loss bars inside a cell, drawn from a
// row or a column of numbers, like Excel's sparklines. A group pairs a block of data with a line
// of cells: each cell draws one row (or one column) of the data. Saved in the sheet's layout and
// written to Excel as real sparklines (io/xlsxSparklines.ts).
import { parseKey, toKey, type Rect } from './address';
import type { Value } from './types';

export type SparkType = 'line' | 'column' | 'winloss';

export interface SparkGroup {
  id: string;
  type: SparkType;
  /** The numbers, on the same sheet: "B2:M5". */
  data: string;
  /** Where they are drawn, one cell per row or column of the data: "N2:N5". */
  at: string;
  /** '#rrggbb'; the theme's accent when missing. */
  color?: string;
  /** Points marked on top: the highest and lowest values, the first and last, negatives in another color. */
  marks?: { high?: boolean; low?: boolean; first?: boolean; last?: boolean; negative?: boolean };
}

export const SPARK_COLORS = ['#1f77d0', '#2a9d55', '#d0632a', '#8a5cd0', '#c23b5a'];
export const NEGATIVE_COLOR = '#d13c3c';
export const MARK_COLOR = '#d0632a';

/** "B2:M5" → a rect (null if it isn't one range of this sheet, e.g. after its rows were deleted). */
export function rangeRect(ref: string): Rect | null {
  const m = /^\$?([A-Z]{1,3})\$?(\d+)(?::\$?([A-Z]{1,3})\$?(\d+))?$/i.exec(ref.trim());
  if (!m) return null;
  const a = parseKey(`${m[1].toUpperCase()}${m[2]}`), b = m[3] ? parseKey(`${m[3].toUpperCase()}${m[4]}`) : a;
  return { r0: Math.min(a.r, b.r), c0: Math.min(a.c, b.c), r1: Math.max(a.r, b.r), c1: Math.max(a.c, b.c) };
}

/** Where a new group goes: a column right of a table (one cell per row), right of a single row, or under a single column. */
export function defaultSpot(data: Rect): string {
  if (data.c0 === data.c1 && data.r0 !== data.r1) return toKey(data.r1 + 1, data.c0);
  const col = data.c1 + 1;
  return data.r0 === data.r1 ? toKey(data.r0, col) : `${toKey(data.r0, col)}:${toKey(data.r1, col)}`;
}

/** Each drawing cell with the block of data it draws. */
export function sparkCells(g: SparkGroup): { key: string; data: Rect }[] {
  const data = rangeRect(g.data), at = rangeRect(g.at);
  if (!data || !at || (at.r0 !== at.r1 && at.c0 !== at.c1)) return [];
  const cells: { r: number; c: number }[] = [];
  for (let r = at.r0; r <= at.r1; r++) for (let c = at.c0; c <= at.c1; c++) cells.push({ r, c });
  const rows = data.r1 - data.r0 + 1, cols = data.c1 - data.c0 + 1;
  if (cells.length === 1) return [{ key: toKey(cells[0].r, cells[0].c), data }];
  // One cell per row when the counts match (a column of cells beside a table), else one per column.
  const byRow = rows === cells.length && (at.c0 === at.c1 || cols !== cells.length);
  if (!byRow && cols !== cells.length) return [];
  return cells.map((p, i) => ({
    key: toKey(p.r, p.c),
    data: byRow ? { r0: data.r0 + i, r1: data.r0 + i, c0: data.c0, c1: data.c1 } : { r0: data.r0, r1: data.r1, c0: data.c0 + i, c1: data.c0 + i },
  }));
}

/** The numbers of a block, in order (null for blanks and text: a gap in the line). */
export function series(values: Record<string, Value>, rect: Rect): (number | null)[] {
  const out: (number | null)[] = [];
  for (let r = rect.r0; r <= rect.r1; r++)
    for (let c = rect.c0; c <= rect.c1; c++) {
      const v = values[toKey(r, c)];
      out.push(typeof v === 'number' && Number.isFinite(v) ? v : null);
    }
  return out;
}

export interface SparkShape {
  /** Polyline pieces (split at gaps), in a 0–1 box with y down. */
  lines: { x: number; y: number }[][];
  bars: { x: number; w: number; y: number; h: number; negative: boolean; i: number }[];
  /** Points to mark, by the kind of mark. */
  dots: { x: number; y: number; kind: 'high' | 'low' | 'first' | 'last' | 'negative'; i: number }[];
  /** Where 0 is (for columns and win/loss), in the same box. */
  zero: number | null;
}

/** The marks of a sparkline in a unit box: x from 0 to 1, y from 0 (top) to 1. */
export function sparkShape(xs: (number | null)[], type: SparkType, marks: SparkGroup['marks'] = {}): SparkShape {
  const n = xs.length;
  const nums = xs.filter((v): v is number => v !== null);
  const shape: SparkShape = { lines: [], bars: [], dots: [], zero: null };
  if (!n || !nums.length) return shape;
  let lo = Math.min(...nums), hi = Math.max(...nums);
  if (type !== 'line') {
    lo = Math.min(lo, 0);
    hi = Math.max(hi, 0);
  }
  if (type === 'winloss') {
    lo = -1;
    hi = 1;
  }
  const span = hi - lo || 1;
  const y = (v: number) => (hi === lo ? 0.5 : 1 - (v - lo) / span);
  const value = (v: number) => (type === 'winloss' ? Math.sign(v) : v);
  if (type === 'line') {
    const x = (i: number) => (n === 1 ? 0.5 : i / (n - 1));
    let piece: { x: number; y: number }[] = [];
    xs.forEach((v, i) => {
      if (v === null) {
        if (piece.length) shape.lines.push(piece);
        piece = [];
      } else piece.push({ x: x(i), y: y(v) });
    });
    if (piece.length) shape.lines.push(piece);
    const iHigh = xs.indexOf(Math.max(...nums)), iLow = xs.indexOf(Math.min(...nums));
    const first = xs.findIndex((v) => v !== null), last = n - 1 - [...xs].reverse().findIndex((v) => v !== null);
    const add = (i: number, kind: SparkShape['dots'][number]['kind']) => shape.dots.push({ x: x(i), y: y(xs[i]!), kind, i });
    if (marks.negative) xs.forEach((v, i) => v !== null && v < 0 && add(i, 'negative'));
    if (marks.first) add(first, 'first');
    if (marks.last) add(last, 'last');
    if (marks.low) add(iLow, 'low');
    if (marks.high) add(iHigh, 'high');
    return shape;
  }
  const zero = y(0);
  shape.zero = zero;
  const slot = 1 / n;
  xs.forEach((v, i) => {
    if (v === null || value(v) === 0) return;
    const top = Math.min(y(value(v)), zero), h = Math.abs(y(value(v)) - zero);
    shape.bars.push({ x: i * slot, w: slot, y: top, h, negative: v < 0, i });
  });
  return shape;
}

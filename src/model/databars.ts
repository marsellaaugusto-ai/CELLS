import { parseKey, rectLabel, type Rect } from './address';
import type { Value } from './types';
import { maxOf, minOf } from './extremes';

// Data bars: a bar inside each cell as long as its number, like Excel's and Sheets' conditional
// formatting. They are stored as Excel's own rules (in the sheet's conditional formatting), so the
// bars in a file opened from Excel show up here, and the ones made here travel back to Excel.

export const DATA_BAR_COLORS = [
  { name: 'Azul', argb: 'FF638EC6' },
  { name: 'Verde', argb: 'FF63C384' },
  { name: 'Rojo', argb: 'FFFF555A' },
  { name: 'Naranja', argb: 'FFFFB628' },
  { name: 'Celeste', argb: 'FF008AEF' },
  { name: 'Violeta', argb: 'FFD6007B' },
];

interface DataBarRule {
  type: 'dataBar';
  color?: { argb?: string };
  cfvo?: { type: string; value?: number }[];
  [k: string]: unknown;
}
interface CfBlock {
  ref: string;
  rules: (DataBarRule | { type: string })[];
}

const isBlock = (x: unknown): x is CfBlock => !!x && typeof (x as CfBlock).ref === 'string' && Array.isArray((x as CfBlock).rules);
const isBar = (r: { type: string }): r is DataBarRule => r.type === 'dataBar';

/** The rects of a reference like "B2:B9 D2:D9". */
function rectsOf(ref: string): Rect[] {
  return ref.split(/\s+/).filter(Boolean).map((part) => {
    const [a, b = a] = part.replace(/\$/g, '').split(':');
    const p = parseKey(a), q = parseKey(b);
    return { r0: Math.min(p.r, q.r), c0: Math.min(p.c, q.c), r1: Math.max(p.r, q.r), c1: Math.max(p.c, q.c) };
  });
}

const overlaps = (a: Rect, b: Rect) => a.r0 <= b.r1 && b.r0 <= a.r1 && a.c0 <= b.c1 && b.c0 <= a.c1;

export function addDataBar(conditional: unknown[] | undefined, rect: Rect, argb: string): unknown[] {
  const rest = removeDataBars(conditional, rect);
  const priority = 1 + Math.max(0, ...rest.filter(isBlock).flatMap((b) => b.rules.map((r) => Number((r as { priority?: number }).priority) || 0)));
  return [
    ...rest,
    { ref: rectLabel(rect), rules: [{ type: 'dataBar', priority, gradient: true, cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb } }] },
  ];
}

/** Drops the data bar rules that touch the rect (other conditional formats stay). */
export function removeDataBars(conditional: unknown[] | undefined, rect: Rect): unknown[] {
  return (conditional ?? []).flatMap((block) => {
    if (!isBlock(block) || !rectsOf(block.ref).some((r) => overlaps(r, rect))) return [block];
    const rules = block.rules.filter((r) => !isBar(r));
    return rules.length ? [{ ...block, rules }] : [];
  });
}

export interface DataBar {
  /** Where the bar starts and how wide it is, as fractions of the cell width. */
  left: number;
  width: number;
  color: string;
  negative: boolean;
}

/** The bar to draw in each cell that has one. */
export function dataBars(conditional: unknown[] | undefined, values: Record<string, Value>): Map<string, DataBar> {
  const out = new Map<string, DataBar>();
  for (const block of conditional ?? []) {
    if (!isBlock(block)) continue;
    const rule = block.rules.find(isBar);
    if (!rule) continue;
    const keys: string[] = [];
    for (const r of rectsOf(block.ref)) {
      // Large references (whole columns) only look at the cells that hold numbers.
      for (const key of Object.keys(values)) {
        const p = parseKey(key);
        if (p.r >= r.r0 && p.r <= r.r1 && p.c >= r.c0 && p.c <= r.c1 && typeof values[key] === 'number') keys.push(key);
      }
    }
    if (!keys.length) continue;
    const nums = keys.map((k) => values[k] as number);
    const pick = (cfvo: { type: string; value?: number } | undefined, fallback: number, lo: number, hi: number) => {
      if (!cfvo) return fallback;
      if (cfvo.type === 'num' && typeof cfvo.value === 'number') return cfvo.value;
      if (cfvo.type === 'percent' && typeof cfvo.value === 'number') return lo + ((hi - lo) * cfvo.value) / 100;
      return fallback;
    };
    const dataMin = minOf(nums), dataMax = maxOf(nums);
    let min = pick(rule.cfvo?.[0], dataMin, dataMin, dataMax), max = pick(rule.cfvo?.[1], dataMax, dataMin, dataMax);
    const argb = rule.color?.argb ?? 'FF638EC6';
    const color = `#${argb.slice(-6)}`;
    if (min < 0 || max <= 0) {
      // Negative numbers: an axis inside the cell, bars to its left in red and to its right in color.
      min = Math.min(min, 0);
      max = Math.max(max, 0);
      const span = max - min || 1, axis = -min / span;
      keys.forEach((k, i) => {
        const v = nums[i];
        const w = Math.min(1, Math.abs(v) / span);
        out.set(k, v < 0 ? { left: axis - w, width: w, color: '#FF0000', negative: true } : { left: axis, width: w, color, negative: false });
      });
    } else {
      // All positive: as in Excel, the smallest still shows a short bar.
      const lo = Math.min(min, 0), span = max - lo || 1;
      keys.forEach((k, i) => out.set(k, { left: 0, width: Math.max(0.03, Math.min(1, (nums[i] - lo) / span)), color, negative: false }));
    }
  }
  return out;
}

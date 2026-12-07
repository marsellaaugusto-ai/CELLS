import { parseKey, rectLabel, type Rect } from './address';
import type { Value } from './types';

// Color scales: each cell's background goes from one color (smallest number) to another
// (largest), like Excel's and Sheets' conditional formatting. A heat map of a plate, a flow field.
// Stored as Excel's own rules, next to the data bars (databars.ts), so they round-trip to Excel.

export interface ScalePreset {
  name: string;
  /** Two or three colors (ARGB), from the smallest value to the largest. */
  colors: string[];
}

export const COLOR_SCALES: ScalePreset[] = [
  { name: 'Frío → calor', colors: ['FF2C7BB6', 'FFFFFFBF', 'FFD7191C'] },
  { name: 'Blanco → rojo', colors: ['FFFFFFFF', 'FFF8696B'] },
  { name: 'Verde → rojo', colors: ['FF63BE7B', 'FFFFEB84', 'FFF8696B'] },
  { name: 'Blanco → azul', colors: ['FFFFFFFF', 'FF5A8AC6'] },
];

interface Cfvo {
  type: string;
  value?: number;
}
interface ScaleRule {
  type: 'colorScale';
  cfvo?: Cfvo[];
  color?: { argb?: string }[];
  [k: string]: unknown;
}
interface CfBlock {
  ref: string;
  rules: { type: string }[];
}

const isBlock = (x: unknown): x is CfBlock => !!x && typeof (x as CfBlock).ref === 'string' && Array.isArray((x as CfBlock).rules);
const isScale = (r: { type: string }): r is ScaleRule => r.type === 'colorScale';

function rectsOf(ref: string): Rect[] {
  return ref.split(/\s+/).filter(Boolean).map((part) => {
    const [a, b = a] = part.replace(/\$/g, '').split(':');
    const p = parseKey(a), q = parseKey(b);
    return { r0: Math.min(p.r, q.r), c0: Math.min(p.c, q.c), r1: Math.max(p.r, q.r), c1: Math.max(p.c, q.c) };
  });
}

const overlaps = (a: Rect, b: Rect) => a.r0 <= b.r1 && b.r0 <= a.r1 && a.c0 <= b.c1 && b.c0 <= a.c1;

export function addColorScale(conditional: unknown[] | undefined, rect: Rect, preset: ScalePreset): unknown[] {
  const rest = removeColorScales(conditional, rect);
  const priority = 1 + Math.max(0, ...rest.filter(isBlock).flatMap((b) => b.rules.map((r) => Number((r as { priority?: number }).priority) || 0)));
  const cfvo = preset.colors.length === 3 ? [{ type: 'min' }, { type: 'percentile', value: 50 }, { type: 'max' }] : [{ type: 'min' }, { type: 'max' }];
  return [...rest, { ref: rectLabel(rect), rules: [{ type: 'colorScale', priority, cfvo, color: preset.colors.map((argb) => ({ argb })) }] }];
}

/** Drops the color scales that touch the rect (other conditional formats stay). */
export function removeColorScales(conditional: unknown[] | undefined, rect: Rect): unknown[] {
  return (conditional ?? []).flatMap((block) => {
    if (!isBlock(block) || !rectsOf(block.ref).some((r) => overlaps(r, rect))) return [block];
    const rules = block.rules.filter((r) => !isScale(r));
    return rules.length ? [{ ...block, rules }] : [];
  });
}

const rgb = (argb: string) => [0, 2, 4].map((i) => parseInt(argb.slice(-6).slice(i, i + 2), 16));

function mix(a: number[], b: number[], t: number) {
  return a.map((x, i) => Math.round(x + (b[i] - x) * t));
}

/** Where a threshold sits, given the block's numbers sorted. */
function threshold(cfvo: Cfvo | undefined, sorted: number[], fallback: number) {
  if (!cfvo) return fallback;
  const lo = sorted[0], hi = sorted[sorted.length - 1];
  switch (cfvo.type) {
    case 'min': return lo;
    case 'max': return hi;
    case 'num': return typeof cfvo.value === 'number' ? cfvo.value : fallback;
    case 'percent': return typeof cfvo.value === 'number' ? lo + ((hi - lo) * cfvo.value) / 100 : fallback;
    case 'percentile': {
      if (typeof cfvo.value !== 'number') return fallback;
      const h = ((sorted.length - 1) * cfvo.value) / 100, i = Math.floor(h);
      return sorted[i] + (h - i) * ((sorted[i + 1] ?? sorted[i]) - sorted[i]);
    }
    default: return fallback;
  }
}

export interface ScaleColor {
  background: string;
  /** Dark or light text, whichever reads better on the background. */
  color: string;
}

/** The background each cell under a color scale takes. */
export function colorScales(conditional: unknown[] | undefined, values: Record<string, Value>): Map<string, ScaleColor> {
  const out = new Map<string, ScaleColor>();
  for (const block of conditional ?? []) {
    if (!isBlock(block)) continue;
    const rule = block.rules.find(isScale);
    const colors = rule?.color?.map((c) => rgb(c.argb ?? 'FFFFFFFF')) ?? [];
    if (!rule || colors.length < 2) continue;
    const keys: string[] = [];
    for (const r of rectsOf(block.ref))
      for (const key of Object.keys(values)) {
        const p = parseKey(key);
        if (p.r >= r.r0 && p.r <= r.r1 && p.c >= r.c0 && p.c <= r.c1 && typeof values[key] === 'number') keys.push(key);
      }
    if (!keys.length) continue;
    const sorted = keys.map((k) => values[k] as number).sort((a, b) => a - b);
    const stops = colors.map((_, i) => threshold(rule.cfvo?.[i], sorted, i === 0 ? sorted[0] : sorted[sorted.length - 1]));
    for (const k of keys) {
      const v = values[k] as number;
      let c = colors[colors.length - 1];
      if (v <= stops[0]) c = colors[0];
      else
        for (let i = 1; i < stops.length; i++)
          if (v <= stops[i]) {
            const span = stops[i] - stops[i - 1];
            c = mix(colors[i - 1], colors[i], span > 0 ? (v - stops[i - 1]) / span : 1);
            break;
          }
      const light = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] > 150;
      out.set(k, { background: `rgb(${c.join(',')})`, color: light ? '#1b1b1b' : '#ffffff' });
    }
  }
  return out;
}

import { parseKey, rectLabel, toKey, type Rect } from './address';
import type { Value } from './types';

// Conditional formatting, rule by rule. Rules are kept in Excel's own shape (the one ExcelJS reads
// and writes) so a book goes to Excel and back, with a few Cells-only fields (cells…) that Excel
// ignores: a scale with more than three colors, a palette, a group of bands, the formula as typed.
// The order is Excel's: the lowest `priority` first. Every rule that matches paints its part (the
// first one wins where two paint the same thing), and «Parar si se cumple» stops the ones below.

export interface Cfvo {
  /** min, max, num, percent, percentile, formula (Excel's names). */
  type: string;
  value?: number | string;
}

export interface CfStyle {
  fill?: { type: 'pattern'; pattern: 'solid'; bgColor: { argb: string }; fgColor?: { argb: string } };
  font?: { color?: { argb: string }; bold?: boolean; italic?: boolean; strike?: boolean };
}

export interface CfRule {
  type: string;
  priority: number;
  stopIfTrue?: boolean;
  /** colorScale */
  cfvo?: Cfvo[];
  color?: { argb?: string }[];
  /** cellIs: greaterThan, lessThan, between, notBetween, equal, notEqual, greaterThanOrEqual, lessThanOrEqual */
  operator?: string;
  /** cellIs and expression: Excel formulas without "=", relative to the block's top-left cell. */
  formulae?: (string | number)[];
  style?: CfStyle;
  /** top10 */
  rank?: number;
  percent?: boolean;
  bottom?: boolean;
  /** aboveAverage (true unless false) */
  aboveAverage?: boolean;
  /** Cells only: the colors of a scale between its stops, when there are more than Excel keeps. */
  cellsColors?: string[];
  /** Cells only: the palette's name, to show it. */
  cellsPalette?: string;
  /** Cells only: bands made together share this id and show as one rule. */
  cellsBand?: string;
  cellsBandIndex?: number;
  /** Cells only: what an expression rule means (duplicates, text…), and the formula as typed. */
  cellsKind?: string;
  cellsText?: string;
}

export interface CfBlock {
  ref: string;
  rules: CfRule[];
}

export const isBlock = (x: unknown): x is CfBlock => !!x && typeof (x as CfBlock).ref === 'string' && Array.isArray((x as CfBlock).rules);

export function rectsOf(ref: string): Rect[] {
  const end = (t: string, last: boolean) => {
    // A whole column (A:A) or row (3:3) reaches the sheet's edge.
    const m = /^([A-Z]*)(\d*)$/i.exec(t);
    if (!m || (!m[1] && !m[2])) return null;
    const p = m[1] && m[2] ? parseKey(t.toUpperCase()) : null;
    return {
      r: p ? p.r : m[2] ? Number(m[2]) - 1 : last ? 1048575 : 0,
      c: p ? p.c : m[1] ? parseKey(`${m[1].toUpperCase()}1`).c : last ? 16383 : 0,
    };
  };
  return ref.split(/[\s,]+/).filter(Boolean).flatMap((part) => {
    const [a, b = a] = part.replace(/\$/g, '').split(':');
    const p = end(a, false), q = end(b, true);
    if (!p || !q) return [];
    return [{ r0: Math.min(p.r, q.r), c0: Math.min(p.c, q.c), r1: Math.max(p.r, q.r), c1: Math.max(p.c, q.c) }];
  });
}
export const overlaps = (a: Rect, b: Rect) => a.r0 <= b.r1 && b.r0 <= a.r1 && a.c0 <= b.c1 && b.c0 <= a.c1;

/** A rule with where it lives: block index, rule index. */
export interface Placed {
  block: number;
  index: number;
  ref: string;
  rule: CfRule;
}

/** Every rule, the first to apply first (lowest priority number). */
export function orderedRules(conditional: unknown[] | undefined): Placed[] {
  const out: Placed[] = [];
  (conditional ?? []).forEach((b, block) => {
    if (isBlock(b)) b.rules.forEach((rule, index) => out.push({ block, index, ref: b.ref, rule }));
  });
  return out.sort((a, b) => (a.rule.priority ?? 0) - (b.rule.priority ?? 0) || a.block - b.block || a.index - b.index);
}

// ---------------------------------------------------------------------------------------------
// Palettes. Sequential ones go from light to dark in a single hue or a perceptual ramp; diverging
// ones have two hues and a neutral middle, for data with a meaningful center (0, a target).

export interface Palette {
  name: string;
  kind: 'secuencial' | 'divergente' | 'clásica';
  colors: string[]; // RRGGBB
}

export const PALETTES: Palette[] = [
  { name: 'Viridis', kind: 'secuencial', colors: ['440154', '443983', '31688E', '21918C', '35B779', '90D743', 'FDE725'] },
  { name: 'Magma', kind: 'secuencial', colors: ['000004', '2C115F', '721F81', 'B73779', 'F1605D', 'FEB078', 'FCFDBF'] },
  { name: 'Cividis', kind: 'secuencial', colors: ['00204D', '2C3D6B', '575C6E', '7C7B78', 'A69D75', 'D3C164', 'FFEA46'] },
  { name: 'Azules', kind: 'secuencial', colors: ['F7FBFF', 'DEEBF7', 'C6DBEF', '9ECAE1', '6BAED6', '3182BD', '08519C'] },
  { name: 'Azul ↔ rojo', kind: 'divergente', colors: ['2166AC', '67A9CF', 'D1E5F0', 'F7F7F7', 'FDDBC7', 'EF8A62', 'B2182B'] },
  { name: 'Morado ↔ verde', kind: 'divergente', colors: ['762A83', 'AF8DC3', 'E7D4E8', 'F7F7F7', 'D9F0D3', '7FBF7B', '1B7837'] },
  { name: 'Marrón ↔ turquesa', kind: 'divergente', colors: ['8C510A', 'D8B365', 'F6E8C3', 'F5F5F5', 'C7EAE5', '5AB4AC', '01665E'] },
  { name: 'Frío → calor', kind: 'clásica', colors: ['2C7BB6', 'FFFFBF', 'D7191C'] },
  { name: 'Verde → rojo', kind: 'clásica', colors: ['63BE7B', 'FFEB84', 'F8696B'] },
  { name: 'Blanco → rojo', kind: 'clásica', colors: ['FFFFFF', 'F8696B'] },
];
export const paletteNamed = (name: string | undefined) => PALETTES.find((p) => p.name === name);

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [0, 2, 4].map((i) => parseInt(hex.slice(-6).slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => a.map((x, i) => Math.round(x + (b[i] - x) * t)) as RGB;

/** The color at t ∈ [0, 1] along a list of colors spread evenly. */
export function along(colors: string[], t: number): RGB {
  const c = colors.map(rgb);
  if (c.length === 1) return c[0];
  const s = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0)) * (c.length - 1);
  const i = Math.min(c.length - 2, Math.floor(s));
  return mix(c[i], c[i + 1], s - i);
}

/** Black or white text, whichever reads better on the background. */
export const inkOn = ([r, g, b]: RGB) => (0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#1b1b1b' : '#ffffff');
export const css = (c: RGB) => `rgb(${c.join(',')})`;

// ---------------------------------------------------------------------------------------------
// Making rules.

export type StopKind = 'min' | 'max' | 'num' | 'percentile' | 'percent' | 'formula';
export interface StopSpec {
  kind: StopKind;
  value?: number | string;
}

/**
 * A color scale from a palette. Ends: min/max, a number, a percentile or a formula. A diverging
 * palette may get a center (a number, or a formula): the neutral color sits there.
 */
export function scaleRule(palette: Palette, low: StopSpec = { kind: 'min' }, high: StopSpec = { kind: 'max' }, center?: StopSpec): Omit<CfRule, 'priority'> {
  const cf = (s: StopSpec): Cfvo => (s.kind === 'formula' ? { type: 'formula', value: String(s.value ?? '').replace(/^=/, '') } : s.value === undefined ? { type: s.kind } : { type: s.kind, value: s.value });
  const hex = palette.colors;
  const mid = center ?? (hex.length > 2 ? { kind: 'percentile' as const, value: 50 } : undefined);
  const cfvo = mid ? [cf(low), cf(mid), cf(high)] : [cf(low), cf(high)];
  const color = (mid ? [hex[0], hex[(hex.length - 1) >> 1], hex[hex.length - 1]] : [hex[0], hex[hex.length - 1]]).map((h) => ({ argb: `FF${h}` }));
  return { type: 'colorScale', cfvo, color, ...(hex.length > color.length ? { cellsColors: hex } : {}), cellsPalette: palette.name };
}

/** A custom scale: any number of stops, each with its own color (Excel keeps three of them). */
export function customScale(stops: { at: StopSpec; color: string }[]): Omit<CfRule, 'priority'> {
  return {
    type: 'colorScale',
    cfvo: stops.map(({ at }) => (at.kind === 'formula' ? { type: 'formula', value: String(at.value ?? '').replace(/^=/, '') } : at.value === undefined ? { type: at.kind } : { type: at.kind, value: at.value })),
    color: stops.map((s) => ({ argb: `FF${s.color.replace('#', '')}` })),
  };
}

export const fillStyle = (bg: string, ink?: string, bold = false): CfStyle => ({
  fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: `FF${bg}` }, fgColor: { argb: `FF${bg}` } },
  ...(ink || bold ? { font: { ...(ink ? { color: { argb: `FF${ink}` } } : {}), ...(bold ? { bold } : {}) } } : {}),
});

export const STYLES: { name: string; style: CfStyle }[] = [
  { name: 'Rojo claro, texto rojo', style: fillStyle('FFC7CE', '9C0006') },
  { name: 'Amarillo, texto marrón', style: fillStyle('FFEB9C', '9C5700') },
  { name: 'Verde claro, texto verde', style: fillStyle('C6EFCE', '006100') },
  { name: 'Azul claro, texto azul', style: fillStyle('DDEBF7', '1F4E78') },
  { name: 'Solo texto rojo en negrita', style: { font: { color: { argb: 'FFC00000' }, bold: true } } },
  { name: 'Tachado y gris', style: { font: { color: { argb: 'FF808080' }, strike: true } } },
];

/** Bands: thresholds t1 < t2 < … cut the numbers into n + 1 bands, each with its color. */
export function bandRules(thresholds: number[], colors: string[], id: string): Omit<CfRule, 'priority'>[] {
  const t = [...thresholds].sort((a, b) => a - b);
  const n = t.length + 1;
  const pick = (i: number) => {
    const c = along(colors, n === 1 ? 0.5 : i / (n - 1));
    return c.map((x) => x.toString(16).padStart(2, '0')).join('').toUpperCase();
  };
  return Array.from({ length: n }, (_, i) => {
    const bg = pick(i);
    const style = { ...fillStyle(bg), font: { color: { argb: inkOn(rgb(bg)) === '#ffffff' ? 'FFFFFFFF' : 'FF1B1B1B' } } };
    const base = { type: 'cellIs', style, cellsBand: id, cellsBandIndex: i };
    if (i === 0) return { ...base, operator: 'lessThan', formulae: [t[0]] };
    if (i === n - 1) return { ...base, operator: 'greaterThanOrEqual', formulae: [t[n - 2]] };
    return { ...base, operator: 'between', formulae: [t[i - 1], t[i]] };
    // Excel's between includes both ends: the bands go from the top down, so a value on a cut
    // (20) is taken by the band that starts there before the one that ends there.
  }).reverse();
}

/** Rules that are formulas underneath, with a name: duplicates, text, errors, blanks, outliers. */
export function kindRule(kind: 'duplicados' | 'unicos' | 'texto' | 'errores' | 'vacias' | 'atipicos', rect: Rect, style: CfStyle, text = ''): Omit<CfRule, 'priority'> {
  const tl = toKey(rect.r0, rect.c0);
  const abs = `$${rectLabel(rect).replace(/([A-Z]+)(\d+)/g, '$1$$$2').replace(':', ':$')}`;
  const quoted = `"${text.replace(/"/g, '""')}"`;
  const f = {
    duplicados: `COUNTIF(${abs},${tl})>1`,
    unicos: `COUNTIF(${abs},${tl})=1`,
    texto: `ISNUMBER(SEARCH(${quoted},${tl}))`,
    errores: `ISERROR(${tl})`,
    vacias: `LEN(TRIM(${tl}))=0`,
    // Farther from the mean than k standard deviations (k in `text`, 2 when not given).
    atipicos: `AND(ISNUMBER(${tl}),ABS(${tl}-AVERAGE(${abs}))>${text || 2}*STDEV(${abs}))`,
  }[kind];
  return { type: 'expression', formulae: [f], style, cellsKind: kind, ...(kind === 'texto' || kind === 'atipicos' ? { cellsText: text || '2' } : {}) };
}

/** Adds rules for a block, below the existing ones (or on top, with first = true). */
export function addRules(conditional: unknown[] | undefined, rect: Rect, rules: Omit<CfRule, 'priority'>[], first = false): unknown[] {
  const all = orderedRules(conditional);
  const top = Math.max(0, ...all.map((p) => p.rule.priority ?? 0));
  const numbered = rules.map((r, i) => ({ ...r, priority: first ? i + 1 : top + i + 1 }));
  // Putting rules first moves the others down.
  const shifted = first ? renumber(conditional, (p) => (p ?? 0) + rules.length) : (conditional ?? []);
  return [...shifted, { ref: rectLabel(rect), rules: numbered }];
}

function renumber(conditional: unknown[] | undefined, f: (p: number | undefined) => number): unknown[] {
  return (conditional ?? []).map((b) => (isBlock(b) ? { ...b, rules: b.rules.map((r) => ({ ...r, priority: f(r.priority) })) } : b));
}

/** The rules a whole band group or a single rule covers, by its first rule's place. */
function groupOf(all: Placed[], at: Placed): Placed[] {
  return at.rule.cellsBand ? all.filter((p) => p.rule.cellsBand === at.rule.cellsBand) : [at];
}

/** Moves a rule (and its band group) one place up or down in the order. */
export function moveRule(conditional: unknown[] | undefined, at: { block: number; index: number }, dir: -1 | 1): unknown[] {
  const all = orderedRules(conditional);
  const groups: Placed[][] = [];
  for (const p of all) if (!groups.some((g) => g.includes(p))) groups.push(groupOf(all, p));
  const i = groups.findIndex((g) => g.some((p) => p.block === at.block && p.index === at.index));
  const j = i + dir;
  if (i < 0 || j < 0 || j >= groups.length) return conditional ?? [];
  [groups[i], groups[j]] = [groups[j], groups[i]];
  const prio = new Map<string, number>();
  let n = 1;
  for (const g of groups) for (const p of g) prio.set(`${p.block}.${p.index}`, n++);
  return (conditional ?? []).map((b, bi) => (isBlock(b) ? { ...b, rules: b.rules.map((r, ri) => ({ ...r, priority: prio.get(`${bi}.${ri}`) ?? r.priority })) } : b));
}

/** Changes one rule (and its band group, for stopIfTrue). */
export function patchRule(conditional: unknown[] | undefined, at: { block: number; index: number }, patch: Partial<CfRule>): unknown[] {
  const all = orderedRules(conditional);
  const me = all.find((p) => p.block === at.block && p.index === at.index);
  if (!me) return conditional ?? [];
  const targets = new Set(groupOf(all, me).map((p) => `${p.block}.${p.index}`));
  return (conditional ?? []).map((b, bi) => (isBlock(b) ? { ...b, rules: b.rules.map((r, ri) => (targets.has(`${bi}.${ri}`) ? { ...r, ...patch } : r)) } : b));
}

/** Removes a rule (and its band group); a block left without rules goes too. */
export function removeRule(conditional: unknown[] | undefined, at: { block: number; index: number }): unknown[] {
  const all = orderedRules(conditional);
  const me = all.find((p) => p.block === at.block && p.index === at.index);
  if (!me) return conditional ?? [];
  const gone = new Set(groupOf(all, me).map((p) => `${p.block}.${p.index}`));
  return (conditional ?? []).flatMap((b, bi) => {
    if (!isBlock(b)) return [b];
    const rules = b.rules.filter((_, ri) => !gone.has(`${bi}.${ri}`));
    return rules.length ? [{ ...b, rules }] : [];
  });
}

// ---------------------------------------------------------------------------------------------
// What each rule does, in words (the list in the Formato panel).

const OPS: Record<string, string> = {
  greaterThan: 'mayor que', lessThan: 'menor que', greaterThanOrEqual: 'mayor o igual que', lessThanOrEqual: 'menor o igual que',
  equal: 'igual a', notEqual: 'distinto de', between: 'entre', notBetween: 'fuera de',
};
const num = (v: unknown) => {
  if (typeof v === 'number') return v.toLocaleString('es');
  const t = String(v ?? '');
  // A number written as text stays a number; anything else unquoted is a formula.
  if (t.trim() !== '' && Number.isFinite(Number(t))) return Number(t).toLocaleString('es');
  return /^".*"$/.test(t) ? `«${t.slice(1, -1)}»` : `=${t}`;
};
const stopText = (c: Cfvo | undefined) => !c ? '' : c.type === 'min' ? 'mínimo' : c.type === 'max' ? 'máximo' : c.type === 'percentile' ? `percentil ${num(c.value)}` : c.type === 'percent' ? `${num(c.value)} %` : c.type === 'formula' ? `=${c.value}` : num(c.value);

export function describe(rule: CfRule, group: CfRule[] = [rule]): string {
  switch (rule.type) {
    case 'colorScale': {
      const n = rule.cellsColors?.length ?? rule.color?.length ?? 0;
      const ends = (rule.cfvo ?? []).map(stopText).join(' · ');
      return `Escala ${rule.cellsPalette ?? `de ${n} colores`} (${ends})`;
    }
    case 'dataBar':
      return 'Barras de datos';
    case 'cellIs':
      if (rule.cellsBand) return `Bandas: ${group.length} tramos, cortes en ${[...new Set(group.flatMap((r) => (r.formulae ?? []).map(Number)))].sort((a, b) => a - b).map(num).join('; ')}`;
      return `Valor ${OPS[rule.operator ?? ''] ?? rule.operator} ${(rule.formulae ?? []).map(num).join(' y ')}`;
    case 'expression':
      switch (rule.cellsKind) {
        case 'duplicados': return 'Valores repetidos';
        case 'unicos': return 'Valores que no se repiten';
        case 'texto': return `Texto que contiene «${rule.cellsText ?? ''}»`;
        case 'errores': return 'Celdas con error';
        case 'vacias': return 'Celdas vacías';
        case 'atipicos': return `Atípicos: a más de ${num(rule.cellsText ?? '2')} desvíos del promedio`;
        default: return `Fórmula: =${rule.cellsText ?? rule.formulae?.[0] ?? ''}`;
      }
    case 'top10':
      return `Los ${rule.rank ?? 10}${rule.percent ? ' %' : ''} ${rule.bottom ? 'menores' : 'mayores'}`;
    case 'aboveAverage':
      return rule.aboveAverage === false ? 'Debajo del promedio' : 'Sobre el promedio';
    default:
      return `Regla de Excel (${rule.type})`;
  }
}

// ---------------------------------------------------------------------------------------------
// Applying the rules.

export interface Look {
  background?: string;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  strike?: boolean;
  /** Painted by a color scale (a cell with its own fill keeps it, as before). */
  scale?: boolean;
}

/**
 * Formula results the engine worked out for the rules (see condEval.ts): "b.r.A1" → the rule's
 * formula at that cell; "b.r#i" → stop i of a scale given by a formula.
 */
export type CondValues = Record<string, Value>;

const truthy = (v: Value | undefined) => (typeof v === 'boolean' ? v : typeof v === 'number' ? v !== 0 : false);

function keysIn(ref: string, cells: string[]): string[] {
  const rects = rectsOf(ref);
  return cells.filter((k) => {
    const p = parseKey(k);
    return rects.some((r) => p.r >= r.r0 && p.r <= r.r1 && p.c >= r.c0 && p.c <= r.c1);
  });
}

/** Where a scale's stop sits among the block's numbers. */
function stopValue(c: Cfvo | undefined, sorted: number[], fallback: number, formula: Value | undefined): number {
  if (!c) return fallback;
  const lo = sorted[0], hi = sorted[sorted.length - 1];
  const v = typeof c.value === 'string' ? Number(c.value) : c.value;
  switch (c.type) {
    case 'min': return lo;
    case 'max': return hi;
    case 'num': return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
    case 'percent': return typeof v === 'number' ? lo + ((hi - lo) * v) / 100 : fallback;
    case 'percentile': {
      if (typeof v !== 'number') return fallback;
      const h = ((sorted.length - 1) * v) / 100, i = Math.floor(h);
      return sorted[i] + (h - i) * ((sorted[i + 1] ?? sorted[i]) - sorted[i]);
    }
    case 'formula': return typeof formula === 'number' ? formula : fallback;
    default: return fallback;
  }
}

export interface ScaleStops {
  /** The value at each stop, and the colors between them (cellsColors spread over the stops). */
  at: number[];
  colors: string[];
  /** The color of a value. */
  paint(v: number): RGB;
}

/** A scale rule worked out on its block's numbers. */
export function scaleStops(rule: CfRule, sorted: number[], formulaAt: (i: number) => Value | undefined): ScaleStops | null {
  const colors = rule.color?.map((c) => (c.argb ?? 'FFFFFFFF').slice(-6)) ?? [];
  if (colors.length < 2 || !sorted.length) return null;
  const at = colors.map((_, i) => stopValue(rule.cfvo?.[i], sorted, i === 0 ? sorted[0] : sorted[sorted.length - 1], formulaAt(i)));
  // With more colors than stops (a palette), each segment between stops gets its share of them.
  const full = rule.cellsColors && rule.cellsColors.length > colors.length ? rule.cellsColors : null;
  // Every stop at the same value (a scale read from edges that are all equal): nothing to tell
  // apart, so every cell gets the middle color instead of a leftover of a few thousandths
  // painting itself as the top of the scale.
  const flat = at.every((x) => Math.abs(x - at[0]) <= 1e-12 * Math.max(1, Math.abs(at[0])));
  const paint = (v: number): RGB => {
    if (flat) return full ? along(full, 0.5) : colors.length > 2 ? rgb(colors[Math.floor(colors.length / 2)]) : mix(rgb(colors[0]), rgb(colors[1]), 0.5);
    if (!(v > at[0])) return full ? along(full, 0) : rgb(colors[0]);
    for (let i = 1; i < at.length; i++)
      if (v <= at[i]) {
        const span = at[i] - at[i - 1];
        const f = span > 0 ? (v - at[i - 1]) / span : 1;
        return full ? along(full, (i - 1 + f) / (at.length - 1)) : mix(rgb(colors[i - 1]), rgb(colors[i]), f);
      }
    return full ? along(full, 1) : rgb(colors[colors.length - 1]);
  };
  return { at, colors: full ?? colors, paint };
}

function matches(rule: CfRule, v: Value | undefined, ctx: { sorted: number[]; formula: (i: number) => Value | undefined }): boolean {
  switch (rule.type) {
    case 'cellIs': {
      if (typeof v !== 'number' && typeof v !== 'string') return false;
      const f = (i: number) => {
        const x = ctx.formula(i);
        return typeof x === 'number' || typeof x === 'string' ? x : (rule.formulae?.[i] as number | string | undefined);
      };
      const a = f(0), b = f(1);
      const cmp = (x: Value | undefined, y: number | string | undefined) => {
        if (typeof x === 'number' && typeof y === 'number') return x - y;
        if (typeof x === 'number' && typeof y === 'string' && y.trim() !== '' && Number.isFinite(Number(y))) return x - Number(y);
        return String(x ?? '').toLowerCase().localeCompare(String(y ?? '').replace(/^"|"$/g, '').toLowerCase());
      };
      switch (rule.operator) {
        case 'greaterThan': return cmp(v, a) > 0;
        case 'lessThan': return cmp(v, a) < 0;
        case 'greaterThanOrEqual': return cmp(v, a) >= 0;
        case 'lessThanOrEqual': return cmp(v, a) <= 0;
        case 'equal': return cmp(v, a) === 0;
        case 'notEqual': return cmp(v, a) !== 0;
        case 'between': return cmp(v, Math.min(Number(a), Number(b))) >= 0 && cmp(v, Math.max(Number(a), Number(b))) <= 0;
        case 'notBetween': return cmp(v, Math.min(Number(a), Number(b))) < 0 || cmp(v, Math.max(Number(a), Number(b))) > 0;
        default: return false;
      }
    }
    case 'expression':
      return truthy(ctx.formula(0));
    case 'top10': {
      if (typeof v !== 'number' || !ctx.sorted.length) return false;
      const n = ctx.sorted.length;
      const k = Math.max(1, Math.min(n, rule.percent ? Math.floor((n * (rule.rank ?? 10)) / 100) : (rule.rank ?? 10)));
      return rule.bottom ? v <= ctx.sorted[k - 1] : v >= ctx.sorted[n - k];
    }
    case 'aboveAverage': {
      if (typeof v !== 'number' || !ctx.sorted.length) return false;
      const m = ctx.sorted.reduce((s, x) => s + x, 0) / ctx.sorted.length;
      return rule.aboveAverage === false ? v < m : v > m;
    }
    default:
      return false;
  }
}

function lookOf(style: CfStyle | undefined): Look {
  const bg = style?.fill?.bgColor?.argb ?? style?.fill?.fgColor?.argb;
  const font = style?.font;
  return {
    ...(bg ? { background: `#${bg.slice(-6)}` } : {}),
    ...(font?.color?.argb ? { color: `#${font.color.argb.slice(-6)}` } : {}),
    ...(font?.bold ? { bold: true } : {}),
    ...(font?.italic ? { italic: true } : {}),
    ...(font?.strike ? { strike: true } : {}),
  };
}

/**
 * The look each cell takes from its rules, in order: a matching rule fills in what no earlier rule
 * set (background, text color, bold…), and one marked «Parar si se cumple» ends the list for that
 * cell. Data bars are drawn elsewhere (databars.ts).
 */
export function conditionalLooks(conditional: unknown[] | undefined, values: Record<string, Value>, cond: CondValues = {}): Map<string, Look> {
  const out = new Map<string, Look>();
  const stopped = new Set<string>();
  const cells = Object.keys(values);
  for (const { block, index, ref, rule } of orderedRules(conditional)) {
    if (rule.type === 'dataBar') continue;
    const keys = keysIn(ref, cells);
    const sorted = keys.map((k) => values[k]).filter((v): v is number => typeof v === 'number').sort((a, b) => a - b);
    const scale = rule.type === 'colorScale' ? scaleStops(rule, sorted, (i) => cond[`${block}.${index}#${i}`]) : null;
    for (const k of keys) {
      if (stopped.has(k)) continue;
      const v = values[k];
      let look: Look | null = null;
      if (rule.type === 'colorScale') {
        if (scale && typeof v === 'number') {
          const c = scale.paint(v);
          look = { background: css(c), color: inkOn(c), scale: true };
        }
      } else if (matches(rule, v, { sorted, formula: (i) => cond[`${block}.${index}.${k}${i ? `#${i}` : ''}`] })) look = lookOf(rule.style);
      if (!look) continue;
      out.set(k, { ...look, ...out.get(k) });
      if (rule.stopIfTrue) stopped.add(k);
    }
  }
  return out;
}

/** The scale (or bands) covering a block, for a legend here or in 3D. */
export interface Legend {
  kind: 'scale' | 'bands';
  title: string;
  /** Scale: stop values and the colors spread between the first and the last. */
  at: number[];
  colors: string[];
  paint(v: number): RGB;
}

export function legendFor(conditional: unknown[] | undefined, rect: Rect, values: Record<string, Value>, cond: CondValues = {}): Legend | null {
  const cells = Object.keys(values);
  for (const p of orderedRules(conditional)) {
    if (!rectsOf(p.ref).some((r) => overlaps(r, rect))) continue;
    const keys = keysIn(p.ref, cells);
    const sorted = keys.map((k) => values[k]).filter((v): v is number => typeof v === 'number').sort((a, b) => a - b);
    if (!sorted.length) continue;
    if (p.rule.type === 'colorScale') {
      const s = scaleStops(p.rule, sorted, (i) => cond[`${p.block}.${p.index}#${i}`]);
      if (s) return { kind: 'scale', title: describe(p.rule), at: s.at, colors: s.colors, paint: s.paint };
    }
    if (p.rule.type === 'cellIs' && p.rule.cellsBand) {
      const group = orderedRules(conditional).filter((q) => q.rule.cellsBand === p.rule.cellsBand).map((q) => q.rule)
        .sort((a, b) => Number(a.cellsBandIndex ?? 0) - Number(b.cellsBandIndex ?? 0));
      const cuts = [...new Set(group.flatMap((r) => (r.formulae ?? []).map(Number)))].sort((a, b) => a - b);
      const colors = group.map((r) => (r.style?.fill?.bgColor?.argb ?? 'FFFFFFFF').slice(-6));
      const paint = (v: number): RGB => rgb(colors[Math.min(colors.length - 1, cuts.filter((c) => v >= c).length)]);
      return { kind: 'bands', title: describe(p.rule, group), at: cuts, colors, paint };
    }
  }
  return null;
}

/**
 * The rules as Excel can take them: a scale keeps three stops at most (first, middle, last) and
 * the Cells-only fields go. Everything else is already Excel's shape.
 */
export function toExcelRules(conditional: unknown[] | undefined): unknown[] {
  return (conditional ?? []).map((b) => {
    if (!isBlock(b)) return b;
    return {
      ref: b.ref,
      rules: b.rules.map((r) => {
        const clean = Object.fromEntries(Object.entries(r).filter(([k]) => !k.startsWith('cells'))) as CfRule;
        if (clean.type === 'colorScale' && (clean.cfvo?.length ?? 0) > 3) {
          const keep = (xs: unknown[]) => [xs[0], xs[(xs.length - 1) >> 1], xs[xs.length - 1]];
          return { ...clean, cfvo: keep(clean.cfvo!), color: keep(clean.color!) };
        }
        return clean;
      }),
    };
  });
}

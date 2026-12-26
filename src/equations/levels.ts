// What the equation diagram draws at each level above the cell, read from hierarchy.ts: at the
// book level a card per sheet, at the sheet level a card per zone, at the zone level a card per
// block of copied formulas (its equation written once with its index) with its data as pills.
// Each card says where touching it goes (the level below). Pure: the page is built from this in
// levelMount.ts.

import { rectLabel, type Rect } from '../model/address';
import type { TexStyle } from '../notation/tex';
import type { Value, Workbook } from '../model/types';
import { buildDag } from './dag';
import { nameOf, texToPlain } from './names';
import { zoneEdges, type BookHierarchy, type SheetHierarchy, type Unit } from './hierarchy';
import { diagramNumber } from './numbers';

export type Level = 'celda' | 'zona' | 'hoja' | 'libro';

/** Where touching a card goes. */
export type Target =
  | { level: 'hoja'; sheetId: string }
  | { level: 'zona'; sheetId: string; zoneId: string }
  | { level: 'celda'; sheetId: string; key: string; rect: Rect };

export interface LevelCard {
  id: string;
  title: string;
  /** The range or the sheet, as the card's code. */
  code: string;
  /** Its symbol, in LaTeX. */
  symbol: string;
  /** Its equation (the right side, in LaTeX), or null for a summary in `summary`. */
  tex: string | null;
  summary: string;
  /** The line under the equation (a value, how many cells and formulas). */
  result: string;
  inputs: { id: string; label: string }[];
  target: Target;
  /** A formula's card (in a zone): the cell whose formula it shows. */
  cell?: { sheetId: string; key: string };
}

export interface LevelPill {
  id: string;
  /** Its symbol in LaTeX, or a plain label (another zone, another sheet). */
  tex: string | null;
  label: string;
  value: string;
  target?: Target;
}

export interface LevelModel {
  /** What the cards are: the sheets of a book, the zones of a sheet, the formulas of a zone. */
  kind: 'hoja' | 'zona' | 'formula';
  cards: LevelCard[];
  pills: LevelPill[];
}

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('es-AR')} ${n === 1 ? one : many}`;
const tex = (s: string) => `\\text{${s.replace(/[\\{}$&#%^_~]/g, '')}}`;

/** The book: a card per sheet, cables from the sheet that is read to the one that reads it. */
export function bookLevel(wb: Workbook, book: BookHierarchy): LevelModel {
  const name = (id: string) => wb.sheets.find((s) => s.id === id)?.name ?? '?';
  const cards: LevelCard[] = book.sheets.map((s) => ({
    id: `sheet:${s.sheetId}`,
    title: s.name,
    code: `${plural(s.zones, 'zona', 'zonas')}`,
    symbol: tex(s.name),
    tex: null,
    summary: `${plural(s.formulas, 'fórmula', 'fórmulas')} · ${plural(s.blocks, 'bloque', 'bloques')}`,
    result: book.edges.filter((e) => e.from === s.sheetId).map((e) => `→ ${name(e.to)}`).join('  ') || 'resultado final del libro',
    inputs: book.edges.filter((e) => e.to === s.sheetId).map((e) => ({ id: `sheet:${e.from}`, label: `${name(e.from)} · ${e.count}` })),
    target: { level: 'hoja', sheetId: s.sheetId },
  }));
  dropCycles(cards);
  return { kind: 'hoja', cards, pills: [] };
}

/** A sheet: a card per zone; the sheets it reads are pills. */
export function sheetLevel(wb: Workbook, values: Record<string, Record<string, Value>>, h: SheetHierarchy, zoneName: (id: string, proposed: string) => string): LevelModel {
  const sheet = wb.sheets.find((s) => s.id === h.sheetId)!;
  const vals = values[h.sheetId] ?? {};
  const edges = zoneEdges(h);
  const cards: LevelCard[] = h.zones.map((z) => {
    const us = h.units.filter((u) => u.zone === z.id && u.kind !== 'data' && u.kind !== 'copied');
    const symbols = us.slice(0, 4).map((u) => nameOf(wb, sheet, vals, u.key).symbol);
    return {
      id: z.id,
      title: zoneName(z.id, z.name),
      code: rectLabel(z.rect),
      symbol: tex(zoneName(z.id, z.name).slice(0, 18)),
      tex: symbols.length ? `${symbols.join(',\\ ')}${us.length > 4 ? ',\\ \\ldots' : ''}` : null,
      summary: plural(z.formulas, 'fórmula', 'fórmulas'),
      result: `${plural(z.units.length, 'tarjeta', 'tarjetas')} · ${plural(z.formulas, 'fórmula', 'fórmulas')}`,
      inputs: edges.filter((e) => e.to === z.id).map((e) => ({ id: e.from, label: `${e.from.startsWith('sheet:') ? wb.sheets.find((s) => `sheet:${s.id}` === e.from)?.name : zoneName(e.from, h.zones.find((x) => x.id === e.from)?.name ?? '')} · ${e.count}` })),
      target: { level: 'zona', sheetId: h.sheetId, zoneId: z.id },
    };
  });
  const pills: LevelPill[] = h.reads.map((r) => ({
    id: `sheet:${r.sheetId}`,
    tex: null,
    label: `hoja ${wb.sheets.find((s) => s.id === r.sheetId)?.name ?? '?'}`,
    value: plural(r.count, 'referencia', 'referencias'),
    target: { level: 'hoja', sheetId: r.sheetId },
  }));
  dropCycles(cards);
  return { kind: 'zona', cards, pills };
}

/** The equation of a block, written once with its index (from the cell diagram of its first cell). */
function unitEquation(wb: Workbook, values: Record<string, Record<string, Value>>, u: Unit, style: TexStyle): { symbol: string; tex: string; label: string } | null {
  return cellEquation(wb, values, u.sheetId, u.key, style);
}

/** A cell's equation, with the names of what it reads (and the index of its block, if copied). */
export function cellEquation(wb: Workbook, values: Record<string, Record<string, Value>>, sheetId: string, key: string, style: TexStyle = 'libro'): { symbol: string; tex: string; label: string } | null {
  const dag = buildDag(wb, values, { sheetId, key }, { depth: 1, maxFormulas: 2, style });
  if (!dag) return null;
  const formulas = dag.state.formulas as { name: string; lhs: string; tex: string; label: string }[];
  const params = dag.state.parameters as Record<string, { symbol: string }>;
  const root = formulas[0];
  if (!root) return null;
  const sym = (id: string) => formulas.find((f) => f.name === id)?.lhs ?? params[id]?.symbol ?? '?';
  const body = root.tex.replace(/\\(?:use|tangle)\{(\w+)\}/g, (_, id: string) => `{${sym(id)}}`);
  return { symbol: root.lhs, tex: body, label: root.label };
}

/** A zone: a card per block or formula, its data as pills, and what comes from elsewhere. */
export function zoneLevel(wb: Workbook, values: Record<string, Record<string, Value>>, h: SheetHierarchy, zoneId: string, zoneName: (id: string, proposed: string) => string, style: TexStyle = 'libro'): LevelModel {
  const sheet = wb.sheets.find((s) => s.id === h.sheetId)!;
  const vals = values[h.sheetId] ?? {};
  const inZone = h.units.filter((u) => u.zone === zoneId);
  const ids = new Set(inZone.map((u) => u.id));
  const outside = (id: string) => {
    if (id.startsWith('sheet:')) return { id, label: `hoja ${wb.sheets.find((s) => `sheet:${s.id}` === id)?.name ?? '?'}` };
    const u = h.units.find((x) => x.id === id);
    const z = h.zones.find((x) => x.id === u?.zone);
    return z ? { id: `zone:${z.id}`, label: `zona ${zoneName(z.id, z.name)}` } : null;
  };
  const pills = new Map<string, LevelPill>();
  const cards: LevelCard[] = [];
  const at = (u: Unit): Target => ({ level: 'celda', sheetId: u.sheetId, key: u.key, rect: u.rect });
  for (const u of inZone) {
    const n = nameOf(wb, sheet, vals, u.key);
    const first = vals[u.key];
    if (u.kind === 'data' || u.kind === 'copied') {
      const many = u.rect.r1 > u.rect.r0 || u.rect.c1 > u.rect.c0;
      const value = typeof first === 'number' ? diagramNumber(first, 3) : String(first ?? '');
      pills.set(u.id, {
        id: u.id,
        tex: n.symbol,
        label: n.label,
        value: u.kind === 'copied' ? `${value} · copiado en ${u.formulas} filas` : many ? `vector · n = ${(u.rect.r1 - u.rect.r0 + 1) * (u.rect.c1 - u.rect.c0 + 1)}` : value,
        target: at(u),
      });
      continue;
    }
    const eq = unitEquation(wb, values, u, style);
    const inputs: { id: string; label: string }[] = [];
    for (const e of h.edges) {
      if (e.to !== u.id) continue;
      if (ids.has(e.from)) {
        const src = h.units.find((x) => x.id === e.from)!;
        inputs.push({ id: e.from, label: nameOf(wb, sheet, vals, src.key).symbol });
      } else {
        const o = outside(e.from);
        if (!o) continue;
        if (!pills.has(o.id)) pills.set(o.id, { id: o.id, tex: null, label: o.label, value: '', target: o.id.startsWith('sheet:') ? { level: 'hoja', sheetId: o.id.slice(6) } : { level: 'zona', sheetId: h.sheetId, zoneId: o.id.slice(5) } });
        if (!inputs.some((x) => x.id === o.id)) inputs.push({ id: o.id, label: o.label });
      }
    }
    const value = typeof first === 'number' ? diagramNumber(first, 3) : first === undefined || first === null ? '' : String(first);
    cards.push({
      id: u.id,
      title: `${eq?.label ?? n.label}${u.kind === 'column' ? ` · ${u.formulas} fórmulas, una por fila` : ''}`,
      code: u.range,
      symbol: eq?.symbol ?? n.symbol,
      tex: eq?.tex ?? null,
      summary: '',
      result: u.formulas > 1 ? `${u.range} · ${u.kind === 'block' ? `fórmula copiada en ${u.formulas} celdas` : `${u.formulas} fórmulas`} · primera = ${value}` : `= ${value}`,
      inputs,
      target: at(u),
      cell: { sheetId: u.sheetId, key: u.key },
    });
  }
  dropCycles(cards);
  // Only the data some card reads: a datum that only feeds a copied value (C4 under =C4, =C5…)
  // is already in that value's pill, and data nobody reads tell nothing about the relations.
  const used = new Set(cards.flatMap((c) => c.inputs.map((x) => x.id)));
  return { kind: 'formula', cards, pills: [...pills.values()].filter((p) => used.has(p.id)) };
}

/**
 * Cards in a loop (an iterative plate) read each other: the input that closes each loop is left
 * out, so the engine can lay them out by depth. Its symbol still shows in the equation.
 */
export function dropCycles(cards: LevelCard[]) {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const state = new Map<string, 'open' | 'done'>();
  const visit = (c: LevelCard) => {
    state.set(c.id, 'open');
    c.inputs = c.inputs.filter((x) => {
      const from = byId.get(x.id);
      if (!from) return true;
      if (state.get(x.id) === 'open') return false;
      if (!state.has(x.id)) visit(from);
      return true;
    });
    state.set(c.id, 'done');
  };
  for (const c of cards) if (!state.has(c.id)) visit(c);
}

/** A short plain name for a symbol (for labels outside KaTeX). */
export const plainSymbol = (s: string) => texToPlain(s);

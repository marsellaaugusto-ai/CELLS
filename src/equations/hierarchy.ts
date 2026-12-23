// The hierarchy of a workbook for the equation diagram, from the general to the particular:
// the book (a card per sheet), a sheet (a card per zone), a zone (a card per block of copied
// formulas, or per formula written once, with its data) and, under that, the cell diagram of
// dag.ts. Everything is read from the formulas themselves (what reads what, which formulas are
// copies of one another, which cells are titles); nothing has to be drawn by hand. Pure: no DOM.
//
// Zones are proposed automatically and can be tuned (ZoneOptions) or renamed by the person.

import { parseKey, rectLabel, toKey, type Rect } from '../model/address';
import type { Sheet, Value, Workbook } from '../model/types';
import { copiedBlock, relativeForms, blockSize } from '../notation/blocks';
import { parseFormula, walk, type Node } from './parse';

/** How zones are proposed. Each rule can be turned off. */
export interface ZoneOptions {
  /** A fully empty row (or column) between two groups of cells separates them. */
  blankLines: boolean;
  /** A row with a single text on its left (a section title) starts a new zone, named after it. */
  titles: boolean;
  /** A zone with many cards is split by its chains of calculation (blocks that feed each other). */
  chains: boolean;
}
export const DEFAULT_ZONES: ZoneOptions = { blankLines: true, titles: true, chains: true };

/** A zone with more cards than this is split by its chains of calculation (if `chains`). */
const CHAIN_SPLIT_OVER = 24;
/** A chain smaller than this stays with the biggest one instead of making a zone of its own. */
const MIN_CHAIN = 3;
/** Formulas written once each, at least this many one under the other, are one column card. */
const MIN_COLUMN = 3;
/** Zone names are kept short; the full title stays in the zone's tooltip. */
const NAME_LENGTH = 40;

export type UnitKind = 'block' | 'column' | 'formula' | 'data' | 'copied';

/**
 * A card of the zone level: a block of copied formulas (one formula, written once with an
 * index), a column of a table whose cells each have their own formula (one variable, several
 * formulas), a formula written once, a run of data the formulas read, or a value copied down a
 * column (=C4, =C5… : one datum repeated, shown as data).
 */
export interface Unit {
  id: string;
  kind: UnitKind;
  sheetId: string;
  rect: Rect;
  /** Its range, as written (P5:P58) or its cell. */
  range: string;
  /** The first cell (the one whose formula stands for the block). */
  key: string;
  /** How many formulas it holds. */
  formulas: number;
  zone: string;
}

export interface Edge {
  from: string;
  to: string;
  /** How many references go that way (for the cable's thickness). */
  count: number;
}

export interface Zone {
  id: string;
  sheetId: string;
  rect: Rect;
  /** Read from a title, or «Zona n»: the person can rename it. */
  name: string;
  units: string[];
  formulas: number;
}

export interface SheetHierarchy {
  sheetId: string;
  zones: Zone[];
  units: Unit[];
  /** Between units of this sheet, and from other sheets («sheet:<id>») into it. */
  edges: Edge[];
  /** Other sheets this one reads, with how many references. */
  reads: { sheetId: string; count: number }[];
}

export interface BookSheet {
  sheetId: string;
  name: string;
  formulas: number;
  blocks: number;
  zones: number;
}

export interface BookHierarchy {
  sheets: BookSheet[];
  /** From the sheet that is read to the sheet that reads it. */
  edges: Edge[];
}

const isFormula = (raw: string | undefined) => !!raw && raw.startsWith('=') && raw.length > 1;
const isText = (v: Value | undefined): v is string => typeof v === 'string' && v.trim() !== '';

/** The cells a formula reads, as [sheet, key] (a range gives all its cells, up to a limit). */
function readsOf(wb: Workbook, sheet: Sheet, raw: string): [Sheet, string][] {
  let tree: Node;
  try {
    tree = parseFormula(raw);
  } catch {
    return [];
  }
  const byName = (name?: string) => (name ? wb.sheets.find((s) => s.name.toLowerCase() === name.toLowerCase()) : sheet);
  const out: [Sheet, string][] = [];
  for (const n of walk(tree)) {
    if (n.t === 'ref') {
      const s = byName(n.sheet);
      if (s) out.push([s, n.key]);
    } else if (n.t === 'range') {
      const s = byName(n.sheet);
      if (!s) continue;
      const a = parseKey(n.from), b = parseKey(n.to);
      let k = 0;
      for (let r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r) && k < 400; r++)
        for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c) && k < 400; c++, k++) out.push([s, toKey(r, c)]);
    }
  }
  return out;
}

/** A formula that only copies the cell above it or beside it (=C4 in C5): one datum repeated. */
function copiesNeighbour(raw: string, key: string): boolean {
  const m = /^=\+?\$?([A-Z]+)\$?(\d+)$/i.exec(raw.trim());
  if (!m) return false;
  const { r, c } = parseKey(key);
  const p = parseKey(`${m[1].toUpperCase()}${m[2]}`);
  return (p.c === c && p.r === r - 1) || (p.r === r && p.c === c - 1);
}

/** The rows that are section titles: one text on the left and nothing else in the row. */
function titleRows(sheet: Sheet, values: Record<string, Value>, used: Rect): Map<number, string> {
  const out = new Map<number, string>();
  for (let r = used.r0; r <= used.r1; r++) {
    let texts = 0, others = 0, first = '';
    for (let c = used.c0; c <= used.c1; c++) {
      const cell = sheet.cells[toKey(r, c)];
      if (!cell?.raw) continue;
      if (!isFormula(cell.raw) && isText(values[toKey(r, c)])) {
        texts++;
        if (!first) first = String(values[toKey(r, c)]);
      } else others++;
    }
    if (texts === 1 && others === 0 && first.length > 2) out.set(r, first.trim());
  }
  return out;
}

/** The rectangle of cells in use. */
function usedRect(sheet: Sheet): Rect | null {
  let r0 = Infinity, c0 = Infinity, r1 = -1, c1 = -1;
  for (const [k, cell] of Object.entries(sheet.cells)) {
    if (!cell?.raw) continue;
    const { r, c } = parseKey(k);
    r0 = Math.min(r0, r); c0 = Math.min(c0, c); r1 = Math.max(r1, r); c1 = Math.max(c1, c);
  }
  return r1 < 0 ? null : { r0, c0, r1, c1 };
}

/** Rows (or columns) with nothing in them, inside the used rectangle. */
function emptyLines(sheet: Sheet, used: Rect, alongRows: boolean): Set<number> {
  const busy = new Set<number>();
  for (const [k, cell] of Object.entries(sheet.cells)) {
    if (!cell?.raw) continue;
    const { r, c } = parseKey(k);
    busy.add(alongRows ? r : c);
  }
  const out = new Set<number>();
  const [a, b] = alongRows ? [used.r0, used.r1] : [used.c0, used.c1];
  for (let i = a; i <= b; i++) if (!busy.has(i)) out.add(i);
  return out;
}

/** Splits [a, b] at the given lines (which belong to no part). */
function bands(a: number, b: number, cuts: Set<number>): [number, number][] {
  const out: [number, number][] = [];
  let start: number | null = null;
  for (let i = a; i <= b + 1; i++) {
    const cut = i > b || cuts.has(i);
    if (!cut && start === null) start = i;
    if (cut && start !== null) {
      out.push([start, i - 1]);
      start = null;
    }
  }
  return out;
}

/** The hierarchy of one sheet: its zones, their cards and the cables between them. */
export function sheetHierarchy(wb: Workbook, values: Record<string, Record<string, Value>>, sheet: Sheet, opts: ZoneOptions = DEFAULT_ZONES): SheetHierarchy {
  const vals = values[sheet.id] ?? {};
  const forms = relativeForms(sheet);
  const unitOf = new Map<string, Unit>();
  const units: Unit[] = [];

  // 1. Formula cards: a block of copied formulas, or a formula written once.
  const formulaKeys = Object.keys(sheet.cells).filter((k) => isFormula(sheet.cells[k]?.raw)).sort((a, b) => {
    const p = parseKey(a), q = parseKey(b);
    return p.r - q.r || p.c - q.c;
  });
  for (const key of formulaKeys) {
    if (unitOf.has(key)) continue;
    const b = copiedBlock(sheet, key, forms);
    const at = parseKey(key);
    const rect = b && blockSize(b) > 1 ? b.rect : { r0: at.r, r1: at.r, c0: at.c, c1: at.c };
    const keys: string[] = [];
    for (let r = rect.r0; r <= rect.r1; r++) for (let c = rect.c0; c <= rect.c1; c++) {
      const k = toKey(r, c);
      if (isFormula(sheet.cells[k]?.raw) && !unitOf.has(k)) keys.push(k);
    }
    const first = keys[0] ?? key;
    const copied = keys.length > 1 && keys.every((k) => copiesNeighbour(sheet.cells[k].raw, k));
    const u: Unit = {
      id: `${sheet.id}!${rectLabel(rect)}`,
      kind: copied ? 'copied' : keys.length > 1 ? 'block' : 'formula',
      sheetId: sheet.id,
      rect,
      range: rectLabel(rect),
      key: first,
      formulas: keys.length,
      zone: '',
    };
    units.push(u);
    for (const k of keys) unitOf.set(k, u);
  }

  // A run of formulas written once each, one under the other in the same column (a column of a
  // table: each row has its own cuenta), is one card: the variable of that column.
  const singles = units.filter((u) => u.kind === 'formula');
  const taken = new Set<Unit>();
  for (const u of singles) {
    if (taken.has(u)) continue;
    const run = [u];
    for (;;) {
      const last = run[run.length - 1];
      const next = singles.find((x) => !taken.has(x) && x.rect.c0 === u.rect.c0 && x.rect.r0 === last.rect.r0 + 1);
      if (!next) break;
      run.push(next);
    }
    if (run.length < MIN_COLUMN) continue;
    run.forEach((x) => taken.add(x));
    const rect = { r0: run[0].rect.r0, r1: run[run.length - 1].rect.r0, c0: u.rect.c0, c1: u.rect.c0 };
    const col: Unit = { id: `${sheet.id}!${rectLabel(rect)}`, kind: 'column', sheetId: sheet.id, rect, range: rectLabel(rect), key: run[0].key, formulas: run.length, zone: '' };
    units.splice(units.indexOf(run[0]), 0, col);
    for (const x of run) {
      units.splice(units.indexOf(x), 1);
      unitOf.set(x.key, col);
    }
  }

  // 2. Edges, and the data the formulas read (a run of numbers down a column is one card).
  const edgeCount = new Map<string, number>();
  const reads = new Map<string, number>();
  const bump = (from: string, to: string) => {
    if (from === to) return;
    const id = `${from}→${to}`;
    edgeCount.set(id, (edgeCount.get(id) ?? 0) + 1);
  };
  const dataUnit = (key: string): Unit => {
    const { r, c } = parseKey(key);
    let r0 = r, r1 = r;
    const isData = (rr: number) => {
      const raw = sheet.cells[toKey(rr, c)]?.raw;
      return !!raw && !isFormula(raw) && typeof vals[toKey(rr, c)] === 'number';
    };
    while (r0 > 0 && isData(r0 - 1) && !unitOf.has(toKey(r0 - 1, c))) r0--;
    while (isData(r1 + 1) && !unitOf.has(toKey(r1 + 1, c))) r1++;
    const rect = { r0, r1, c0: c, c1: c };
    const u: Unit = { id: `${sheet.id}!${rectLabel(rect)}`, kind: 'data', sheetId: sheet.id, rect, range: rectLabel(rect), key: toKey(r0, c), formulas: 0, zone: '' };
    units.push(u);
    for (let rr = r0; rr <= r1; rr++) unitOf.set(toKey(rr, c), u);
    return u;
  };
  for (const key of formulaKeys) {
    const to = unitOf.get(key)!;
    for (const [s, k] of readsOf(wb, sheet, sheet.cells[key].raw)) {
      if (s.id !== sheet.id) {
        reads.set(s.id, (reads.get(s.id) ?? 0) + 1);
        bump(`sheet:${s.id}`, to.id);
        continue;
      }
      let from = unitOf.get(k);
      if (!from) {
        const raw = sheet.cells[k]?.raw;
        if (!raw || typeof vals[k] !== 'number') continue; // texts and empty cells feed nothing
        from = dataUnit(k);
      }
      bump(from.id, to.id);
    }
  }
  const edges: Edge[] = [...edgeCount].map(([id, count]) => {
    const [from, to] = id.split('→');
    return { from, to, count };
  });

  // 3. Zones: bands between empty rows (and columns), cut again at title rows.
  const used = usedRect(sheet);
  const zones: Zone[] = [];
  if (used) {
    const titles = opts.titles ? titleRows(sheet, vals, used) : new Map<number, string>();
    const rowCuts = opts.blankLines ? emptyLines(sheet, used, true) : new Set<number>();
    const colCuts = opts.blankLines ? emptyLines(sheet, used, false) : new Set<number>();
    const rowBands: [number, number, string][] = [];
    for (const [a, b] of bands(used.r0, used.r1, rowCuts)) {
      // A title row starts a new band (and names it).
      let start = a, name = '';
      for (let r = a; r <= b; r++) {
        if (!titles.has(r)) continue;
        if (r > start) rowBands.push([start, r - 1, name]);
        start = r;
        name = titles.get(r)!;
      }
      rowBands.push([start, b, name]);
    }
    // A title alone in its band (the sheet's title over an empty row) names the zone under it.
    let carried = '';
    for (const [ra, rb, title] of rowBands) {
      let made = 0;
      for (const [ca, cb] of bands(used.c0, used.c1, colCuts)) {
        const rect = { r0: ra, r1: rb, c0: ca, c1: cb };
        const inside = units.filter((u) => u.rect.r0 >= ra && u.rect.r0 <= rb && u.rect.c0 >= ca && u.rect.c0 <= cb);
        if (!inside.some((u) => u.kind !== 'data')) continue;
        const name = title || carried || nameNear(sheet, vals, rect);
        zones.push({ id: `${sheet.id}!${rectLabel(rect)}`, sheetId: sheet.id, rect, name, units: inside.map((u) => u.id), formulas: inside.reduce((n, u) => n + u.formulas, 0) });
        made++;
      }
      carried = made ? '' : title || carried;
    }
    // Data outside every zone goes with the zone that reads it the most.
    for (const u of units) {
      if (zones.some((z) => z.units.includes(u.id))) continue;
      const best = zones
        .map((z) => ({ z, n: edges.filter((e) => e.from === u.id && z.units.includes(e.to)).reduce((k, e) => k + e.count, 0) }))
        .sort((a, b) => b.n - a.n)[0];
      if (best && best.n > 0) best.z.units.push(u.id);
    }
    if (opts.chains) splitByChains(zones, units, edges);
    zones.forEach((z, i) => {
      z.name = shortName(z.name) || `Zona ${i + 1}`;
      for (const id of z.units) units.find((u) => u.id === id)!.zone = z.id;
    });
  }
  return { sheetId: sheet.id, zones, units, edges, reads: [...reads].map(([sheetId, count]) => ({ sheetId, count })) };
}

/** A zone's name, cut at a word near NAME_LENGTH characters (and its chain number kept). */
function shortName(name: string): string {
  const n = name.replace(/\s+/g, ' ').trim();
  const chain = / \((\d+)\)$/.exec(n);
  const base = chain ? n.slice(0, chain.index) : n;
  if (base.length <= NAME_LENGTH) return n;
  const cut = base.slice(0, NAME_LENGTH).replace(/\s+\S*$/, '');
  return `${cut || base.slice(0, NAME_LENGTH)}…${chain ? ` (${chain[1]})` : ''}`;
}

/** A name for a zone without a title: the first text at its top left. */
function nameNear(sheet: Sheet, vals: Record<string, Value>, rect: Rect): string {
  for (let r = rect.r0; r <= Math.min(rect.r1, rect.r0 + 2); r++)
    for (let c = rect.c0; c <= Math.min(rect.c1, rect.c0 + 3); c++) {
      const v = vals[toKey(r, c)];
      if (!isFormula(sheet.cells[toKey(r, c)]?.raw) && isText(v) && v.length > 2) return v.trim().slice(0, 48);
    }
  return '';
}

/**
 * A zone with many cards splits into its chains of calculation: the groups of cards that feed
 * one another (connected through the cables inside the zone). Each chain keeps the zone's name
 * with a number.
 */
function splitByChains(zones: Zone[], units: Unit[], edges: Edge[]) {
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (z.units.length <= CHAIN_SPLIT_OVER) continue;
    const ids = new Set(z.units);
    const parent = new Map(z.units.map((id) => [id, id]));
    const root = (x: string): string => (parent.get(x) === x ? x : root(parent.get(x)!));
    for (const e of edges) if (ids.has(e.from) && ids.has(e.to)) parent.set(root(e.from), root(e.to));
    const groups = new Map<string, string[]>();
    for (const id of z.units) (groups.get(root(id)) ?? groups.set(root(id), []).get(root(id))!).push(id);
    // Small chains (a lone datum, two formulas) go back with the biggest one.
    const sorted = [...groups.values()].sort((a, b) => b.length - a.length);
    const parts = sorted.filter((g, k) => k === 0 || g.length >= MIN_CHAIN);
    for (const g of sorted) if (!parts.includes(g)) parts[0].push(...g);
    if (parts.length < 2) continue;
    const made = parts.map((ids2, k) => {
      const us = units.filter((u) => ids2.includes(u.id));
      const rect = us.reduce((a, u) => ({ r0: Math.min(a.r0, u.rect.r0), c0: Math.min(a.c0, u.rect.c0), r1: Math.max(a.r1, u.rect.r1), c1: Math.max(a.c1, u.rect.c1) }), { ...us[0].rect });
      return { id: `${z.id}#${k + 1}`, sheetId: z.sheetId, rect, name: z.name ? `${z.name} (${k + 1})` : '', units: ids2, formulas: us.reduce((n, u) => n + u.formulas, 0) };
    });
    zones.splice(i, 1, ...made);
    i += made.length - 1;
  }
}

/** The hierarchy of the whole book: a card per sheet, and how sheets read one another. */
export function bookHierarchy(wb: Workbook, sheets: Record<string, SheetHierarchy>): BookHierarchy {
  const out: BookSheet[] = wb.sheets.map((s) => {
    const h = sheets[s.id];
    return { sheetId: s.id, name: s.name, formulas: h.units.reduce((n, u) => n + u.formulas, 0), blocks: h.units.filter((u) => u.kind === 'block').length, zones: h.zones.length };
  });
  const edges: Edge[] = [];
  for (const s of wb.sheets) for (const r of sheets[s.id].reads) edges.push({ from: r.sheetId, to: s.id, count: r.count });
  return { sheets: out, edges };
}

/** Edges between zones of a sheet (cables inside a zone are left out). */
export function zoneEdges(h: SheetHierarchy): Edge[] {
  const zoneOf = new Map(h.units.map((u) => [u.id, u.zone]));
  const count = new Map<string, number>();
  for (const e of h.edges) {
    const a = e.from.startsWith('sheet:') ? e.from : zoneOf.get(e.from), b = zoneOf.get(e.to);
    if (!a || !b || a === b) continue;
    count.set(`${a}→${b}`, (count.get(`${a}→${b}`) ?? 0) + e.count);
  }
  return [...count].map(([id, n]) => {
    const [from, to] = id.split('→');
    return { from, to, count: n };
  });
}

/** The zone that holds a cell (to open the zone of the chosen cell), or null. */
export function zoneOfCell(h: SheetHierarchy, key: string): Zone | null {
  const { r, c } = parseKey(key);
  const u = h.units.find((x) => r >= x.rect.r0 && r <= x.rect.r1 && c >= x.rect.c0 && c <= x.rect.c1);
  if (u) return h.zones.find((z) => z.id === u.zone) ?? null;
  return h.zones.find((z) => r >= z.rect.r0 && r <= z.rect.r1 && c >= z.rect.c0 && c <= z.rect.c1) ?? null;
}

import type { CeldaCells, EsquemaCells } from '../vendor/motor-esquemas';
import { SPANISH_FUNCTIONS } from '../engine/translate';
import { parseKey, toKey } from '../model/address';
import type { Sheet, Value, Workbook } from '../model/types';
import { isError } from '../model/types';
import { hasUnits, inferUnits } from '../units/infer';
import type { Finding } from './audit';
import type { Dag, DagCell } from './dag';
import { cellVarId, colVarId, headerFor, symbolFromHeader } from './names';
import { parseFormula, walk, type Node } from './parse';
import type { TexStyle } from '../notation/tex';

// The cells of the equation diagram as motor-esquemas' Cells adapter takes them (escenaDesdeCells):
// the formulas of a Dag (the chosen cell and those that feed it, as buildDag chose them) and the
// cells they read. Each one goes with its formula tree as parseFormula reads it, its symbol as
// typed in the variable dictionary (not LaTeX), its value, its unit and the audit's findings.
// The engine names every node by its cell, "sheetId!B7" (a big range: "sheetId!E2:E80").

const SEVERITY: Record<Finding['severity'], 'error' | 'aviso' | 'info'> = { error: 'error', warn: 'aviso', info: 'info' };

/** The engine's id of a cell. */
export const sceneId = (c: DagCell) => `${c.sheetId}!${c.key}`;

/** A value as the engine writes it: six significant figures, a boolean as a check, an error as text. */
function shown(v: Value | undefined): number | string | undefined {
  if (v === undefined || v === null) return undefined;
  if (isError(v)) return v.error;
  if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO';
  return typeof v === 'number' && Number.isFinite(v) ? Number(v.toPrecision(6)) : v;
}

/** The cells of a range, row by row. */
export function cellsIn(from: string, to: string): string[] {
  const a = parseKey(from), b = parseKey(to);
  const out: string[] = [];
  for (let r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r); r++)
    for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++) out.push(toKey(r, c));
  return out;
}

/**
 * The symbol as the person typed it: the cell's own entry in the dictionary, then its column's, then
 * one read from the nearest header. None: the engine writes the address (B7).
 */
export function rawName(wb: Workbook, sheet: Sheet, values: Record<string, Value>, key: string): { symbol?: string; label?: string } {
  const own = wb.vars?.[cellVarId(sheet.id, key)];
  if (own?.symbol) return { symbol: own.symbol, label: own.label || undefined };
  const col = wb.vars?.[colVarId(sheet.id, key)];
  if (col?.symbol) return { symbol: col.symbol, label: col.label || undefined };
  const header = headerFor(sheet, values, key);
  if (!header) return {};
  return { symbol: symbolFromHeader(header.split(' · ').pop()!) ?? symbolFromHeader(header) ?? undefined, label: header };
}

/** «Como en la planilla»: every function by its Spanish name, as the cell writes it. */
const AS_IN_SHEET: Record<string, string> = Object.fromEntries(Object.keys(SPANISH_FUNCTIONS).flatMap((es) => [[es, es], [SPANISH_FUNCTIONS[es], es]]));

export interface DiagramCells extends EsquemaCells {
  /** The engine's id of each formula and number of the Dag (its names: c0, p1…). */
  ids: Record<string, string>;
  /** And back: the Dag's name of each engine id. */
  names: Record<string, string>;
}

/** The cells of `dag` for the engine's adapter. */
export function diagramCells(wb: Workbook, computed: Record<string, Record<string, Value>>, dag: Dag, opts: { findings?: Finding[]; style?: TexStyle } = {}): DiagramCells {
  const byId = new Map(wb.sheets.map((s) => [s.id, s]));
  const byName = new Map(wb.sheets.map((s) => [s.name, s]));
  const home = Object.values(dag.formulaCell)[0]?.sheetId;
  const units = hasUnits(wb) ? inferUnits(wb) : null;
  const cells = new Map<string, CeldaCells>();

  const base = (c: DagCell): CeldaCells | null => {
    const sheet = byId.get(c.sheetId);
    if (!sheet) return null;
    const values = computed[sheet.id] ?? {};
    const name = rawName(wb, sheet, values, c.key);
    const findings = (opts.findings ?? []).filter((f) => f.sheetId === c.sheetId && (f.key === c.key || f.more?.includes(c.key)));
    const v = values[c.key];
    return {
      hoja: c.sheetId,
      clave: c.key,
      ref: c.sheetId === home ? c.key : `'${sheet.name}'!${c.key}`,
      simbolo: name.symbol,
      etiqueta: name.label,
      valor: shown(v),
      // a check (VERDADERO / FALSO) says if it holds
      ...(typeof v === 'boolean' ? { verifica: v } : {}),
      unidad: units?.units[c.sheetId]?.[c.key]?.label,
      hallazgos: findings.length ? findings.map((f) => ({ severidad: SEVERITY[f.severity], texto: f.title })) : undefined,
    };
  };
  const add = (c: DagCell) => {
    const k = sceneId(c);
    if (cells.has(k)) return cells.get(k)!;
    const cell = base(c);
    if (cell) cells.set(k, cell);
    return cell;
  };

  // The formulas: their tree; what they read is added as data (a formula past the Dag's limit too).
  for (const c of Object.values(dag.formulaCell)) {
    const cell = add(c);
    const raw = byId.get(c.sheetId)?.cells[c.key]?.raw;
    if (!cell || !raw || !raw.startsWith('=')) continue;
    let tree: Node;
    try {
      tree = parseFormula(raw);
    } catch {
      continue; // unreadable: shown as its value
    }
    cell.formula = tree;
    for (const n of walk(tree)) {
      const sheetId = 'sheet' in n && n.sheet ? byName.get(n.sheet)?.id : c.sheetId;
      if (!sheetId) continue;
      if (n.t === 'ref') add({ sheetId, key: n.key });
      // a range: its first cell gives its name; small ones are written cell by cell
      if (n.t === 'range') cellsIn(n.from, n.to).slice(0, 4).forEach((key) => add({ sheetId, key }));
    }
  }
  for (const c of Object.values(dag.paramCell)) add(c);

  // Two different cells with the same name are told apart by their column (J_D, J_H).
  const bySymbol = new Map<string, CeldaCells[]>();
  for (const c of cells.values()) if (c.simbolo) bySymbol.set(c.simbolo, [...(bySymbol.get(c.simbolo) ?? []), c]);
  for (const [symbol, list] of bySymbol) {
    if (list.length < 2) continue;
    for (const c of list) {
      const col = c.clave.replace(/\d+$/, '');
      c.simbolo = symbol.includes('_') ? `${symbol}${col}` : `${symbol}_${col}`;
    }
  }

  breakCycles(cells, byName);

  const ids: Record<string, string> = {}, names: Record<string, string> = {};
  for (const [name, c] of [...Object.entries(dag.formulaCell), ...Object.entries(dag.paramCell)]) {
    ids[name] = sceneId(c);
    names[sceneId(c)] = name;
  }
  return {
    celdas: [...cells.values()],
    hojas: Object.fromEntries([...byName].map(([name, s]) => [name, s.id])),
    separador: ';',
    ...(opts.style === 'planilla' ? { nombres: AS_IN_SHEET } : {}),
    // A range read whole goes with its numbers (bars or a heat map when big).
    valoresRango: (hoja, desde, hasta) => {
      const vals = computed[hoja] ?? {};
      const a = parseKey(desde), b = parseKey(hasta);
      const rows: number[][] = [];
      for (let r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r); r++) {
        const row: number[] = [];
        for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++) {
          const v = vals[toKey(r, c)];
          if (typeof v !== 'number') return null;
          row.push(v);
        }
        rows.push(row);
      }
      if (rows.length === 1) return rows[0];
      return rows.every((r) => r.length === 1) ? rows.map((r) => r[0]) : rows;
    },
    ids,
    names,
  };
}

/**
 * Formulas that read each other (an iterative calculation: F4 reads F5, F5 reads F4) make a loop the
 * engine can't lay out. The reference that closes each loop is written by its name, without a wire:
 * its symbol still shows in the equation.
 */
export function breakCycles(cells: Map<string, CeldaCells>, byName: Map<string, { id: string }>) {
  const keyOf = (from: CeldaCells, r: { sheet?: string; key: string }) => `${(r.sheet && byName.get(r.sheet)?.id) || from.hoja}!${r.key}`;
  const state = new Map<string, 'open' | 'done'>();
  const visit = (k: string) => {
    const c = cells.get(k);
    state.set(k, 'open');
    const cut = (n: CeldaCells['formula']): CeldaCells['formula'] => {
      if (!n || !c) return n;
      if (n.t === 'ref') {
        const to = keyOf(c, n);
        if (!cells.get(to)?.formula) return n;
        if (state.get(to) === 'open') {
          // its name as typed, or its address written upright (F4, not F with subscript 4)
          const sym = cells.get(to)!.simbolo;
          return sym ? { t: 'name', name: sym } : { t: 'ext', text: n.key };
        }
        if (!state.has(to)) visit(to);
        return n;
      }
      if (n.t === 'fn') return { ...n, args: n.args.map((x) => cut(x)!) };
      if (n.t === 'op') return { ...n, a: cut(n.a)!, b: cut(n.b)! };
      if (n.t === 'neg' || n.t === 'pct' || n.t === 'par') return { ...n, a: cut(n.a)! };
      return n;
    };
    if (c?.formula) c.formula = cut(c.formula);
    state.set(k, 'done');
  };
  for (const k of cells.keys()) if (!state.has(k)) visit(k);
}

import type { CeldaCells, EsquemaCells } from '../vendor/motor-esquemas-2';
import type { Computed } from '../engine/evaluate';
import { parseKey, toKey } from '../model/address';
import type { Sheet, Value, Workbook } from '../model/types';
import { isError } from '../model/types';
import { hasUnits, inferUnits } from '../units/infer';
import type { Finding } from './audit';
import type { DagCell } from './dag';
import { cellVarId, colVarId, headerFor, symbolFromHeader } from './names';
import { parseFormula, walk, type Node } from './parse';

// Gathers the cells of the Esquema for the schematic engine (motor-esquemas): the chosen cell, the
// formulas that feed it (up to `depth` levels and `maxFormulas` formulas) and the data cells they
// read. Each cell goes as the engine's adapter expects it: the formula tree from parseFormula, the
// symbol as typed in the variable dictionary (not LaTeX), the computed value, the unit and the
// findings of the audit. The engine turns that into cards, data and wires.

/** Up to this many cells a range is drawn cell by cell (the same limit as the engine's adapter). */
const SMALL_RANGE = 4;

const SEVERITY: Record<Finding['severity'], 'error' | 'aviso' | 'info'> = { error: 'error', warn: 'aviso', info: 'info' };

function shown(v: Value | undefined): number | string | undefined {
  if (v === undefined || v === null) return undefined;
  if (isError(v)) return v.error;
  if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO';
  // six significant figures, as the engine's cards show them (0,333 333, not 0,333 333 333 333 333 3)
  return typeof v === 'number' && Number.isFinite(v) ? Number(v.toPrecision(6)) : v;
}

function cellsIn(from: string, to: string): string[] {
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
function rawName(wb: Workbook, sheet: Sheet, values: Record<string, Value>, key: string): { symbol?: string; label?: string } {
  const own = wb.vars?.[cellVarId(sheet.id, key)];
  if (own?.symbol) return { symbol: own.symbol, label: own.label || undefined };
  const col = wb.vars?.[colVarId(sheet.id, key)];
  if (col?.symbol) return { symbol: col.symbol, label: col.label || undefined };
  const header = headerFor(sheet, values, key);
  if (!header) return {};
  return { symbol: symbolFromHeader(header.split(' · ').pop()!) ?? symbolFromHeader(header) ?? undefined, label: header };
}

export function motorCells(
  wb: Workbook,
  computed: Computed,
  roots: DagCell[],
  opts: { depth: number; maxFormulas: number; findings?: Finding[] },
): EsquemaCells & { cut: number } {
  const byId = new Map(wb.sheets.map((s) => [s.id, s]));
  const byName = new Map(wb.sheets.map((s) => [s.name, s]));
  const home = roots[0]?.sheetId;
  const units = hasUnits(wb) ? inferUnits(wb) : null;
  const cells = new Map<string, CeldaCells>();
  const id = (c: DagCell) => `${c.sheetId}!${c.key}`;
  let formulas = 0;
  let cut = 0;

  const base = (c: DagCell): CeldaCells | null => {
    const sheet = byId.get(c.sheetId);
    if (!sheet) return null;
    const values = computed[sheet.id] ?? {};
    const name = rawName(wb, sheet, values, c.key);
    const findings = (opts.findings ?? []).filter((f) => f.sheetId === c.sheetId && (f.key === c.key || f.more?.includes(c.key)));
    return {
      hoja: c.sheetId,
      clave: c.key,
      ref: c.sheetId === home ? c.key : `'${sheet.name}'!${c.key}`,
      simbolo: name.symbol,
      etiqueta: name.label,
      valor: shown(values[c.key]),
      unidad: units?.units[c.sheetId]?.[c.key]?.label,
      hallazgos: findings.length ? findings.map((f) => ({ severidad: SEVERITY[f.severity], texto: f.title })) : undefined,
    };
  };

  // breadth first, so a formula's level is the shortest path from the roots
  let level: DagCell[] = roots;
  const seen = new Set<string>();
  for (let d = 0; level.length; d++) {
    const next: DagCell[] = [];
    for (const c of level) {
      if (seen.has(id(c))) continue;
      seen.add(id(c));
      const cell = base(c);
      if (!cell) continue;
      cells.set(id(c), cell);
      const raw = byId.get(c.sheetId)?.cells[c.key]?.raw;
      if (!raw || raw.length < 2 || !raw.startsWith('=')) continue;
      // past the depth or the size limit, a formula is drawn as a number (a data cell)
      if (d > opts.depth || formulas >= opts.maxFormulas) {
        cut++;
        continue;
      }
      let tree: Node;
      try {
        tree = parseFormula(raw);
      } catch {
        continue; // unreadable: shown as its value
      }
      cell.formula = tree;
      formulas++;
      for (const n of walk(tree)) {
        const sheetId = 'sheet' in n && n.sheet ? byName.get(n.sheet)?.id : c.sheetId;
        if (!sheetId) continue;
        if (n.t === 'ref') next.push({ sheetId, key: n.key });
        else if (n.t === 'range') {
          const keys = cellsIn(n.from, n.to);
          // a big range is one datum with an index: only its first cell is needed (for its name)
          if (keys.length <= SMALL_RANGE) next.push(...keys.map((key) => ({ sheetId, key })));
          else if (!cells.has(`${sheetId}!${keys[0]}`)) {
            const first = base({ sheetId, key: keys[0] });
            if (first) cells.set(`${sheetId}!${keys[0]}`, first);
          }
        }
      }
    }
    level = next;
  }

  // two different cells with the same name are told apart by their column (J_D, J_H)
  const bySymbol = new Map<string, CeldaCells[]>();
  for (const c of cells.values()) if (c.simbolo) bySymbol.set(c.simbolo, [...(bySymbol.get(c.simbolo) ?? []), c]);
  for (const [symbol, list] of bySymbol) {
    if (list.length < 2) continue;
    for (const c of list) {
      const col = c.clave.replace(/\d+$/, '');
      c.simbolo = symbol.includes('_') ? `${symbol}${col}` : `${symbol}_${col}`;
    }
  }

  return { celdas: [...cells.values()], hojas: Object.fromEntries([...byName].map(([name, s]) => [name, s.id])), cut };
}

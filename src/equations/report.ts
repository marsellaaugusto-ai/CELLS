import { isError, type Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import { parseKey, toKey, type Rect } from '../model/address';
import { parseFormula, walk } from './parse';
import type { Dag, DagCell } from './dag';

// What goes in an exported diagram: which cells to export, and whether every formula in each
// diagram calculates without errors — so the images can serve as a report that a model works.

const isFormula = (raw: string | undefined) => !!raw && raw.startsWith('=') && raw.length > 1;

/** The cells with a formula inside a rectangle of a sheet, row by row. */
export function formulasIn(wb: Workbook, sheetId: string, rect: Rect): DagCell[] {
  const sheet = wb.sheets.find((s) => s.id === sheetId);
  if (!sheet) return [];
  const out: DagCell[] = [];
  for (let r = rect.r0; r <= rect.r1; r++)
    for (let c = rect.c0; c <= rect.c1; c++) if (isFormula(sheet.cells[toKey(r, c)]?.raw)) out.push({ sheetId, key: toKey(r, c) });
  return out;
}

/** Every formula of a sheet, row by row. */
export function allFormulas(wb: Workbook, sheetId: string): DagCell[] {
  const sheet = wb.sheets.find((s) => s.id === sheetId);
  if (!sheet) return [];
  return Object.keys(sheet.cells)
    .filter((k) => isFormula(sheet.cells[k].raw))
    .map((key) => ({ key, ...parseKey(key) }))
    .sort((a, b) => a.r - b.r || a.c - b.c)
    .map(({ key }) => ({ sheetId, key }));
}

/**
 * The results of a sheet: its formulas that no other formula in the book uses. In a simulator
 * these are the outputs, and each one's diagram shows the whole calculation behind it.
 */
export function finalFormulas(wb: Workbook, sheetId: string): DagCell[] {
  const byName = new Map(wb.sheets.map((s) => [s.name.toLowerCase(), s.id]));
  const used = new Set<string>();
  const ranges: { sheetId: string; rect: Rect }[] = [];
  for (const sheet of wb.sheets) {
    for (const cell of Object.values(sheet.cells)) {
      if (!isFormula(cell.raw)) continue;
      let tree;
      try {
        tree = parseFormula(cell.raw);
      } catch {
        continue;
      }
      for (const n of walk(tree)) {
        if (n.t !== 'ref' && n.t !== 'range') continue;
        const target = n.sheet ? byName.get(n.sheet.toLowerCase()) : sheet.id;
        if (!target) continue;
        if (n.t === 'ref') used.add(`${target}!${n.key.replace(/\$/g, '')}`);
        else {
          const a = parseKey(n.from.replace(/\$/g, '')), b = parseKey(n.to.replace(/\$/g, ''));
          ranges.push({ sheetId: target, rect: { r0: Math.min(a.r, b.r), c0: Math.min(a.c, b.c), r1: Math.max(a.r, b.r), c1: Math.max(a.c, b.c) } });
        }
      }
    }
  }
  const inRange = (c: DagCell) => {
    const { r, c: col } = parseKey(c.key);
    return ranges.some((g) => g.sheetId === c.sheetId && r >= g.rect.r0 && r <= g.rect.r1 && col >= g.rect.c0 && col <= g.rect.c1);
  };
  return allFormulas(wb, sheetId).filter((c) => !used.has(`${c.sheetId}!${c.key}`) && !inRange(c));
}

export interface Check {
  /** Formulas drawn in the diagram. */
  total: number;
  /** Formulas whose result is an error, with the error. */
  errors: { cell: DagCell; code: string }[];
  /** Formulas Cells can't calculate yet: they keep the value Excel saved, so they aren't verified. */
  approx: DagCell[];
}

/** Whether every formula in a diagram calculates. */
export function checkDag(dag: Dag, evaluation: Evaluation): Check {
  // A card that stands for a copied block checks every cell of the block, not just the one drawn.
  const cells = Object.entries(dag.formulaCell).flatMap(([name, cell]) => dag.cardCells?.[name] ?? [cell]);
  const errors: Check['errors'] = [];
  const approx: DagCell[] = [];
  for (const cell of cells) {
    const v = evaluation.values[cell.sheetId]?.[cell.key];
    if (v !== undefined && isError(v)) errors.push({ cell, code: v.error });
    if (evaluation.approx.has(`${cell.sheetId}!${cell.key}`)) approx.push(cell);
  }
  return { total: cells.length, errors, approx };
}

/** The lines written above an exported diagram. */
export interface Caption {
  title: string;
  formula: string;
  result: string;
  /** "ok" (green), "error" (red) or "warn" (amber). */
  status: 'ok' | 'error' | 'warn';
  statusText: string;
  detail?: string;
  stamp: string;
}

export function caption(opts: {
  book: string;
  where: string;
  raw: string;
  result: string;
  check: Check;
  name: (c: DagCell) => string;
  date?: Date;
}): Caption {
  const { check } = opts;
  const n = check.total;
  const list = (cells: string[]) => (cells.length > 6 ? `${cells.slice(0, 6).join(', ')} y ${cells.length - 6} más` : cells.join(', '));
  let status: Caption['status'] = 'ok';
  let statusText = n === 1 ? '✓ La fórmula calcula sin errores' : `✓ Las ${n} fórmulas del esquema calculan sin errores`;
  let detail: string | undefined;
  if (check.errors.length) {
    status = 'error';
    statusText = `✗ ${check.errors.length} de ${n} fórmula${n === 1 ? '' : 's'} con error`;
    detail = list(check.errors.map((e) => `${opts.name(e.cell)} ${e.code}`));
  } else if (check.approx.length) {
    status = 'warn';
    statusText = `⚠ Sin errores, pero ${check.approx.length} fórmula${check.approx.length === 1 ? '' : 's'} usa${check.approx.length === 1 ? '' : 'n'} el valor guardado por Excel (Cells no la${check.approx.length === 1 ? '' : 's'} recalcula)`;
    detail = list(check.approx.map(opts.name));
  }
  const d = opts.date ?? new Date();
  const stamp = `Exportado el ${d.toLocaleDateString('es-AR')} a las ${d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} con Cells`;
  return { title: `${opts.book} · ${opts.where}`, formula: opts.raw, result: opts.result, status, statusText, detail, stamp };
}

/** A summary table of the exported diagrams, for Excel in Spanish (';' and a BOM). */
export function summaryCsv(rows: { file: string; where: string; formula: string; result: string; c: Caption; check: Check }[]): string {
  const q = (s: string | number) => `"${String(s).replace(/"/g, '""')}"`;
  const head = ['Imagen', 'Celda', 'Fórmula', 'Resultado', 'Estado', 'Fórmulas en el esquema', 'Con error', 'Detalle'];
  const lines = rows.map((r) =>
    [r.file, r.where, r.formula, r.result, r.c.status === 'ok' ? 'OK' : r.c.status === 'error' ? 'ERROR' : 'REVISAR', r.check.total, r.check.errors.length, r.c.detail ?? ''].map(q).join(';'),
  );
  return '﻿' + [head.map(q).join(';'), ...lines].join('\r\n') + '\r\n';
}

/** A name that every browser keeps when saving: no accents, no characters files can't have. */
export function safeFileName(name: string): string {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ñ/gi, 'n').replace(/[\\/:*?"<>|]+/g, '_').replace(/[^\x20-\x7e]/g, '_');
}

/** A file name for a cell's image: "03 Hoja 1 D4.png". */
export function fileName(i: number, total: number, sheet: string, key: string): string {
  const n = String(i + 1).padStart(String(total).length, '0');
  return `${n} ${sheet} ${key}`.replace(/[\\/:*?"<>|]+/g, '_') + '.png';
}

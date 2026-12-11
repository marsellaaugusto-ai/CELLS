// Sensitivity tables (Excel's What-If → Data Table): how one or two inputs change one or more
// results. The book is recalculated once per value (or pair of values) with the input cell
// replaced; nothing in the book changes. The layout is Excel's:
//  · two inputs: the result's formula in the corner, the row input's values along the top and
//    the column input's values down the left; the answers fill the inside.
//  · one input down a column: its values down the left column, the formulas along the top row
//    (from the second column); one along a row: the same turned.

import { toKey, type Rect } from '../model/address';
import type { Value, Workbook } from '../model/types';
import { evaluateWorkbook } from './evaluate';

export interface DataTableSpec {
  sheetId: string;
  rect: Rect;
  /** The cell the values along the top row go into. */
  rowInput?: string;
  /** The cell the values down the left column go into. */
  colInput?: string;
}

export type DataTableResult = { ok: true; cells: { key: string; value: Value }[]; runs: number } | { ok: false; why: string };

export const MAX_RUNS = 400;

const asRaw = (v: Value) => (typeof v === 'number' ? String(v) : typeof v === 'string' ? v : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : '');

export function dataTable(wb: Workbook, spec: DataTableSpec): DataTableResult {
  const sheet = wb.sheets.find((s) => s.id === spec.sheetId);
  if (!sheet) return { ok: false, why: 'No se encontró la hoja.' };
  const { r0, c0, r1, c1 } = spec.rect;
  if (r1 <= r0 && c1 <= c0) return { ok: false, why: 'Seleccioná la tabla entera: los valores de entrada y la fórmula.' };
  if (!spec.rowInput && !spec.colInput) return { ok: false, why: 'Falta la celda de entrada (de la fila, de la columna o las dos).' };
  for (const k of [spec.rowInput, spec.colInput]) if (k && sheet.cells[k]?.raw.startsWith('=')) return { ok: false, why: `${k} tiene una fórmula: la celda de entrada tiene que ser un dato.` };
  const base = evaluateWorkbook(wb).values[spec.sheetId] ?? {};
  const val = (r: number, c: number) => base[toKey(r, c)] ?? null;
  const formula = (r: number, c: number) => sheet.cells[toKey(r, c)]?.raw.startsWith('=');

  const run = (inputs: Record<string, Value>) => {
    const book: Workbook = {
      ...wb,
      sheets: wb.sheets.map((s) => (s.id !== spec.sheetId ? s : { ...s, cells: { ...s.cells, ...Object.fromEntries(Object.entries(inputs).map(([k, v]) => [k, { ...s.cells[k], raw: asRaw(v) }])) } })),
    };
    return evaluateWorkbook(book).values[spec.sheetId] ?? {};
  };

  const cells: { key: string; value: Value }[] = [];
  let runs = 0;
  if (spec.rowInput && spec.colInput) {
    if (!formula(r0, c0)) return { ok: false, why: `La esquina (${toKey(r0, c0)}) tiene que tener la fórmula del resultado.` };
    if ((r1 - r0) * (c1 - c0) > MAX_RUNS) return { ok: false, why: `Son demasiadas combinaciones (hasta ${MAX_RUNS}).` };
    for (let r = r0 + 1; r <= r1; r++)
      for (let c = c0 + 1; c <= c1; c++) {
        const out = run({ [spec.rowInput]: val(r0, c), [spec.colInput]: val(r, c0) });
        runs++;
        cells.push({ key: toKey(r, c), value: out[toKey(r0, c0)] ?? null });
      }
    return { ok: true, cells, runs };
  }
  if (spec.colInput) {
    // Values down the left column, formulas along the top row.
    const outs = Array.from({ length: c1 - c0 }, (_, i) => c0 + 1 + i).filter((c) => formula(r0, c));
    if (!outs.length) return { ok: false, why: `Poné en la primera fila (desde ${toKey(r0, c0 + 1)}) las fórmulas de los resultados.` };
    if (r1 - r0 > MAX_RUNS) return { ok: false, why: `Son demasiados valores (hasta ${MAX_RUNS}).` };
    for (let r = r0 + 1; r <= r1; r++) {
      const out = run({ [spec.colInput]: val(r, c0) });
      runs++;
      for (const c of outs) cells.push({ key: toKey(r, c), value: out[toKey(r0, c)] ?? null });
    }
    return { ok: true, cells, runs };
  }
  const outs = Array.from({ length: r1 - r0 }, (_, i) => r0 + 1 + i).filter((r) => formula(r, c0));
  if (!outs.length) return { ok: false, why: `Poné en la primera columna (desde ${toKey(r0 + 1, c0)}) las fórmulas de los resultados.` };
  if (c1 - c0 > MAX_RUNS) return { ok: false, why: `Son demasiados valores (hasta ${MAX_RUNS}).` };
  for (let c = c0 + 1; c <= c1; c++) {
    const out = run({ [spec.rowInput!]: val(r0, c) });
    runs++;
    for (const r of outs) cells.push({ key: toKey(r, c), value: out[toKey(r, c0)] ?? null });
  }
  return { ok: true, cells, runs };
}

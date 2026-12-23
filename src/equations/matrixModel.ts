// The matrices of a sheet, for the equation diagram, and where each of their entries comes from.
// A «matrix» in a sheet is one of three things:
//  - a formula matrix: one formula fills the block (=MMULT(A;B) spills over E2:G4);
//  - a matrix assembled cell by cell: every cell has its own formula (or is data), and the block
//    is a matrix because another formula reads it whole (MINVERSA(K), MMULT) or it was named so;
//  - a field: one formula copied over a 2D block (the temperatures of a plate, T_i,j).
// For an entry, `elementSources` says which cells of which matrices it is made from: the row and
// the column of an MMULT, the mirrored entry of a TRANSPONER, or the cells its own formula reads
// (the entries of k₁ and k₂ that add up to an entry of K; the neighbours of a stencil).
// Pure: no DOM.

import { parseKey, rectLabel, toKey, type Rect } from '../model/address';
import type { Sheet, Value, Workbook } from '../model/types';
import { spillRect, type Spills } from '../engine/spill';
import { copiedBlock, relativeForms } from '../notation/blocks';
import { asMatrix, matrixRanges } from '../notation/matrices';
import { rectOfRange } from '../notation/pieces';
import { blockVarId, nameOf, symbolToTex } from './names';
import { parseFormula, walk, type Node } from './parse';

export type MatrixKind = 'formula' | 'assembled' | 'field';

export interface Matrix {
  /** sheetId!A1:C3 */
  id: string;
  sheetId: string;
  rect: Rect;
  range: string;
  kind: MatrixKind;
  /** Its name, in LaTeX (bold for a matrix, as textbooks write it). */
  symbol: string;
  label: string;
  /** For a formula matrix: the cell whose formula fills it. */
  anchor?: string;
  rows: number;
  cols: number;
  /** It has a name of its own (K, k_1): it wins over a bare range read whole somewhere. */
  named: boolean;
}

export interface ElementSource {
  /** The matrix the cells belong to (null: cells outside every matrix). */
  matrix: Matrix | null;
  /** The cells of that matrix the entry is made from. */
  cells: string[];
  /** How: a row, a column, the mirrored entry, the cells its formula reads, or the whole matrix. */
  how: 'fila' | 'columna' | 'traspuesta' | 'celdas' | 'toda';
}

export interface ElementView {
  matrix: Matrix;
  /** 1-based row and column of the entry inside its matrix. */
  i: number;
  j: number;
  sources: ElementSource[];
}

const isFormula = (raw: string | undefined) => !!raw && raw.startsWith('=') && raw.length > 1;
const size = (r: Rect) => (r.r1 - r.r0 + 1) * (r.c1 - r.c0 + 1);
/** Named matrices first (K, k₁: not the row of k₂ some check reads), then the smallest. */
const byPreference = (a: Matrix, b: Matrix) => Number(b.named) - Number(a.named) || size(a.rect) - size(b.rect);
const inside = (r: Rect, key: string) => {
  const { r: rr, c } = parseKey(key);
  return rr >= r.r0 && rr <= r.r1 && c >= r.c0 && c <= r.c1;
};

function parse(raw: string): Node | null {
  try {
    return parseFormula(raw);
  } catch {
    return null;
  }
}

/** Every matrix of a sheet, the formula ones first, then the named and read-whole ones, then fields. */
export function sheetMatrices(wb: Workbook, values: Record<string, Record<string, Value>>, spills: Spills, sheet: Sheet): Matrix[] {
  const vals = values[sheet.id] ?? {};
  const out: Matrix[] = [];
  const seen = new Set<string>();
  const forms = relativeForms(sheet);
  const add = (rect: Rect, kind: MatrixKind, anchor?: string) => {
    if (size(rect) < 2) return;
    const range = rectLabel(rect);
    // A block named or read whole that is one formula copied over rows and columns is a field.
    if (kind === 'assembled') {
      const top = toKey(rect.r0, rect.c0);
      const b = isFormula(sheet.cells[top]?.raw) ? copiedBlock(sheet, top, forms) : null;
      if (b && b.alongRows && b.alongCols && rectLabel(b.rect) === range) kind = 'field';
    }
    if (seen.has(range)) return;
    seen.add(range);
    const own = wb.vars?.[blockVarId(sheet.id, range)];
    const n = nameOf(wb, sheet, vals, toKey(rect.r0, rect.c0));
    // A name of its own (K, k_1, K_ff), or the name of its top-left cell without its index.
    const base = own?.symbol ? symbolToTex(own.symbol) : n.symbol.replace(/_\{[ij](,[ij])?\}$/, '');
    out.push({
      id: `${sheet.id}!${range}`,
      sheetId: sheet.id,
      rect,
      range,
      kind,
      symbol: own?.symbol || !base.startsWith('\\mathrm') ? asMatrix(base) : `\\mathbf{${range.replace(':', '{:}')}}`,
      label: own?.label ?? n.label,
      anchor,
      rows: rect.r1 - rect.r0 + 1,
      cols: rect.c1 - rect.c0 + 1,
      named: !!own?.symbol,
    });
  };
  // 1. Formula matrices: one formula spills over the block.
  for (const [anchor, area] of Object.entries(spills[sheet.id] ?? {})) add(spillRect(anchor, area), 'formula', anchor);
  // 2. Named as a matrix (Ecuación → Variable → toda la matriz, or an example's matrix).
  for (const id of Object.keys(wb.vars ?? {})) {
    const m = new RegExp(`^${sheet.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}!blk:([A-Z]+\\d+):([A-Z]+\\d+)$`).exec(id);
    if (!m) continue;
    const a = parseKey(m[1]), b = parseKey(m[2]);
    add({ r0: a.r, c0: a.c, r1: b.r, c1: b.c }, 'assembled');
  }
  // 3. Read whole by a formula of the sheet (MINVERSA(K), MMULT(A;B), a block of rows and columns).
  for (const [, cell] of Object.entries(sheet.cells)) {
    if (!isFormula(cell?.raw)) continue;
    const tree = parse(cell.raw);
    if (!tree) continue;
    for (const n of matrixRanges(tree)) if (n.t === 'range' && !n.sheet) add(rectOfRange(n), 'assembled');
  }
  // 4. Fields: one formula copied over rows and columns.
  const done = new Set<string>();
  for (const key of Object.keys(sheet.cells)) {
    if (done.has(key) || !isFormula(sheet.cells[key]?.raw)) continue;
    const b = copiedBlock(sheet, key, forms);
    if (!b) continue;
    for (let r = b.rect.r0; r <= b.rect.r1; r++) for (let c = b.rect.c0; c <= b.rect.c1; c++) done.add(toKey(r, c));
    if (b.alongRows && b.alongCols) add(b.rect, 'field');
  }
  return out;
}

/** The smallest matrix that holds a cell (an entry of K, not of a bigger block around it). */
export function matrixAt(ms: Matrix[], key: string): Matrix | null {
  return ms.filter((m) => inside(m.rect, key)).sort(byPreference)[0] ?? null;
}

/** The matrix exactly over a rectangle (to tell «the whole matrix is selected»). */
export const matrixOver = (ms: Matrix[], rect: Rect) => ms.find((m) => rectLabel(m.rect) === rectLabel(rect)) ?? null;

/** The values of a matrix, row by row (numbers; anything else as null). */
export function matrixValues(values: Record<string, Record<string, Value>>, m: Matrix): (number | null)[][] {
  const vals = values[m.sheetId] ?? {};
  const out: (number | null)[][] = [];
  for (let r = m.rect.r0; r <= m.rect.r1; r++) {
    const row: (number | null)[] = [];
    for (let c = m.rect.c0; c <= m.rect.c1; c++) {
      const v = vals[toKey(r, c)];
      row.push(typeof v === 'number' ? v : null);
    }
    out.push(row);
  }
  return out;
}

const rangeCells = (n: Extract<Node, { t: 'range' }>) => {
  const r = rectOfRange(n);
  const out: string[] = [];
  for (let rr = r.r0; rr <= r.r1; rr++) for (let c = r.c0; c <= r.c1; c++) out.push(toKey(rr, c));
  return { rect: r, cells: out };
};

/** Which cells of which matrices the entry at `key` is made from. */
export function elementSources(sheet: Sheet, ms: Matrix[], key: string): ElementView | null {
  const m = matrixAt(ms, key);
  if (!m) return null;
  const { r, c } = parseKey(key);
  const i = r - m.rect.r0 + 1, j = c - m.rect.c0 + 1;
  const sources: ElementSource[] = [];
  const holder = (k: string) => ms.filter((x) => x !== m && inside(x.rect, k)).sort(byPreference)[0] ?? null;
  const group = (cells: string[], how: ElementSource['how']) => {
    const by = new Map<Matrix | null, string[]>();
    for (const k of cells) {
      const h = inside(m.rect, k) ? m : holder(k);
      (by.get(h) ?? by.set(h, []).get(h)!).push(k);
    }
    for (const [mx, ks] of by) sources.push({ matrix: mx, cells: ks, how });
  };

  if (m.kind === 'formula' && m.anchor) {
    const tree = parse(sheet.cells[m.anchor]?.raw ?? '');
    const top = tree?.t === 'par' ? tree.a : tree;
    // MMULT(A; B) of two ranges: row i of A and column j of B.
    if (top?.t === 'fn' && top.f === 'MMULT' && top.args[0]?.t === 'range' && top.args[1]?.t === 'range') {
      const a = rangeCells(top.args[0]), b = rangeCells(top.args[1]);
      const rowA = a.cells.filter((k) => parseKey(k).r === a.rect.r0 + i - 1);
      const colB = b.cells.filter((k) => parseKey(k).c === b.rect.c0 + j - 1);
      const ma = matrixOver(ms, a.rect), mb = matrixOver(ms, b.rect);
      sources.push({ matrix: ma, cells: rowA, how: 'fila' }, { matrix: mb, cells: colB, how: 'columna' });
      return { matrix: m, i, j, sources };
    }
    // TRANSPONER(A): the entry (j, i) of A.
    if (top?.t === 'fn' && top.f === 'TRANSPOSE' && top.args[0]?.t === 'range') {
      const a = rangeCells(top.args[0]);
      sources.push({ matrix: matrixOver(ms, a.rect), cells: [toKey(a.rect.r0 + j - 1, a.rect.c0 + i - 1)], how: 'traspuesta' });
      return { matrix: m, i, j, sources };
    }
    // Anything else (MINVERSA(K)·F…): every entry depends on the whole of what it reads.
    if (tree) for (const n of walk(tree)) if (n.t === 'range' && !n.sheet) {
      const a = rangeCells(n);
      sources.push({ matrix: matrixOver(ms, a.rect), cells: a.cells, how: 'toda' });
    }
    return { matrix: m, i, j, sources };
  }

  // An entry with its own formula (assembled cell by cell, or a field): the cells it reads.
  const raw = sheet.cells[key]?.raw;
  const tree = isFormula(raw) ? parse(raw!) : null;
  if (tree) {
    const cells: string[] = [];
    for (const n of walk(tree)) {
      if (n.t === 'ref' && !n.sheet) cells.push(n.key);
      if (n.t === 'range' && !n.sheet && size(rectOfRange(n)) <= 64) cells.push(...rangeCells(n).cells);
    }
    group([...new Set(cells)], 'celdas');
  }
  return { matrix: m, i, j, sources };
}

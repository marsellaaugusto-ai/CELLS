import { colName, parseKey, toKey } from '../model/address';
import type { Cell, CellFormat, Sheet, SheetLayout, Workbook } from '../model/types';
import { newId } from '../model/types';
import { blockVarId, cellVarId, colVarId, rowVarId } from '../equations/names';
import type { SliderSpec } from '../model/slider';

// A small helper to write example workbooks by hand: put text, numbers and formulas in cells,
// style them, name the variables. Each example in this folder is a function that returns a
// Workbook built with it.

/** Column letter + row number, from 0-based indexes: at(0, 0) is "A1". */
export const at = toKey;
export const col = colName;

export class SheetDraft {
  readonly id = newId();
  readonly cells: Record<string, Cell> = {};
  readonly layout: SheetLayout = {};
  /** Variable names for the equations: dictionary id → symbol and label. */
  readonly vars: Record<string, { symbol: string; label?: string }> = {};

  constructor(readonly name: string) {
    this.width('A', 'A', 190); // labels; an example can change it
  }

  /** Writes a value or formula (Spanish names and ';' are fine), with an optional format. */
  set(key: string, raw: string | number, fmt?: CellFormat) {
    const prev = this.cells[key];
    this.cells[key] = { ...prev, raw: String(raw), ...(fmt || prev?.fmt ? { fmt: { ...prev?.fmt, ...fmt } } : {}) };
    return this;
  }

  /** Makes a cell already written a slider (see model/slider.ts). */
  slider(key: string, spec: SliderSpec) {
    this.cells[key] = { ...this.cells[key], raw: this.cells[key]?.raw ?? String(spec.min), slider: spec };
    return this;
  }

  /** Adds format to cells already written (or to empty cells). */
  style(range: string, fmt: CellFormat) {
    for (const key of keysOf(range)) this.cells[key] = { raw: this.cells[key]?.raw ?? '', fmt: { ...this.cells[key]?.fmt, ...fmt } };
    return this;
  }

  title(key: string, text: string) {
    return this.set(key, text, { bold: true, fontSize: 15 }).wide(key);
  }

  /** A line of explanation, across the sheet. */
  note(key: string, text: string, fmt?: CellFormat) {
    return this.set(key, text, { color: '#8a8f98', ...fmt }).wide(key);
  }

  /** Merges a cell with the ones to its right, so a long text shows whole. */
  wide(key: string, span = 22) {
    const { r, c } = parseKey(key);
    this.layout.merges = [...(this.layout.merges ?? []), { r0: r, r1: r, c0: c, c1: c + span - 1 }];
    return this;
  }

  width(fromCol: string, toCol: string, px: number) {
    const a = parseKey(`${fromCol}1`).c, b = parseKey(`${toCol}1`).c;
    this.layout.colWidths = { ...this.layout.colWidths };
    for (let c = a; c <= b; c++) this.layout.colWidths[String(c)] = px;
    return this;
  }

  /** Row heights (px), from one row number (1-based) to another. */
  height(fromRow: number, toRow: number, px: number) {
    this.layout.rowHeights = { ...this.layout.rowHeights };
    for (let r = fromRow - 1; r <= toRow - 1; r++) this.layout.rowHeights[String(r)] = px;
    return this;
  }

  /** A drop-down list of allowed values in these cells (Excel's data validation). */
  choices(range: string, list: string[]) {
    for (const key of keysOf(range)) this.cells[key] = { ...this.cells[key], raw: this.cells[key]?.raw ?? '', validation: { list } };
    return this;
  }

  /** Header filters (▾) on a block whose first row has the titles. */
  filter(range: string) {
    const [a, b] = range.split(':').map(parseKey);
    this.layout.autoFilter = { ref: { r0: a.r, c0: a.c, r1: b.r, c1: b.c } };
    return this;
  }

  /** Keeps the first rows and columns in view while scrolling. */
  freeze(rows: number, cols = 0) {
    this.layout.frozen = { rows, cols };
    return this;
  }

  /** A conditional format rule (Excel's shape), such as a color scale. */
  conditional(range: string, rule: Record<string, unknown>) {
    const priority = (this.layout.conditional?.length ?? 0) + 1;
    this.layout.conditional = [...(this.layout.conditional ?? []), { ref: range, rules: [{ priority, ...rule }] }];
    return this;
  }

  /**
   * Names a cell ("B4"), a block ("D11:W24"), a column ("B11:B51", the column is named as a whole) or a row ("H26:Q26") in
   * the equations.
   */
  variable(where: string, symbol: string, label?: string) {
    const [a, b] = where.split(':');
    const sameRow = b && parseKey(a).r === parseKey(b).r;
    const sameCol = b && parseKey(a).c === parseKey(b).c;
    const id = !b
      ? cellVarId(this.id, where)
      : sameRow
        ? rowVarId(this.id, parseKey(a).r)
        : sameCol
          ? colVarId(this.id, a)
          : blockVarId(this.id, where);
    this.vars[id] = { symbol, ...(label ? { label } : {}) };
    return this;
  }

  /** Names a matrix that a formula spills (the whole result, even a single row or column). */
  matrix(range: string, symbol: string, label?: string) {
    this.vars[blockVarId(this.id, range)] = { symbol, ...(label ? { label } : {}) };
    return this;
  }

  toSheet(): Sheet {
    let rows = 100, cols = 26;
    for (const key of Object.keys(this.cells)) {
      const { r, c } = parseKey(key);
      rows = Math.max(rows, r + 20);
      cols = Math.max(cols, c + 4);
    }
    return { id: this.id, name: this.name, cells: this.cells, rows, cols, layout: this.layout };
  }
}

/** Every key of "B2:D4" (or just "B2"). */
export function keysOf(range: string): string[] {
  const [a, b = a] = range.split(':');
  const p = parseKey(a), q = parseKey(b);
  const out: string[] = [];
  for (let r = p.r; r <= q.r; r++) for (let c = p.c; c <= q.c; c++) out.push(toKey(r, c));
  return out;
}

export function workbook(name: string, ...sheets: SheetDraft[]): Workbook {
  return {
    id: newId(),
    name,
    sheets: sheets.map((s) => s.toSheet()),
    updatedAt: new Date().toISOString(),
    vars: Object.assign({}, ...sheets.map((s) => s.vars)),
  };
}

/** Excel's three-color scale: blue for cold, yellow in the middle, red for hot. */
export const HEAT_SCALE = {
  type: 'colorScale',
  cfvo: [{ type: 'min' }, { type: 'percentile', value: 50 }, { type: 'max' }],
  color: [{ argb: 'FF2C7BB6' }, { argb: 'FFFFFFBF' }, { argb: 'FFD7191C' }],
};

/**
 * The heat colors on a fixed range, read from the fixed temperatures (edges, a pipe): blue at the
 * coldest, red at the hottest. Laplace's solution never goes past its boundary values, so this is
 * the physical range; a scale read from the data would blow a leftover of the iteration
 * (thousandths of a degree) up to full red when every edge is at the same temperature.
 */
export const heatScaleBetween = (cells: string) => ({
  ...HEAT_SCALE,
  cfvo: [
    { type: 'formula', value: `MIN(${cells})` },
    { type: 'formula', value: `(MIN(${cells})+MAX(${cells}))/2` },
    { type: 'formula', value: `MAX(${cells})` },
  ],
});

/** Cells for a field, with one decimal: small, but with a type size that still reads. */
export const FIELD: CellFormat = { numFmtCode: '0.0', fontSize: 10, align: 'center' };

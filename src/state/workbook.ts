import { parseKey, rectKeys, toKey, type Rect } from '../model/address';

const overlaps = (a: Rect, b: Rect) => a.r0 <= b.r1 && b.r0 <= a.r1 && a.c0 <= b.c1 && b.c0 <= a.c1;
import type { Cell, CellFormat, Sheet, SheetLayout, Validation, Workbook } from '../model/types';
import { newSheet, SHEET_LIMITS } from '../model/types';
import type { CanvasSpec } from '../canvas/types';
import type { View3DSpec } from '../view3d/types';
import type { SheetImage } from '../model/images';
import { switchMode, type Exercise } from '../model/exercise';
import { valueWithUnit } from '../units/units';
import { typedDate } from '../model/typedDate';
import { applyStructure, type StructureChange } from '../model/structure';
import { moveBlock, type BlockMove } from '../model/moveBlock';
import { applyBorders, clearFormats, copyFormats, type BorderKind } from '../model/cellFormats';
import type { BorderSide } from '../model/types';
import type { SliderSpec } from '../model/slider';
import { parseSliderFormula, sliderFormula } from '../model/sliderFormula';
import type { QuoteValue } from '../quotes/catalog';
import type { LinkValue } from '../links/catalog';
import type { Program } from '../programs/types';

export type Edit =
  | { type: 'setCell'; sheetId: string; key: string; raw: string }
  | { type: 'format'; sheetId: string; rect: Rect; patch: CellFormat }
  /** Data validation on a block (null takes it off). */
  | { type: 'validation'; sheetId: string; rect: Rect; validation: Validation | null }
  | { type: 'clear'; sheetId: string; rect: Rect }
  | { type: 'paste'; sheetId: string; r: number; c: number; rows: string[][] }
  | { type: 'sortRows'; sheetId: string; rect: Rect; byCol: number; desc: boolean }
  | { type: 'addRows'; sheetId: string; count: number }
  | { type: 'addCols'; sheetId: string; count: number }
  | { type: 'addSheet' }
  /** A sheet with these cells, by name: added, or its cells replaced if it exists (a table brought from outside). */
  | { type: 'putSheet'; name: string; cells: Record<string, Cell>; layout?: SheetLayout }
  | { type: 'renameSheet'; sheetId: string; name: string }
  | { type: 'deleteSheet'; sheetId: string }
  | { type: 'renameBook'; name: string }
  | { type: 'layout'; sheetId: string; patch: Partial<SheetLayout> }
  /**
   * Changes one canvas of a sheet from its current state (null removes it; it is added when new).
   * Given as a function, so two changes in a row (a field saved as a button is clicked) don't undo each other.
   */
  | { type: 'canvas'; sheetId: string; id: string; update(spec: CanvasSpec | undefined): CanvasSpec | null }
  /** Adds, changes or (null) removes a 3D view of the sheet. */
  | { type: 'view3d'; sheetId: string; id: string; update(spec: View3DSpec | undefined): View3DSpec | null }
  /** Adds, changes or (null) removes a picture placed on the sheet. */
  | { type: 'image'; sheetId: string; id: string; update(img: SheetImage | undefined): SheetImage | null }
  | { type: 'merge'; sheetId: string; rect: Rect }
  | { type: 'unmerge'; sheetId: string; rect: Rect }
  /** Names a cell or column in the variable dictionary; null removes the entry. */
  | { type: 'setVar'; id: string; def: { symbol: string; label?: string } | null }
  /** Iterative calculation settings (formulas that depend on themselves). */
  | { type: 'setCalc'; patch: NonNullable<Workbook['calc']> }
  /** Values brought from outside (null removes one); see quotes/. */
  | { type: 'quotes'; patch: Record<string, QuoteValue | null> }
  | { type: 'quoteSettings'; patch: NonNullable<Workbook['quoteSettings']> }
  /** Explorar's what-if setup; null takes it away. */
  | { type: 'whatif'; value: NonNullable<Workbook['whatif']> | null }
  /** The equation diagram's settings (motor-esquemas' «Personalizar»); null: back to the defaults. */
  | { type: 'esquema'; value: NonNullable<Workbook['esquema']> | null }
  | { type: 'solver'; value: NonNullable<Workbook['solver']> | null }
  /** Values brought from other books by ENLACE (null removes one); see links/. */
  | { type: 'links'; patch: Record<string, LinkValue | null> }
  /** Defines a name ("dolar_blue" → "'Hoja 1'!$B$2"), or removes it (ref null). */
  | { type: 'setName'; name: string; ref: string | null }
  /** Back to an earlier version (from the history): its sheets and settings, this book's id and name. */
  | { type: 'restore'; wb: Workbook }
  /** The sheet's exercise: its answers and options (null removes it). */
  | { type: 'exercise'; sheetId: string; exercise: Exercise | null }
  /** Student mode on (answers kept apart and emptied) or off (solutions back in their cells). */
  | { type: 'exerciseMode'; sheetId: string; on: boolean }
  /** Insert or delete rows or columns; every reference in the book follows (see model/structure.ts). */
  | ({ type: 'structure' } & StructureChange)
  /** Dragging a block by its border: the cells move and the formulas that pointed at them follow. */
  | ({ type: 'moveBlock' } & BlockMove)
  /** Borders of a block (the Bordes menu); 'none' takes them off. */
  | { type: 'borders'; sheetId: string; rect: Rect; kind: BorderKind; side?: BorderSide }
  /** Takes the formats off a block and keeps the values. */
  | { type: 'clearFormat'; sheetId: string; rect: Rect }
  /** Replaces a block: it is cleared, then `cells` (keys inside it) are written (Quitar duplicados). */
  | { type: 'replaceRect'; sheetId: string; rect: Rect; cells: Record<string, Cell> }
  /** Format painter: the formats of `src` (on sheet `fromSheet`) onto `rect`. */
  | { type: 'copyFormat'; sheetId: string; rect: Rect; fromSheet: string; src: Rect }
  /** Makes a cell a slider (or plain again, with null). */
  | { type: 'slider'; sheetId: string; key: string; spec: SliderSpec | null }
  /** Adds, changes or (null) removes a program (Programas mode); given as a function, like canvases. */
  | { type: 'program'; id: string; update(p: Program | undefined): Program | null };

/**
 * A cell with new text; mixed formats only make sense for the text they were made for. A value
 * typed with its unit ("12 kN", "2,5 m/s²") keeps the number and takes the unit as its format.
 */
function withRaw(prev: Cell | undefined, raw: string): Cell {
  const typed = raw.startsWith('=') || raw.startsWith("'") ? null : valueWithUnit(raw);
  if (typed) return withRaw({ ...prev, raw: '', fmt: { ...prev?.fmt, unit: typed.unit.label } }, String(typed.value));
  const cell: Cell = { ...prev, raw };
  if (cell.rich && prev?.raw !== raw) delete cell.rich;
  // A date or time typed in a cell without a number format gets one, as in Excel.
  const date = raw.startsWith('=') || raw.startsWith("'") || prev?.fmt?.numFmtCode ? null : typedDate(raw);
  if (date) cell.fmt = { ...prev?.fmt, numFmtCode: date.code };
  return cell;
}

function withCell(cells: Record<string, Cell>, key: string, cell: Cell | undefined) {
  const next = { ...cells };
  if (!cell || (cell.raw === '' && !cell.fmt && !cell.validation)) delete next[key];
  else next[key] = cell;
  return next;
}

/** withCell, changing `cells` in place (for a loop over many cells, on a copy made once). */
function setCell(cells: Record<string, Cell>, key: string, cell: Cell) {
  if (cell.raw === '' && !cell.fmt && !cell.validation) delete cells[key];
  else cells[key] = cell;
}

/** Above this many cells, a format or a rule reaches only as far as the sheet has something (a whole sheet is 200 000 cells). */
const BIG_RECT = 20_000;

/** The part of a block a format or a rule is written to: all of it, or for a huge one (Ctrl+A, whole columns) up to the last row and column in use. */
export function reach(s: Sheet, rect: Rect): Rect {
  if ((rect.r1 - rect.r0 + 1) * (rect.c1 - rect.c0 + 1) <= BIG_RECT) return rect;
  let r1 = -1, c1 = -1;
  for (const k of Object.keys(s.cells)) {
    const p = parseKey(k);
    if (p.r > r1) r1 = p.r;
    if (p.c > c1) c1 = p.c;
  }
  return { r0: rect.r0, c0: rect.c0, r1: Math.min(rect.r1, Math.max(r1, rect.r0)), c1: Math.min(rect.c1, Math.max(c1, rect.c0)) };
}

function updateSheet(wb: Workbook, sheetId: string, fn: (s: Sheet) => Sheet): Workbook {
  return { ...wb, sheets: wb.sheets.map((s) => (s.id === sheetId ? fn(s) : s)) };
}

function uniqueSheetName(wb: Workbook) {
  let n = wb.sheets.length + 1;
  while (wb.sheets.some((s) => s.name === `Hoja ${n}`)) n++;
  return `Hoja ${n}`;
}

export function applyEdit(wb: Workbook, edit: Edit): Workbook {
  switch (edit.type) {
    case 'setCell':
      return updateSheet(wb, edit.sheetId, (s) => {
        const prev = s.cells[edit.key];
        return { ...s, cells: withCell(s.cells, edit.key, withRaw(prev, edit.raw)) };
      });
    case 'validation':
      return updateSheet(wb, edit.sheetId, (s) => {
        const cells = { ...s.cells };
        for (const key of rectKeys(reach(s, edit.rect))) {
          const prev = cells[key] ?? { raw: '' };
          const next = { ...prev };
          if (edit.validation) next.validation = edit.validation;
          else delete next.validation;
          setCell(cells, key, next);
        }
        return { ...s, cells };
      });
    case 'format':
      return updateSheet(wb, edit.sheetId, (s) => {
        const cells = { ...s.cells };
        for (const key of rectKeys(reach(s, edit.rect))) {
          const prev = cells[key] ?? { raw: '' };
          const fmt: CellFormat = { ...prev.fmt, ...edit.patch };
          // A setting given as undefined is taken off (a unit removed).
          for (const k of Object.keys(fmt) as (keyof CellFormat)[]) if (fmt[k] === undefined) delete fmt[k];
          setCell(cells, key, { ...prev, fmt });
        }
        return { ...s, cells };
      });
    case 'clear':
      return updateSheet(wb, edit.sheetId, (s) => {
        const cells = { ...s.cells };
        for (const key of rectKeys(edit.rect)) {
          if (!cells[key]) continue;
          if (cells[key].fmt) cells[key] = withRaw(cells[key], '');
          else delete cells[key];
        }
        return { ...s, cells };
      });
    case 'paste':
      return updateSheet(wb, edit.sheetId, (s) => {
        let cells = s.cells;
        edit.rows.forEach((row, i) =>
          row.forEach((raw, j) => {
            // What would fall beyond the largest sheet is left out, as Excel does.
            if (edit.r + i >= SHEET_LIMITS.rows || edit.c + j >= SHEET_LIMITS.cols) return;
            const key = toKey(edit.r + i, edit.c + j);
            cells = withCell(cells, key, withRaw(cells[key], raw));
          }),
        );
        return {
          ...s,
          cells,
          rows: Math.min(SHEET_LIMITS.rows, Math.max(s.rows, edit.r + edit.rows.length)),
          cols: Math.min(SHEET_LIMITS.cols, Math.max(s.cols, edit.c + Math.max(0, ...edit.rows.map((r) => r.length)))),
        };
      });
    case 'sortRows':
      return updateSheet(wb, edit.sheetId, (s) => {
        const { r0, r1, c0, c1 } = edit.rect;
        const rows: (Cell | undefined)[][] = [];
        for (let r = r0; r <= r1; r++) {
          const row: (Cell | undefined)[] = [];
          for (let c = c0; c <= c1; c++) row.push(s.cells[toKey(r, c)]);
          rows.push(row);
        }
        const idx = edit.byCol - c0;
        const coll = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });
        rows.sort((a, b) => {
          const x = a[idx]?.raw ?? '';
          const y = b[idx]?.raw ?? '';
          if (x === '' || y === '') return x === y ? 0 : x === '' ? 1 : -1; // blanks last
          const nx = Number(x.replace(',', '.'));
          const ny = Number(y.replace(',', '.'));
          const cmp = !isNaN(nx) && !isNaN(ny) ? nx - ny : coll.compare(x, y);
          return edit.desc ? -cmp : cmp;
        });
        let cells = s.cells;
        rows.forEach((row, i) => row.forEach((cell, j) => (cells = withCell(cells, toKey(r0 + i, c0 + j), cell))));
        return { ...s, cells };
      });
    case 'addRows':
      return updateSheet(wb, edit.sheetId, (s) => ({ ...s, rows: Math.min(SHEET_LIMITS.rows, s.rows + edit.count) }));
    case 'addCols':
      return updateSheet(wb, edit.sheetId, (s) => ({ ...s, cols: Math.min(SHEET_LIMITS.cols, s.cols + edit.count) }));
    case 'addSheet':
      return { ...wb, sheets: [...wb.sheets, newSheet(uniqueSheetName(wb))] };
    case 'putSheet': {
      const at = wb.sheets.findIndex((s) => s.name.toLowerCase() === edit.name.toLowerCase());
      const rows = Math.max(100, ...Object.keys(edit.cells).map((k) => parseKey(k).r + 1));
      const base = at >= 0 ? wb.sheets[at] : newSheet(edit.name);
      const sheet = { ...base, cells: edit.cells, rows: Math.max(base.rows, rows), ...(edit.layout ? { layout: { ...base.layout, ...edit.layout } } : {}) };
      return { ...wb, sheets: at >= 0 ? wb.sheets.map((s, i) => (i === at ? sheet : s)) : [...wb.sheets, sheet] };
    }
    case 'renameSheet': {
      const name = edit.name.trim();
      if (!name || wb.sheets.some((s) => s.id !== edit.sheetId && s.name.toLowerCase() === name.toLowerCase())) return wb;
      return updateSheet(wb, edit.sheetId, (s) => ({ ...s, name }));
    }
    case 'deleteSheet':
      return wb.sheets.length > 1 ? { ...wb, sheets: wb.sheets.filter((s) => s.id !== edit.sheetId) } : wb;
    case 'renameBook':
      return edit.name.trim() ? { ...wb, name: edit.name.trim() } : wb;
    case 'layout':
      return updateSheet(wb, edit.sheetId, (s) => {
        const layout: SheetLayout = { ...s.layout, ...edit.patch };
        // A part set to undefined is taken away.
        for (const k of Object.keys(layout) as (keyof SheetLayout)[]) if (layout[k] === undefined) delete layout[k];
        return { ...s, layout };
      });
    case 'canvas': {
      const sheet = wb.sheets.find((s) => s.id === edit.sheetId);
      if (!sheet) return wb;
      const list = sheet.layout?.canvases ?? [];
      const cur = list.find((c) => c.id === edit.id);
      const next = edit.update(cur);
      if (next === cur || (next === null && !cur)) return wb;
      const canvases = next === null ? list.filter((c) => c.id !== edit.id) : cur ? list.map((c) => (c.id === edit.id ? next : c)) : [...list, next];
      return updateSheet(wb, edit.sheetId, (s) => ({ ...s, layout: { ...s.layout, canvases } }));
    }
    case 'view3d': {
      const sheet = wb.sheets.find((s) => s.id === edit.sheetId);
      if (!sheet) return wb;
      const list = sheet.layout?.views3d ?? [];
      const cur = list.find((c) => c.id === edit.id);
      const next = edit.update(cur);
      if (next === cur || (next === null && !cur)) return wb;
      const views3d = next === null ? list.filter((c) => c.id !== edit.id) : cur ? list.map((c) => (c.id === edit.id ? next : c)) : [...list, next];
      return updateSheet(wb, edit.sheetId, (s) => ({ ...s, layout: { ...s.layout, views3d } }));
    }
    case 'image': {
      const sheet = wb.sheets.find((s) => s.id === edit.sheetId);
      if (!sheet) return wb;
      const list = sheet.layout?.images ?? [];
      const cur = list.find((c) => c.id === edit.id);
      const next = edit.update(cur);
      if (next === cur || (next === null && !cur)) return wb;
      const images = next === null ? list.filter((c) => c.id !== edit.id) : cur ? list.map((c) => (c.id === edit.id ? next : c)) : [...list, next];
      return updateSheet(wb, edit.sheetId, (s) => ({ ...s, layout: { ...s.layout, images } }));
    }
    case 'merge': {
      const { rect } = edit;
      if (rect.r0 === rect.r1 && rect.c0 === rect.c1) return wb;
      return updateSheet(wb, edit.sheetId, (s) => {
        // Like Excel, only the top-left value survives a merge.
        let cells = s.cells;
        for (const key of rectKeys(rect)) {
          if (key === toKey(rect.r0, rect.c0) || !cells[key]) continue;
          cells = withCell(cells, key, withRaw(cells[key], ''));
        }
        const merges = (s.layout?.merges ?? []).filter((m) => !overlaps(m, rect));
        return { ...s, cells, layout: { ...s.layout, merges: [...merges, { ...rect }] } };
      });
    }
    case 'setVar': {
      const vars = { ...wb.vars };
      if (edit.def?.symbol.trim()) vars[edit.id] = { symbol: edit.def.symbol.trim(), ...(edit.def.label?.trim() ? { label: edit.def.label.trim() } : {}) };
      else delete vars[edit.id];
      return { ...wb, vars };
    }
    case 'setCalc':
      return { ...wb, calc: { ...wb.calc, ...edit.patch } };
    case 'quotes': {
      const quotes = { ...wb.quotes };
      for (const [k, v] of Object.entries(edit.patch)) if (v) quotes[k] = v; else delete quotes[k];
      return { ...wb, quotes };
    }
    case 'links': {
      const links = { ...wb.links };
      for (const [k, v] of Object.entries(edit.patch)) if (v) links[k] = v; else delete links[k];
      return { ...wb, links };
    }
    case 'setName': {
      const names = { ...wb.names };
      // A name is one, whatever its capitals: the old spelling goes.
      for (const n of Object.keys(names)) if (n.toLowerCase() === edit.name.toLowerCase()) delete names[n];
      if (edit.ref) names[edit.name] = edit.ref;
      return { ...wb, names };
    }
    case 'whatif': {
      if (edit.value) return { ...wb, whatif: edit.value };
      const { whatif: _gone, ...rest } = wb; // eslint-disable-line @typescript-eslint/no-unused-vars
      return rest;
    }
    case 'esquema': {
      if (edit.value) return { ...wb, esquema: edit.value };
      const { esquema: _gone, ...rest } = wb; // eslint-disable-line @typescript-eslint/no-unused-vars
      return rest;
    }
    case 'solver': {
      if (edit.value) return { ...wb, solver: edit.value };
      const { solver: _gone, ...rest } = wb; // eslint-disable-line @typescript-eslint/no-unused-vars
      return rest;
    }
    case 'quoteSettings':
      return { ...wb, quoteSettings: { ...wb.quoteSettings, ...edit.patch } };
    case 'exercise':
      return updateSheet(wb, edit.sheetId, (s) => {
        const next = { ...s };
        if (edit.exercise) next.exercise = edit.exercise;
        else delete next.exercise;
        return next;
      });
    case 'exerciseMode':
      return updateSheet(wb, edit.sheetId, (s) => {
        if (!s.exercise || s.exercise.on === edit.on) return s;
        const { cells, exercise } = switchMode(s.cells, s.exercise, edit.on);
        return { ...s, cells, exercise };
      });
    case 'structure':
      return applyStructure(wb, edit);
    case 'moveBlock':
      return moveBlock(wb, edit);
    case 'borders':
      return updateSheet(wb, edit.sheetId, (s) => ({ ...s, cells: applyBorders(s.cells, edit.rect, edit.kind, edit.side) }));
    case 'clearFormat':
      return updateSheet(wb, edit.sheetId, (s) => ({ ...s, cells: clearFormats(s.cells, edit.rect) }));
    case 'replaceRect':
      return updateSheet(wb, edit.sheetId, (s) => {
        const cells = { ...s.cells };
        for (const key of rectKeys(edit.rect)) delete cells[key];
        return { ...s, cells: { ...cells, ...edit.cells } };
      });
    case 'copyFormat': {
      const from = wb.sheets.find((s) => s.id === edit.fromSheet);
      if (!from) return wb;
      return updateSheet(wb, edit.sheetId, (s) => ({ ...s, cells: copyFormats(from.cells, edit.src, s.cells, edit.rect) }));
    }
    case 'slider':
      return updateSheet(wb, edit.sheetId, (s) => {
        const prev = s.cells[edit.key] ?? { raw: '' };
        const next = { ...prev };
        // A =DESLIZADOR(…) cell keeps its range in the formula: a new range rewrites it, and
        // taking the slider off leaves the plain number.
        const f = prev.raw.startsWith('=') ? parseSliderFormula(prev.raw) : null;
        if (f) next.raw = edit.spec ? sliderFormula(f.value, edit.spec) : String(f.value);
        else if (edit.spec) next.slider = edit.spec;
        else delete next.slider;
        return { ...s, cells: { ...s.cells, [edit.key]: next } };
      });
    case 'program': {
      const list = wb.programs ?? [];
      const cur = list.find((p) => p.id === edit.id);
      const next = edit.update(cur);
      if (next === cur || (next === null && !cur)) return wb;
      const programs = next === null ? list.filter((p) => p.id !== edit.id) : cur ? list.map((p) => (p.id === edit.id ? next : p)) : [...list, next];
      return { ...wb, programs };
    }
    case 'restore':
      return { ...edit.wb, id: wb.id, name: wb.name, updatedAt: wb.updatedAt };
    case 'unmerge':
      return updateSheet(wb, edit.sheetId, (s) => ({
        ...s,
        layout: { ...s.layout, merges: (s.layout?.merges ?? []).filter((m) => !overlaps(m, edit.rect)) },
      }));
  }
}

/** Raw text of a block of cells, tab-separated like Excel and Google Sheets put on the clipboard. */
export function rectToTsv(sheet: Sheet, rect: Rect): string {
  const lines: string[] = [];
  for (let r = rect.r0; r <= rect.r1; r++) {
    const row: string[] = [];
    for (let c = rect.c0; c <= rect.c1; c++) {
      const raw = sheet.cells[toKey(r, c)]?.raw ?? '';
      // Quoted like Excel does, so a tab, a line break or a leading quote survives the trip.
      row.push(/[\t\n\r]|^"/.test(raw) ? `"${raw.replace(/"/g, '""')}"` : raw);
    }
    lines.push(row.join('\t'));
  }
  return lines.join('\n');
}

export function usedRect(sheet: Sheet): Rect | null {
  const keys = Object.keys(sheet.cells).filter((k) => sheet.cells[k].raw !== '');
  if (!keys.length) return null;
  let r1 = 0;
  let c1 = 0;
  for (const k of keys) {
    const { r, c } = parseKey(k);
    r1 = Math.max(r1, r);
    c1 = Math.max(c1, c);
  }
  return { r0: 0, c0: 0, r1, c1 };
}

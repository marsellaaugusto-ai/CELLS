import type { LinkValue } from '../links/catalog';
import type { QuoteValue } from '../quotes/catalog';
export type NumFmt = 'general' | 'number2' | 'currency' | 'percent' | 'fraction' | 'exact';
export type Align = 'left' | 'center' | 'right' | 'justify' | 'distributed' | 'fill' | 'centerContinuous';
export type Tint = 'none' | 'blue' | 'green' | 'teal' | 'orange' | 'yellow' | 'red' | 'purple';

export type VAlign = 'top' | 'middle' | 'bottom' | 'justify' | 'distributed';
/** Excel's border styles, kept by name so they go back unchanged. */
export type BorderStyle =
  | 'thin' | 'medium' | 'thick' | 'dashed' | 'dotted' | 'double' | 'hair'
  | 'mediumDashed' | 'dashDot' | 'mediumDashDot' | 'dashDotDot' | 'mediumDashDotDot' | 'slantDashDot';

export interface BorderSide {
  style: BorderStyle;
  /** '#rrggbb' */
  color?: string;
}

export interface CellFormat {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  align?: Align;
  valign?: VAlign;
  wrap?: boolean;
  /** Presets offered in the Formato panel. */
  numFmt?: NumFmt;
  /** Excel number format code, e.g. 'dd/mm/yyyy' or '#,##0.00 "kg"'. Wins over numFmt. */
  numFmtCode?: string;
  /** Unit of measure of the value ("kN", "m/s²"): shown after the number and checked in formulas (see units/). */
  unit?: string;
  /** Preset tile colors offered in the Formato panel. */
  tint?: Tint;
  /** Exact background color ('#rrggbb'), e.g. from an imported file. Wins over tint. */
  fill?: string;
  /** Exact text color ('#rrggbb'). */
  color?: string;
  /** Points, like Excel. */
  fontSize?: number;
  fontFamily?: string;
  border?: { top?: BorderSide; right?: BorderSide; bottom?: BorderSide; left?: BorderSide };
}

export type RuleOp = 'between' | 'notBetween' | 'greaterThan' | 'lessThan' | 'greaterThanOrEqual' | 'lessThanOrEqual' | 'equal' | 'notEqual';

/** A numeric rule: a number (any, or whole) between two limits, above or below one (see review/rules). */
export interface NumberRule {
  kind: 'decimal' | 'whole';
  op: RuleOp;
  a: number;
  b?: number;
}

export interface Validation {
  /** Allowed values when the rule is a plain list, offered as suggestions while typing. */
  list: string[] | null;
  /** A numeric rule set in Cells. */
  rule?: NumberRule;
  /** The rule exactly as it came from Excel, written back unchanged on export. */
  excel?: unknown;
}

/** A piece of text with its own format, for cells that mix formats (m², bold words…). */
export interface RichRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  /** '#rrggbb' */
  color?: string;
  /** Points. */
  size?: number;
  font?: string;
  vertAlign?: 'superscript' | 'subscript';
}

export interface Cell {
  /** What the person typed: a value, or a formula starting with '='. A leading ' forces text. */
  raw: string;
  fmt?: CellFormat;
  /** Comment shown on hover (Excel "note"). */
  note?: string;
  link?: string;
  /** Last value Excel or Google Sheets calculated, used when Cells can't calculate the formula itself. */
  cached?: number | string | boolean | ErrorValue;
  validation?: Validation;
  /** Mixed formats inside the text, as Excel stores them. Dropped when the text is edited. */
  rich?: RichRun[];
  /** The cell is a slider: its value moves between a minimum and a maximum (see model/slider.ts). */
  slider?: import('./slider').SliderSpec;
}

export interface Range {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

export interface SheetLayout {
  /** Pixel widths/heights by 0-based column/row index; missing = default. */
  colWidths?: Record<string, number>;
  rowHeights?: Record<string, number>;
  hiddenCols?: number[];
  hiddenRows?: number[];
  merges?: Range[];
  frozen?: { rows: number; cols: number };
  /** Conditional formatting rules from Excel, kept so they survive a round trip. */
  conditional?: unknown[];
  /** Charts placed on the sheet (Cells' own; Excel's charts aren't imported). */
  charts?: import('./charts').ChartSpec[];
  /** Canvases where functions, conics, points and vectors read from the sheet are drawn. */
  canvases?: import('../canvas/types').CanvasSpec[];
  /** 3D views (surfaces, clouds of points, bars), shown in the right panel. */
  views3d?: import('../view3d/types').View3DSpec[];
  /** Pictures placed on the sheet (charts, canvases, 3D views or diagrams as PNG), see model/images.ts. */
  images?: import('./images').SheetImage[];
  /** Excel page setup (paper, orientation, margins, scale), kept for the round trip. */
  pageSetup?: Record<string, unknown>;
  /** Excel header and footer ("&L…&C…&R…", see print/headerFooter.ts). */
  headerFooter?: import('../print/setup').HeaderFooter;
  /** Minigráficos: a small chart inside cells, drawn from a row or column of numbers (see model/sparklines.ts). */
  sparklines?: import('./sparklines').SparkGroup[];
  /** Filtros en encabezados: the rows under a header row that some columns' values leave out (see model/autoFilter.ts). */
  autoFilter?: import('./autoFilter').AutoFilter;
  /** Protected blocks of cells: they still calculate, but are edited only after opening them (see model/groups.ts). */
  groups?: import('./groups').CellGroup[];
}

export interface Sheet {
  id: string;
  name: string;
  /** Keyed by A1-style address, e.g. "B3". Missing key = empty cell. */
  cells: Record<string, Cell>;
  rows: number;
  cols: number;
  layout?: SheetLayout;  /** An exercise for students on this sheet (see model/exercise.ts). */
  exercise?: import('./exercise').Exercise;
}

/** The largest sheet, the same as Excel's (so an .xlsx always fits): 1,048,576 rows × 16,384 columns (A to XFD). */
export const SHEET_LIMITS = { rows: 1_048_576, cols: 16_384 };

export interface Workbook {
  id: string;
  name: string;
  sheets: Sheet[];
  updatedAt: string;
  /** Named ranges: name → reference, e.g. { Precios: "'Hoja 1'!$D$2:$D$9" }. */
  names?: Record<string, string>;
  /** The file's base font (Excel's "Normal" style), used by cells that don't set their own. */
  defaultFont?: { name: string; size: number };
  /**
   * Variable dictionary for the Ecuación panel: what a cell ("sheetId!B4") or a whole column
   * ("sheetId!col:B") is called in equations. Written by hand; headers fill in the rest.
   */
  vars?: Record<string, { symbol: string; label?: string }>;
  /** Iterative calculation for formulas that depend on themselves (on, 1000 sweeps, 0.001 by default). */
  calc?: { on?: boolean; maxIterations?: number; maxChange?: number };
  /** Values COTIZACION brought from outside (dollar, inflation…), by request key (quotes/catalog.ts). */
  quotes?: Record<string, QuoteValue>;
  /** How often today's values are brought again, in minutes (15 by default; 0: only by hand). */
  quoteSettings?: { every?: number };
  /** Values ENLACE brought from other books, by key (links/catalog.ts). */
  links?: Record<string, LinkValue>;
  /**
   * The equation diagram's look, as chosen in its «Personalizar» panel (motor-esquemas' settings:
   * skin, cards across or down, notation, palette, zoom…), kept with the book.
   */
  esquema?: Record<string, unknown>;
  /** Explorar → Escenarios, Tornado and Monte Carlo: what changes and what is watched (see whatif/). */
  whatif?: import('../whatif/model').WhatIf;
  /** Explorar → Solver: the result to make best, the cells that change and the conditions (see solver/). */
  solver?: import('../solver/model').SolverSpec;
  /** Programas: programs drawn as nodes, each one a sheet function (see programs/). */
  programs?: import('../programs/types').Program[];
}

export interface WorkbookSummary {
  id: string;
  name: string;
  updatedAt: string;
}

export type ErrorValue = { error: string };
export type Value = number | string | boolean | null | ErrorValue;

export const isError = (v: Value): v is ErrorValue =>
  typeof v === 'object' && v !== null && 'error' in v;

export const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

/** Columns a sheet has at least (A to GR): room to the right without adding columns by hand. */
export const DEFAULT_COLS = 200;
/** Rows a sheet has at least: room below without adding rows by hand. */
export const DEFAULT_ROWS = 1000;

export function newSheet(name: string): Sheet {
  return { id: newId(), name, cells: {}, rows: DEFAULT_ROWS, cols: DEFAULT_COLS };
}

export function newWorkbook(name = 'Libro sin título'): Workbook {
  return { id: newId(), name, sheets: [newSheet('Hoja 1')], updatedAt: new Date().toISOString() };
}

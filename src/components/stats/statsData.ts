import { colName, toKey, type Rect } from '../../model/address';
import type { Value } from '../../model/types';

// What the Estadística card reads from the selected block: one variable per column (its name from
// a title row, if there is one), the rows where two columns both have numbers (for correlation
// and regression), and the block as a table of counts when it is one (for χ²).

export const MAX_VARS = 8;

export interface Variable {
  name: string;
  /** Column index on the sheet. */
  col: number;
  /** Its numbers, in order, skipping empty and text cells. */
  values: number[];
  /** The data range, without the title row: B3:B40. */
  range: string;
}

export interface StatsTable {
  header: boolean;
  vars: Variable[];
  /** The block as counts (non-negative whole numbers), labels aside; null if it isn't one. */
  counts: number[][] | null;
}

const isNum = (v: Value | undefined): v is number => typeof v === 'number' && Number.isFinite(v);
const isText = (v: Value | undefined) => typeof v === 'string' && v.trim() !== '';

export function readTable(values: Record<string, Value>, rect: Rect): StatsTable {
  const width = Math.min(rect.c1 - rect.c0 + 1, MAX_VARS);
  const cols = Array.from({ length: width }, (_, i) => rect.c0 + i);
  // A title row: text and no numbers, with numbers below it.
  const first = cols.map((c) => values[toKey(rect.r0, c)]);
  const header = rect.r1 > rect.r0 && first.some(isText) && !first.some(isNum) && cols.some((c) => isNum(values[toKey(rect.r0 + 1, c)]));
  const top = header ? rect.r0 + 1 : rect.r0;
  const vars: Variable[] = [];
  for (const c of cols) {
    const nums: number[] = [];
    for (let r = top; r <= rect.r1; r++) {
      const v = values[toKey(r, c)];
      if (isNum(v)) nums.push(v);
    }
    if (!nums.length) continue;
    const title = header ? values[toKey(rect.r0, c)] : null;
    vars.push({ name: isText(title) ? String(title).trim() : `Columna ${colName(c)}`, col: c, values: nums, range: `${colName(c)}${top + 1}:${colName(c)}${rect.r1 + 1}` });
  }
  return { header, vars, counts: countsOf(values, rect, top) };
}

/** Pairs (x, y) from the rows where both columns have a number. */
export function pairs(values: Record<string, Value>, rect: Rect, header: boolean, cx: number, cy: number): { x: number[]; y: number[] } {
  const x: number[] = [], y: number[] = [];
  for (let r = header ? rect.r0 + 1 : rect.r0; r <= rect.r1; r++) {
    const a = values[toKey(r, cx)], b = values[toKey(r, cy)];
    if (isNum(a) && isNum(b)) x.push(a), y.push(b);
  }
  return { x, y };
}

function countsOf(values: Record<string, Value>, rect: Rect, top: number): number[][] | null {
  // A first column of labels is allowed.
  const left = isText(values[toKey(top, rect.c0)]) ? rect.c0 + 1 : rect.c0;
  if (rect.r1 - top < 1 || rect.c1 - left < 1) return null;
  const out: number[][] = [];
  for (let r = top; r <= rect.r1; r++) {
    const row: number[] = [];
    for (let c = left; c <= rect.c1; c++) {
      const v = values[toKey(r, c)];
      if (!isNum(v) || v < 0 || !Number.isInteger(v)) return null;
      row.push(v);
    }
    out.push(row);
  }
  return out;
}

/** The summary as live formulas, one column per variable, ready to paste: labels first. */
export function summaryFormulas(vars: Variable[]): string[][] {
  const rows: [string, (r: string) => string][] = [
    ['n', (r) => `=CONTAR(${r})`],
    ['Media', (r) => `=PROMEDIO(${r})`],
    ['Desvío estándar', (r) => `=DESVEST.M(${r})`],
    ['Error estándar', (r) => `=DESVEST.M(${r})/RAIZ(CONTAR(${r}))`],
    ['IC 95 % de la media (±)', (r) => `=INTERVALO.CONFIANZA.T(0,05;DESVEST.M(${r});CONTAR(${r}))`],
    ['Mínimo', (r) => `=MIN(${r})`],
    ['Cuartil 1', (r) => `=CUARTIL.INC(${r};1)`],
    ['Mediana', (r) => `=MEDIANA(${r})`],
    ['Cuartil 3', (r) => `=CUARTIL.INC(${r};3)`],
    ['Máximo', (r) => `=MAX(${r})`],
    ['Asimetría', (r) => `=COEFICIENTE.ASIMETRIA(${r})`],
    ['Curtosis', (r) => `=CURTOSIS(${r})`],
    ['Normalidad (p de Shapiro–Wilk)', (r) => `=SHAPIRO.WILK(${r})`],
  ];
  return [['Resumen', ...vars.map((v) => v.name)], ...rows.map(([label, f]) => [label, ...vars.map((v) => f(v.range))])];
}

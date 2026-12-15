import { parseKey, toKey } from './address';
import type { Sheet, Workbook } from './types';
import { spillRect, type Spills } from '../engine/spill';
import { symbolToTex, texToPlain } from '../equations/names';

// Which blocks of a sheet are matrices, to draw them with brackets as on paper:
//   • a block named in the dictionary (A, K, B…): data or formulas, solid brackets;
//   • a matrix a formula spilled (MINVERSA, AUTOVALORES…): a result, dashed brackets.
// Each one gets its color and a small tag with its name.

export interface MatrixMark {
  r0: number;
  c0: number;
  r1: number;
  c1: number;
  /** Its name as plain text (A, K, u_mm), or null when it has none yet. */
  label: string | null;
  /** What the name stands for, from the dictionary («Temperatura de la placa (°C)»), or null. */
  about?: string | null;
  /** True for a result spilled by a formula. */
  spilled: boolean;
  /** Which of the mark colors it uses. */
  color: number;
}

export const MATRIX_MARK_COLORS = 6;

export function matrixMarks(wb: Workbook, sheet: Sheet, spills: Spills): MatrixMark[] {
  const marks = new Map<string, MatrixMark>();
  const prefix = `${sheet.id}!blk:`;
  const nameOf = (range: string) => {
    const symbol = wb.vars?.[`${prefix}${range}`]?.symbol;
    return symbol ? texToPlain(symbolToTex(symbol)) : null;
  };
  const aboutOf = (range: string) => wb.vars?.[`${prefix}${range}`]?.label ?? null;
  for (const id of Object.keys(wb.vars ?? {})) {
    if (!id.startsWith(prefix)) continue;
    const range = id.slice(prefix.length);
    const [a, b] = range.split(':').map(parseKey);
    if (!b || (a.r === b.r && a.c === b.c)) continue;
    marks.set(range, { r0: a.r, c0: a.c, r1: b.r, c1: b.c, label: nameOf(range), about: aboutOf(range), spilled: false, color: 0 });
  }
  for (const [anchor, area] of Object.entries(spills[sheet.id] ?? {})) {
    const r = spillRect(anchor, area);
    const range = `${anchor}:${toKey(r.r1, r.c1)}`;
    marks.set(range, { ...r, label: nameOf(range), about: aboutOf(range), spilled: true, color: 0 });
  }
  // Colors in reading order, so they stay put while the sheet is edited elsewhere.
  const out = [...marks.values()].sort((x, y) => x.r0 - y.r0 || x.c0 - y.c0);
  out.forEach((m, i) => (m.color = i % MATRIX_MARK_COLORS));
  return out;
}

/** What a matrix's tag says when the mouse rests on it. */
export function matrixTip(m: MatrixMark, range: string): string {
  const what = m.spilled ? 'resultado de una fórmula que se desborda (corchetes segmentados)' : 'bloque con nombre en el diccionario de variables (corchetes llenos)';
  return `${m.label}${m.about ? ` · ${m.about}` : ''}\nMatriz ${range}: ${what}. Las fórmulas y el esquema la llaman ${m.label}.`;
}

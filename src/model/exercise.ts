// Exercise mode: a sheet becomes an exercise for students. The teacher solves it and marks the
// answer cells; in student mode those cells are emptied (the solution is kept apart), everything
// else is protected, and the student's answers are checked against what the teacher's solution
// gives, within a tolerance. The check uses the teacher's formulas for every answer at once, so
// an answer that depends on an earlier one is judged by the right value even if that one was wrong.

import type { Computed } from '../engine/evaluate';
import { evaluateWorkbook } from '../engine/evaluate';
import type { Value, Workbook } from './types';
import { isError } from './types';
import { toKey } from './address';
import { touched } from './groups';
import type { Edit } from '../state/workbook';

export interface Answer {
  /** The teacher's content for the cell (a value or a formula), kept apart in student mode. */
  solution: string;
  /** Relative tolerance for numbers (0.01 = 1 %). */
  tol: number;
  /** Shown to the student when the answer is wrong. */
  hint?: string;
}

export interface Exercise {
  /** Student mode. */
  on: boolean;
  answers: Record<string, Answer>;
  /** Checked while the student types, instead of on "Comprobar". */
  instant?: boolean;
  /** SHA-256 of the PIN that leaves student mode, if one was set. */
  pin?: string;
}

export const DEFAULT_TOL = 0.01;

/** Does the student's value match the expected one? Numbers within the tolerance, text ignoring case and spaces. */
export function matches(got: Value, want: Value, tol: number): boolean {
  if (got === null || got === '' || (typeof got === 'object' && isError(got))) return false;
  if (typeof want === 'number') {
    const n = typeof got === 'number' ? got : Number(String(got).replace(',', '.'));
    if (!Number.isFinite(n)) return false;
    return Math.abs(n - want) <= Math.max(tol * Math.abs(want), 1e-9);
  }
  if (typeof want === 'boolean') return got === want || String(got).toUpperCase() === (want ? 'VERDADERO' : 'FALSO');
  if (typeof want === 'string') return String(got).trim().toLowerCase() === want.trim().toLowerCase();
  return false;
}

export interface CheckResult {
  /** Per answer cell: right or wrong (empty counts as not answered). */
  cells: Record<string, 'right' | 'wrong' | 'empty'>;
  right: number;
  total: number;
}

/** Checks the student's answers on a sheet against the teacher's solution. */
export function checkExercise(wb: Workbook, sheetId: string, values: Computed): CheckResult {
  const sheet = wb.sheets.find((s) => s.id === sheetId);
  const ex = sheet?.exercise;
  const out: CheckResult = { cells: {}, right: 0, total: 0 };
  if (!sheet || !ex) return out;
  // The book as the teacher solved it: every answer cell holds its solution.
  const solved: Workbook = {
    ...wb,
    sheets: wb.sheets.map((s) =>
      s.id !== sheetId
        ? s
        : { ...s, cells: { ...s.cells, ...Object.fromEntries(Object.entries(ex.answers).map(([k, a]) => [k, { ...s.cells[k], raw: a.solution }])) } },
    ),
  };
  const want = evaluateWorkbook(solved).values[sheetId] ?? {};
  for (const [key, a] of Object.entries(ex.answers)) {
    out.total++;
    const raw = sheet.cells[key]?.raw ?? '';
    if (!raw.trim()) out.cells[key] = 'empty';
    else if (matches(values[sheetId]?.[key] ?? null, want[key] ?? null, a.tol)) {
      out.cells[key] = 'right';
      out.right++;
    } else out.cells[key] = 'wrong';
  }
  return out;
}

/**
 * Student mode on: the answers keep the teacher's content as their solution and their cells are
 * emptied (the format stays). Off: the solutions go back into their cells.
 */
export function switchMode(cells: Record<string, import('./types').Cell>, ex: Exercise, on: boolean) {
  const next = { ...cells };
  const answers: Record<string, Answer> = {};
  for (const [key, a] of Object.entries(ex.answers)) {
    if (on) {
      answers[key] = { ...a, solution: cells[key]?.raw ?? a.solution };
      if (next[key]) next[key] = { ...next[key], raw: '' };
    } else {
      answers[key] = a;
      next[key] = { ...next[key], raw: a.solution };
    }
  }
  return { cells: next, exercise: { ...ex, on, answers } };
}

/** SHA-256 of a PIN, as hex. */
export async function hashPin(pin: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`cells:${pin.trim()}`));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Why student mode holds back an edit, or null when it can go through: on a sheet in student mode
 * only the answer cells can be written (and formatted); its layout, its exercise and the sheet
 * itself stay as the teacher left them. Leaving student mode goes through (the panel asks the PIN).
 */
export function studentBlocks(wb: Workbook, edit: Edit): string | null {
  if (edit.type === 'exerciseMode') return null;
  const onSheet = (id: string) => wb.sheets.find((s) => s.id === id && s.exercise?.on);
  if ((edit.type === 'layout' || edit.type === 'exercise' || edit.type === 'canvas' || edit.type === 'structure') && onSheet(edit.sheetId))
    return 'En modo alumno la hoja queda como la armó el docente.';
  for (const t of touched(edit)) {
    const sheet = onSheet(t.sheetId);
    if (!sheet) continue;
    if (t.rect === 'sheet') return 'En modo alumno la hoja no se puede borrar.';
    const only = 'En modo alumno solo se escriben las celdas de respuesta (las amarillas).';
    // A block bigger than all the answers together surely has other cells.
    const area = (t.rect.r1 - t.rect.r0 + 1) * (t.rect.c1 - t.rect.c0 + 1);
    if (area > Object.keys(sheet.exercise!.answers).length) return only;
    for (let r = t.rect.r0; r <= t.rect.r1; r++)
      for (let c = t.rect.c0; c <= t.rect.c1; c++)
        if (!sheet.exercise!.answers[toKey(r, c)]) return only;
  }
  return null;
}

import { parseLiteral } from '../engine/evaluate';
import { parseRange } from '../model/charts';
import { rectKeys } from '../model/address';
import type { Workbook } from '../model/types';
import { asNumber, resultsWith } from '../whatif/recalc';
import type { Op } from './simplex';
import type { Problem, Sense } from './problem';

// Explorar → Solver: what the person set up (saved in the book, like Excel's solver model on the
// sheet) and how it turns into a Problem: the cells that change, the result to make best, and the
// conditions, each recalculated with the book.

export type ConstraintOp = Op | 'int' | 'bin';

export interface SolverConstraint {
  /** A cell or range ("B7", "B2:C2"). */
  left: string;
  op: ConstraintOp;
  /** A number, a cell, or a range as big as `left` (not used for 'int' and 'bin'). */
  right: string;
}

export interface SolverSpec {
  sheetId: string;
  /** The cell with the result (a formula). */
  objective: string;
  sense: Sense;
  /** For 'value': the number the result has to reach. */
  target?: number;
  /** The cells that change: ranges separated by ";" or ",". */
  vars: string;
  constraints: SolverConstraint[];
  /** "Convertir variables sin restricciones en no negativas", on as in Excel. */
  nonNegative: boolean;
}

export const OP_LABELS: Record<ConstraintOp, string> = { '<=': '≤', '>=': '≥', '=': '=', int: 'entero', bin: 'binario' };

export const emptySpec = (sheetId: string, objective = ''): SolverSpec => ({ sheetId, objective, sense: 'max', vars: '', constraints: [], nonNegative: true });

/** "B2:C3; E5" → the cells, in order, without repeats; null if a part isn't a range. */
export function keysOf(text: string): string[] | null {
  const parts = text.split(/[;,]/).map((s) => s.trim()).filter(Boolean);
  if (!parts.length) return null;
  const out: string[] = [];
  for (const part of parts) {
    const rect = parseRange(part);
    if (!rect) return null;
    if ((rect.r1 - rect.r0 + 1) * (rect.c1 - rect.c0 + 1) > 500) return null;
    for (const k of rectKeys(rect)) if (!out.includes(k)) out.push(k);
  }
  return out;
}

/** One condition per cell: left − right compared with 0. */
export interface Condition {
  left: string;
  op: Op;
  right: string | number;
  /** The constraint it came from, to show it. */
  from: number;
}

export interface Built {
  problem: Problem;
  vars: string[];
  conditions: Condition[];
  /** The cells read on each recalculation: [objective, ...cells in the conditions]. */
  outputs: string[];
}

export const MAX_VARS = 200;

/** The problem for this setup, or what is wrong with it, said for the person. */
export function buildProblem(wb: Workbook, spec: SolverSpec): Built | string {
  const sheet = wb.sheets.find((s) => s.id === spec.sheetId);
  if (!sheet) return 'La hoja del Solver ya no existe.';
  const obj = spec.objective.trim().toUpperCase().replace(/\$/g, '');
  const objRect = parseRange(obj);
  if (!objRect || objRect.r0 !== objRect.r1 || objRect.c0 !== objRect.c1) return 'Elegí la celda objetivo: una sola celda con una fórmula (por ejemplo F10).';
  if (!sheet.cells[obj]?.raw.startsWith('=')) return `${obj} no tiene una fórmula: el objetivo es un resultado que depende de las celdas que cambian.`;
  if (spec.sense === 'value' && !Number.isFinite(spec.target)) return 'Escribí el valor al que tiene que llegar el objetivo.';
  const vars = keysOf(spec.vars);
  if (!vars) return 'Escribí las celdas que puede cambiar, como B2:B4 o B2; D2.';
  if (vars.length > MAX_VARS) return `Son demasiadas celdas para cambiar (hasta ${MAX_VARS}).`;
  const formula = vars.find((k) => sheet.cells[k]?.raw.startsWith('='));
  if (formula) return `${formula} tiene una fórmula: las celdas que cambian tienen que ser datos.`;
  if (vars.includes(obj)) return 'El objetivo no puede ser una de las celdas que cambian.';

  const integer = vars.map(() => false);
  const binary = vars.map(() => false);
  const conditions: Condition[] = [];
  for (const [i, c] of spec.constraints.entries()) {
    const n = i + 1;
    const left = keysOf(c.left);
    if (!left) return `Restricción ${n}: falta la celda o el rango de la izquierda.`;
    if (c.op === 'int' || c.op === 'bin') {
      const out = left.find((k) => !vars.includes(k));
      if (out) return `Restricción ${n}: ${out} no es una de las celdas que cambian; "${OP_LABELS[c.op]}" solo se aplica a ellas.`;
      for (const k of left) (c.op === 'int' ? integer : binary)[vars.indexOf(k)] = true;
      continue;
    }
    const num = parseLiteral(c.right.trim());
    if (typeof num === 'number') {
      for (const k of left) conditions.push({ left: k, op: c.op, right: num, from: i });
      continue;
    }
    const right = keysOf(c.right);
    if (!right) return `Restricción ${n}: a la derecha va un número, una celda o un rango.`;
    if (right.length !== 1 && right.length !== left.length) return `Restricción ${n}: los dos rangos tienen que tener la misma cantidad de celdas.`;
    left.forEach((k, j) => conditions.push({ left: k, op: c.op as Op, right: right.length === 1 ? right[0] : right[j], from: i }));
  }

  const outputs = [obj];
  for (const c of conditions) for (const k of [c.left, c.right]) if (typeof k === 'string' && !outputs.includes(k)) outputs.push(k);
  const x0 = vars.map((k) => asNumber(parseLiteral(sheet.cells[k]?.raw ?? '')) ?? 0);
  const at = (got: (number | null)[], k: string | number) => (typeof k === 'number' ? k : got[outputs.indexOf(k)]);
  const problem: Problem = {
    x0,
    ops: conditions.map((c) => c.op),
    sense: spec.sense,
    target: spec.target,
    integer,
    binary,
    nonNegative: spec.nonNegative,
    evaluate(x) {
      const got = resultsWith(wb, sheet.id, Object.fromEntries(vars.map((k, i) => [k, x[i]])), outputs).map(asNumber);
      const objV = got[0];
      if (objV == null) return null;
      const g: number[] = [];
      for (const c of conditions) {
        const l = at(got, c.left), r = at(got, c.right);
        if (l == null || r == null) return null;
        g.push(l - r);
      }
      return { obj: objV, g };
    },
  };
  return { problem, vars, conditions, outputs };
}

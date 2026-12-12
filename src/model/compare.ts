import type { Evaluation } from '../engine/evaluate';
import { isError, type Value, type Workbook } from './types';

// Two versions of a book side by side, cell by cell: what was typed, what was erased, which
// formulas were rewritten, and — the change that's easy to miss — the results that moved
// although their formula is the same, because something they read changed.

export type ChangeKind = 'added' | 'removed' | 'edited' | 'result';

export interface Change {
  sheetId: string;
  sheet: string;
  key: string;
  kind: ChangeKind;
  before: string;
  after: string;
}

const show = (v: Value | undefined): string => {
  if (v === null || v === undefined || v === '') return '';
  if (isError(v)) return v.error;
  if (typeof v === 'number') return String(+v.toPrecision(10)).replace('.', ',');
  if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO';
  return String(v);
};

/** Results equal up to rounding noise are the same result. */
const same = (a: Value | undefined, b: Value | undefined) =>
  typeof a === 'number' && typeof b === 'number' ? Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)) : show(a) === show(b);

const rowCol = (k: string) => {
  const m = /^([A-Z]+)(\d+)$/.exec(k);
  return m ? [+m[2], m[1].length, m[1]] as const : [0, 0, k] as const;
};
const byCell = (a: string, b: string) => {
  const p = rowCol(a), q = rowCol(b);
  return p[0] - q[0] || p[1] - q[1] || String(p[2]).localeCompare(String(q[2]));
};

/** Every change from `then` to `now`, in sheet order and then by row. */
export function compareBooks(then: Workbook, thenEval: Evaluation, now: Workbook, nowEval: Evaluation): Change[] {
  const out: Change[] = [];
  const old = new Map(then.sheets.map((s) => [s.id, s]));
  for (const s of now.sheets) {
    const o = old.get(s.id);
    if (!o) continue;
    const vNow = nowEval.values[s.id] ?? {}, vThen = thenEval.values[s.id] ?? {};
    const keys = [...new Set([...Object.keys(s.cells), ...Object.keys(o.cells)])].sort(byCell);
    for (const key of keys) {
      const a = o.cells[key]?.raw ?? '', b = s.cells[key]?.raw ?? '';
      const base = { sheetId: s.id, sheet: s.name, key };
      if (a !== b) {
        const kind: ChangeKind = !a ? 'added' : !b ? 'removed' : 'edited';
        out.push({ ...base, kind, before: a, after: b });
      } else if (b.startsWith('=') && !same(vThen[key], vNow[key])) {
        out.push({ ...base, kind: 'result', before: show(vThen[key]), after: show(vNow[key]) });
      }
    }
  }
  return out;
}

export const CHANGE_TEXT: Record<ChangeKind, string> = {
  added: 'nueva',
  removed: 'borrada',
  edited: 'cambiada',
  result: 'resultado distinto',
};

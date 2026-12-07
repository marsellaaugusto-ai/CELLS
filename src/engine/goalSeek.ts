// Goal seek (Excel's What-If → Goal Seek): which value of one cell makes a formula reach a target.
// The book is recalculated with trial values: the secant method from the current value, and if it
// strays, a search for a sign change and bisection. Nothing is written: the caller writes the answer.

import type { Workbook } from '../model/types';
import { evaluateWorkbook, parseLiteral } from './evaluate';

export interface CellRef {
  sheetId: string;
  key: string;
}

export interface GoalSeekResult {
  /** The value found for the changing cell. */
  x: number;
  /** What the target cell gives with it. */
  value: number;
  ok: boolean;
  /** Recalculations it took. */
  tries: number;
}

const MAX_TRIES = 80;

export function goalSeek(wb: Workbook, target: CellRef, goal: number, changing: CellRef): GoalSeekResult {
  let tries = 0;
  const f = (x: number): number => {
    tries++;
    const book: Workbook = {
      ...wb,
      sheets: wb.sheets.map((s) => (s.id !== changing.sheetId ? s : { ...s, cells: { ...s.cells, [changing.key]: { ...s.cells[changing.key], raw: String(x) } } })),
    };
    const v = evaluateWorkbook(book).values[target.sheetId]?.[target.key];
    return typeof v === 'number' ? v - goal : NaN;
  };
  const raw = parseLiteral(wb.sheets.find((s) => s.id === changing.sheetId)?.cells[changing.key]?.raw ?? '');
  // From the cell's value; if the formula can't be worked out there (a division by 0), from 1 or −1.
  let start = typeof raw === 'number' ? raw : 0;
  let x0 = start;
  let f0 = f(x0);
  for (const alt of [1, -1, 0.5]) {
    if (Number.isFinite(f0)) break;
    start = x0 = alt;
    f0 = f(x0);
  }
  // Refine until the numbers stop changing; then it counts as found if within 1e-7 of the goal.
  const tol = (x: number) => 1e-14 * Math.max(1, Math.abs(x));
  const hit = (fx: number) => Math.abs(fx) <= 1e-13 * Math.max(1, Math.abs(goal));
  const done = (x: number, fx: number): GoalSeekResult => ({ x, value: fx + goal, ok: Math.abs(fx) <= 1e-7 * Math.max(1, Math.abs(goal)), tries });
  if (hit(f0)) return done(x0, f0);

  // Secant from the current value.
  let x1 = x0 === 0 ? 1 : x0 * 1.01;
  let f1 = f(x1);
  while (tries < MAX_TRIES / 2 && Number.isFinite(f0) && Number.isFinite(f1) && f1 !== f0) {
    const x2 = x1 - (f1 * (x1 - x0)) / (f1 - f0);
    if (!Number.isFinite(x2)) break;
    [x0, f0] = [x1, f1];
    x1 = x2;
    f1 = f(x1);
    if (hit(f1) || Math.abs(x1 - x0) <= tol(x1)) return done(x1, f1);
  }

  // A sign change around the start, growing outwards; then bisection.
  let a = start, fa = f(a), step = Math.max(1, Math.abs(start)) * 0.1;
  for (let k = 0; k < 20 && tries < MAX_TRIES; k++, step *= 2) {
    for (const b of [start + step, start - step]) {
      const fb = f(b);
      if (Number.isFinite(fa) && Number.isFinite(fb) && Math.sign(fa) !== Math.sign(fb)) {
        let lo = a, hi = b, flo = fa;
        while (tries < MAX_TRIES) {
          const m = (lo + hi) / 2, fm = f(m);
          if (hit(fm) || Math.abs(hi - lo) <= tol(m)) return done(m, fm);
          if (Math.sign(fm) === Math.sign(flo)) (lo = m), (flo = fm);
          else hi = m;
        }
      }
      if (Number.isFinite(fb) && (!Number.isFinite(fa) || Math.abs(fb) < Math.abs(fa))) (a = b), (fa = fb);
    }
  }
  return done(Number.isFinite(f1) && Math.abs(f1) < Math.abs(fa || Infinity) ? x1 : a, Number.isFinite(f1) && Math.abs(f1) < Math.abs(fa || Infinity) ? f1 : fa);
}

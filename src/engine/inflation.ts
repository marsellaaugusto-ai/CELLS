// Moneda constante: amounts of different months expressed in the prices of one month, with the
// monthly inflation (a fixed rate, or a table of months and rates such as the INDEC series that
// Datos → Moneda constante brings). Cells' own functions:
//   CONSTANTPRICES(amounts; dates; base_date; inflation) → the amounts in prices of base_date (spills)
//   CUMINFLATION(from; to; inflation)                   → the inflation between two dates
// A value of month m is moved to month b with I(b)/I(m), where I(k) = I(k−1)·(1 + rate of k).

import { flat, FormulaError, grid, isErr, num, type Arg } from './args';

const DAY = 86400000;
const EPOCH = Date.UTC(1899, 11, 30);

/** The month of an Excel date, as a count (year·12 + month). */
export function monthOf(serial: number): number {
  const d = new Date(EPOCH + Math.floor(serial) * DAY);
  return d.getUTCFullYear() * 12 + d.getUTCMonth();
}

/** A fixed monthly rate, or the rate of each month. */
export type Inflation = { fixed: number } | { months: Map<number, number> };

/** Reads the inflation argument: a number, or a table whose rows are a date and a rate (other rows are skipped). */
export function readInflation(arg: Arg): Inflation {
  if (!Array.isArray(arg.value)) return { fixed: num(arg) };
  const rows = grid(arg);
  if (rows.length === 1 && rows[0].length === 1) return { fixed: num(arg) };
  const months = new Map<number, number>();
  for (const row of rows) {
    const [d, r] = row;
    if (typeof d === 'number' && typeof r === 'number') months.set(monthOf(d), r);
  }
  if (!months.size) throw new FormulaError('#VALUE!');
  return { months };
}

/** How much the prices of month `from` grew by month `to` (1 = the same; below 1 going back). */
export function priceFactor(from: number, to: number, inf: Inflation): number {
  if (from === to) return 1;
  const lo = Math.min(from, to), hi = Math.max(from, to);
  let f = 1;
  for (let k = lo + 1; k <= hi; k++) {
    const r = 'fixed' in inf ? inf.fixed : inf.months.get(k);
    if (r === undefined) throw new FormulaError('#N/A');
    if (r <= -1) throw new FormulaError('#NUM!');
    f *= 1 + r;
  }
  return to > from ? f : 1 / f;
}

export const INFLATION_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  CONSTANTPRICES: (amounts, dates, base, inflation) => {
    const inf = readInflation(inflation);
    const b = monthOf(num(base));
    const ds = flat(dates);
    const shape = grid(amounts);
    const width = shape[0]?.length ?? 0;
    if (ds.length !== shape.length * width) throw new FormulaError('#VALUE!');
    const out = shape.map((row, i) =>
      row.map((v, j) => {
        if (isErr(v)) return v;
        if (v === null || v === undefined || v === '') return '';
        if (typeof v !== 'number') return v;
        const d = ds[i * width + j];
        if (isErr(d)) return d;
        if (typeof d !== 'number') return new FormulaError('#VALUE!');
        try {
          return v * priceFactor(monthOf(d), b, inf);
        } catch (e) {
          return e;
        }
      }),
    );
    return Array.isArray(amounts.value) ? out : out[0][0];
  },
  CUMINFLATION: (from, to, inflation) => priceFactor(monthOf(num(from)), monthOf(num(to)), readInflation(inflation)) - 1,
};

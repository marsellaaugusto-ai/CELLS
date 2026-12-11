// More financial functions: Excel's modified IRR, compound schedules, periods to reach a value,
// the equivalent rate, variable declining balance and interest of a straight loan, fractional
// prices — and Cells' own tools for evaluating a project: payback (simple and discounted),
// profitability index, real rate (Fisher) and equivalent rates between periods.

import { flat, FormulaError, isErr, num, type Arg } from './args';

function flows(arg: Arg | undefined): number[] {
  const out: number[] = [];
  for (const v of flat(arg)) {
    if (isErr(v)) throw v;
    if (typeof v === 'number') out.push(v);
  }
  return out;
}

/** One period of double declining balance (as LibreOffice and Excel compute it inside VDB). */
function ddbPeriod(cost: number, salvage: number, life: number, period: number, factor: number): number {
  let rate = factor / life, old: number;
  if (rate >= 1) {
    rate = 1;
    old = period === 1 ? cost : 0;
  } else old = cost * (1 - rate) ** (period - 1);
  const next = cost * (1 - rate) ** period;
  return Math.max(0, next < salvage ? old - salvage : old - next);
}

/** Depreciation up to `period` switching to straight line when it gives more. */
function interVdb(cost: number, salvage: number, life: number, life1: number, period: number, factor: number): number {
  let total = 0, left = cost - salvage, straight = false, sl = 0;
  const end = Math.ceil(period);
  for (let i = 1; i <= end; i++) {
    let term: number;
    if (!straight) {
      const ddb = ddbPeriod(cost, salvage, life, i, factor);
      sl = left / (life1 - (i - 1));
      if (sl > ddb) {
        term = sl;
        straight = true;
      } else {
        term = ddb;
        left -= ddb;
      }
    } else term = sl;
    if (i === end) term *= period + 1 - end;
    total += term;
  }
  return total;
}

export function vdb(cost: number, salvage: number, life: number, start: number, end: number, factor = 2, noSwitch = false): number {
  if (start < 0 || end < start || end > life || cost < 0 || salvage > cost || factor <= 0) throw new FormulaError('#NUM!');
  if (noSwitch) {
    const s0 = Math.floor(start), e0 = Math.ceil(end);
    let total = 0;
    for (let i = s0 + 1; i <= e0; i++) {
      let term = ddbPeriod(cost, salvage, life, i, factor);
      if (i === s0 + 1) term *= Math.min(end, s0 + 1) - start;
      else if (i === e0) term *= end + 1 - e0;
      total += term;
    }
    return total;
  }
  let life1 = life;
  if (start !== Math.floor(start) && factor > 1 && start >= life / 2) {
    const part = start - life / 2;
    start = life / 2;
    end -= part;
    life1 += 1;
  }
  const done = interVdb(cost, salvage, life, life1, start, factor);
  return interVdb(cost - done, salvage, life, life - start, end - start, factor);
}

/** When the cumulative flow (discounted at `rate` if given) turns non-negative, in periods since the first flow; interpolated inside the period. */
export function payback(values: number[], rate = 0): number {
  let cum = 0;
  for (let t = 0; t < values.length; t++) {
    const v = values[t] / (1 + rate) ** t;
    if (cum < 0 && cum + v >= 0) return t - 1 + -cum / v;
    cum += v;
    if (t === 0 && cum >= 0) return 0;
  }
  throw new FormulaError('#NUM!');
}

export const MORE_FINANCIAL_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  /** MIRR(values; finance_rate; reinvest_rate): IRR with money borrowed at one rate and reinvested at another. */
  MIRR: (values, fin, reinv) => {
    const v = flows(values), fr = num(fin), rr = num(reinv), n = v.length;
    let pos = 0, neg = 0;
    v.forEach((x, i) => {
      if (x > 0) pos += x * (1 + rr) ** (n - 1 - i);
      else neg += x / (1 + fr) ** i;
    });
    if (pos === 0 || neg === 0 || n < 2) throw new FormulaError('#DIV/0!');
    return (pos / -neg) ** (1 / (n - 1)) - 1;
  },
  /** FVSCHEDULE(principal; schedule): the principal after a series of rates. */
  FVSCHEDULE: (p, schedule) => flat(schedule).reduce<number>((acc, r) => {
    if (isErr(r)) throw r;
    return acc * (1 + (typeof r === 'number' ? r : 0));
  }, num(p)),
  /** PDURATION(rate; pv; fv): periods for an investment to grow from pv to fv. */
  PDURATION: (rate, pv, fv) => {
    const r = num(rate), a = num(pv), b = num(fv);
    if (r <= 0 || a <= 0 || b <= 0) throw new FormulaError('#NUM!');
    return (Math.log(b) - Math.log(a)) / Math.log(1 + r);
  },
  /** RRI(nper; pv; fv): the equivalent rate per period of a growth. */
  RRI: (nper, pv, fv) => {
    const n = num(nper), a = num(pv), b = num(fv);
    if (n <= 0 || a === 0) throw new FormulaError('#NUM!');
    return (b / a) ** (1 / n) - 1;
  },
  /** VDB(cost; salvage; life; start; end; [factor]; [no_switch]): declining balance between two periods. */
  VDB: (cost, salvage, life, start, end, factor, noSwitch) => vdb(num(cost), num(salvage), num(life), num(start), num(end), num(factor, 2), !!num(noSwitch, 0)),
  /** ISPMT(rate; per; nper; pv): interest of period `per` in a loan that repays equal capital. */
  ISPMT: (rate, per, nper, pv) => {
    const n = num(nper);
    if (n === 0) throw new FormulaError('#DIV/0!');
    return -num(pv) * num(rate) * (1 - num(per) / n);
  },
  /** DOLLARDE(fractional; fraction): a price written in fractions (1.02 = 1 2/16) as a decimal. */
  DOLLARDE: (d, frac) => {
    const x = num(d), f = Math.trunc(num(frac));
    if (f < 1) throw new FormulaError(f === 0 ? '#DIV/0!' : '#NUM!');
    const i = Math.trunc(x), digits = Math.ceil(Math.log10(f));
    return i + ((x - i) * 10 ** digits) / f;
  },
  /** DOLLARFR(decimal; fraction): a decimal price written in fractions. */
  DOLLARFR: (d, frac) => {
    const x = num(d), f = Math.trunc(num(frac));
    if (f < 1) throw new FormulaError(f === 0 ? '#DIV/0!' : '#NUM!');
    const i = Math.trunc(x), digits = Math.ceil(Math.log10(f));
    return i + ((x - i) * f) / 10 ** digits;
  },

  // ---- Cells' own ----
  /** PAYBACK(flows): periods until the investment is recovered (the first flow, the investment, at period 0). */
  PAYBACK: (values) => payback(flows(values)),
  /** DPAYBACK(rate; flows): the same with the flows discounted at `rate`. */
  DPAYBACK: (rate, values) => payback(flows(values), num(rate)),
  /** PROFITINDEX(rate; flows): present value of what comes back over the investment (the first flow). */
  PROFITINDEX: (rate, values) => {
    const v = flows(values), r = num(rate);
    if (!v.length || v[0] >= 0) throw new FormulaError('#NUM!');
    const back = v.slice(1).reduce((s, x, i) => s + x / (1 + r) ** (i + 1), 0);
    return back / -v[0];
  },
  /** REALRATE(nominal; inflation): Fisher's real rate (1 + i)/(1 + π) − 1. */
  REALRATE: (nominal, inflation) => {
    const p = num(inflation);
    if (p <= -1) throw new FormulaError('#NUM!');
    return (1 + num(nominal)) / (1 + p) - 1;
  },
  /** EQRATE(rate; periods_per_year_from; periods_per_year_to): an effective rate in another period (monthly 2 % → yearly: =EQRATE(2 %; 12; 1)). */
  EQRATE: (rate, from, to) => {
    const r = num(rate), a = num(from), b = num(to);
    if (a <= 0 || b <= 0 || r <= -1) throw new FormulaError('#NUM!');
    return (1 + r) ** (a / b) - 1;
  },
};

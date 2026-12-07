// Financial functions Excel has and the engine lacked: the rate of a loan, the internal rate of
// return (also with dates), the interest and principal of each payment, the number of periods,
// depreciation and effective/nominal rates. Signs as in Excel: money paid out is negative.

import { flat, FormulaError, isErr, num, type Arg } from './args';

/** Payment per period (Excel's PMT). */
export function payment(rate: number, n: number, pv: number, fv = 0, type = 0): number {
  if (rate === 0) return -(pv + fv) / n;
  const f = (1 + rate) ** n;
  return (-(pv * f + fv) * rate) / ((1 + rate * type) * (f - 1));
}

/** Future value (Excel's FV). */
export function futureValue(rate: number, n: number, pmt: number, pv: number, type = 0): number {
  if (rate === 0) return -(pv + pmt * n);
  const f = (1 + rate) ** n;
  return -(pv * f + (pmt * (1 + rate * type) * (f - 1)) / rate);
}

/** Interest in period `per` (Excel's IPMT): the balance at the start of the period times the rate. */
export function interest(rate: number, per: number, n: number, pv: number, fv = 0, type = 0): number {
  if (per < 1 || per > n) throw new FormulaError('#NUM!');
  const p = payment(rate, n, pv, fv, type);
  if (type === 1) return per === 1 ? 0 : (futureValue(rate, per - 2, p, pv, 1) - p) * rate;
  return futureValue(rate, per - 1, p, pv, 0) * rate;
}

/**
 * A root of f near `guess`: Newton's method, and bisection over a bracket found by scanning when
 * Newton strays (rates of return can have awkward shapes). #NUM! when there is none, as Excel.
 */
function root(f: (r: number) => number, guess: number, lo = -0.9999, hi = 10): number {
  let r = guess;
  for (let i = 0; i < 100; i++) {
    const y = f(r);
    if (Math.abs(y) < 1e-10) return r;
    const h = Math.max(1e-7, Math.abs(r) * 1e-7);
    const dy = (f(r + h) - f(r - h)) / (2 * h);
    if (!Number.isFinite(dy) || dy === 0) break;
    const next = r - y / dy;
    if (!Number.isFinite(next) || next <= -1) break;
    if (Math.abs(next - r) < 1e-12) return next;
    r = next;
  }
  // Bisection: the first sign change from the guess outwards.
  const steps = 400;
  let a = Math.max(lo, Math.min(hi, guess)), fa = f(a);
  for (let k = 1; k <= steps; k++) {
    for (const b of [guess + ((hi - guess) * k) / steps, guess - ((guess - lo) * k) / steps]) {
      const fb = f(b);
      if (Number.isFinite(fa) && Number.isFinite(fb) && Math.sign(fa) !== Math.sign(fb)) {
        let x0 = Math.min(a, b), x1 = Math.max(a, b);
        let f0 = f(x0);
        for (let i = 0; i < 200; i++) {
          const m = (x0 + x1) / 2, fm = f(m);
          if (Math.abs(fm) < 1e-12 || x1 - x0 < 1e-14) return m;
          if (Math.sign(fm) === Math.sign(f0)) (x0 = m), (f0 = fm);
          else x1 = m;
        }
        return (x0 + x1) / 2;
      }
    }
    a = guess + ((hi - guess) * k) / steps;
    fa = f(a);
  }
  throw new FormulaError('#NUM!');
}

/** The numbers of a range in order (errors stop, blanks and text are skipped as in Excel's IRR). */
function flows(arg: Arg | undefined): number[] {
  const out: number[] = [];
  for (const v of flat(arg)) {
    if (isErr(v)) throw v;
    if (typeof v === 'number') out.push(v);
  }
  return out;
}

export const FINANCIAL_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  /** RATE(nper; pmt; pv; [fv]; [type]; [guess]): the interest rate per period of a loan or an annuity. */
  RATE: (nper, pmt, pv, fv, type, guess) => {
    const n = num(nper), p = num(pmt), v = num(pv), f = num(fv, 0), t = num(type, 0);
    return root((r) => (r === 0 ? v + p * n + f : v * (1 + r) ** n + (p * (1 + r * t) * ((1 + r) ** n - 1)) / r + f), num(guess, 0.1));
  },
  /** IRR(values; [guess]): the rate at which the cash flows' net present value is 0. */
  IRR: (values, guess) => {
    const cf = flows(values);
    if (!cf.some((x) => x > 0) || !cf.some((x) => x < 0)) throw new FormulaError('#NUM!');
    return root((r) => cf.reduce((acc, x, i) => acc + x / (1 + r) ** i, 0), num(guess, 0.1));
  },
  /** XIRR(values; dates; [guess]): IRR for flows on given dates (years of 365 days). */
  XIRR: (values, dates, guess) => {
    const cf = flows(values), ds = flows(dates);
    if (cf.length !== ds.length || cf.length < 2) throw new FormulaError('#NUM!');
    if (!cf.some((x) => x > 0) || !cf.some((x) => x < 0)) throw new FormulaError('#NUM!');
    return root((r) => cf.reduce((acc, x, i) => acc + x / (1 + r) ** ((ds[i] - ds[0]) / 365), 0), num(guess, 0.1));
  },
  /** XNPV(rate; values; dates): net present value of flows on given dates. */
  XNPV: (rate, values, dates) => {
    const r = num(rate), cf = flows(values), ds = flows(dates);
    if (cf.length !== ds.length) throw new FormulaError('#NUM!');
    return cf.reduce((acc, x, i) => acc + x / (1 + r) ** ((ds[i] - ds[0]) / 365), 0);
  },
  /** NPER(rate; pmt; pv; [fv]; [type]): how many periods it takes. */
  NPER: (rate, pmt, pv, fv, type) => {
    const r = num(rate), p = num(pmt), v = num(pv), f = num(fv, 0), t = num(type, 0);
    if (r === 0) {
      if (p === 0) throw new FormulaError('#NUM!');
      return -(v + f) / p;
    }
    const a = p * (1 + r * t) - f * r, b = p * (1 + r * t) + v * r;
    if (a / b <= 0) throw new FormulaError('#NUM!');
    return Math.log(a / b) / Math.log(1 + r);
  },
  /** IPMT(rate; per; nper; pv; [fv]; [type]): the interest part of payment number `per`. */
  IPMT: (rate, per, nper, pv, fv, type) => interest(num(rate), num(per), num(nper), num(pv), num(fv, 0), num(type, 0)),
  /** PPMT(rate; per; nper; pv; [fv]; [type]): the principal part of payment number `per`. */
  PPMT: (rate, per, nper, pv, fv, type) => {
    const r = num(rate), k = num(per), n = num(nper), v = num(pv), f = num(fv, 0), t = num(type, 0);
    return payment(r, n, v, f, t) - interest(r, k, n, v, f, t);
  },
  /** CUMIPMT(rate; nper; pv; start; end; type): interest paid between two periods. */
  CUMIPMT: (rate, nper, pv, start, end, type) => {
    const r = num(rate), n = num(nper), v = num(pv), a = num(start), b = num(end), t = num(type);
    let s = 0;
    for (let k = a; k <= b; k++) s += interest(r, k, n, v, 0, t);
    return s;
  },
  /** CUMPRINC(rate; nper; pv; start; end; type): principal paid between two periods. */
  CUMPRINC: (rate, nper, pv, start, end, type) => {
    const r = num(rate), n = num(nper), v = num(pv), a = num(start), b = num(end), t = num(type);
    const p = payment(r, n, v, 0, t);
    let s = 0;
    for (let k = a; k <= b; k++) s += p - interest(r, k, n, v, 0, t);
    return s;
  },
  /**
   * AMORTIZATION(rate; periods; amount; [system]): the loan's schedule, one row per payment —
   * period, payment, interest, principal and balance — under the French system (equal payments,
   * by default) or the German one ("alemán": equal principal). It spills, with a header row.
   * Amounts are positive here: it is a table to read, not a cash flow.
   */
  AMORTIZATION: (rate, periods, amount, system) => {
    const r = num(rate), n = num(periods), v = Math.abs(num(amount));
    const sys = String(system && !system.omitted ? (Array.isArray(system.value) ? (system.value as unknown[][])[0][0] : system.value) : 'francés').toLowerCase();
    const german = /alem|german/.test(sys);
    if (!/franc|french|alem|german/.test(sys)) throw new FormulaError('#VALUE!');
    if (!Number.isInteger(n) || n < 1 || n > 1200 || r < 0) throw new FormulaError('#NUM!');
    const out: (string | number)[][] = [['Período', 'Cuota', 'Interés', 'Capital', 'Saldo']];
    let balance = v;
    const fixed = german ? 0 : -payment(r, n, v);
    for (let k = 1; k <= n; k++) {
      const interest = balance * r;
      const principal = german ? v / n : fixed - interest;
      balance = k === n ? 0 : balance - principal;
      out.push([k, german ? principal + interest : fixed, interest, principal, Math.abs(balance) < 1e-9 * v ? 0 : balance]);
    }
    return out;
  },
  /** EFFECT(nominal; periods per year): the effective annual rate. */
  EFFECT: (nominal, npery) => {
    const r = num(nominal), p = Math.trunc(num(npery));
    if (r <= 0 || p < 1) throw new FormulaError('#NUM!');
    return (1 + r / p) ** p - 1;
  },
  /** NOMINAL(effective; periods per year): the nominal annual rate. */
  NOMINAL: (effect, npery) => {
    const e = num(effect), p = Math.trunc(num(npery));
    if (e <= 0 || p < 1) throw new FormulaError('#NUM!');
    return p * ((1 + e) ** (1 / p) - 1);
  },
  /** SLN(cost; salvage; life): straight-line depreciation per period. */
  SLN: (cost, salvage, life) => {
    const l = num(life);
    if (l === 0) throw new FormulaError('#DIV/0!');
    return (num(cost) - num(salvage)) / l;
  },
  /** SYD(cost; salvage; life; per): sum-of-years' digits depreciation. */
  SYD: (cost, salvage, life, per) => {
    const c = num(cost), s = num(salvage), l = num(life), p = num(per);
    if (l <= 0 || p < 1 || p > l) throw new FormulaError('#NUM!');
    return ((c - s) * (l - p + 1) * 2) / (l * (l + 1));
  },
  /** DB(cost; salvage; life; period; [month]): fixed-declining balance, as Excel rounds its rate to 3 decimals. */
  DB: (cost, salvage, life, period, month) => {
    const c = num(cost), s = num(salvage), l = num(life), p = num(period), m = num(month, 12);
    if (c < 0 || s < 0 || l <= 0 || p < 1 || p > l + (m < 12 ? 1 : 0) || m < 1 || m > 12) throw new FormulaError('#NUM!');
    if (c === 0) return 0;
    const rate = Math.round((1 - (s / c) ** (1 / l)) * 1000) / 1000;
    let total = 0, dep = 0;
    for (let k = 1; k <= p; k++) {
      if (k === 1) dep = (c * rate * m) / 12;
      else if (k === l + 1) dep = ((c - total) * rate * (12 - m)) / 12;
      else dep = (c - total) * rate;
      total += dep;
    }
    return dep;
  },
  /** DDB(cost; salvage; life; period; [factor]): double-declining balance, never below the salvage value. */
  DDB: (cost, salvage, life, period, factor) => {
    const c = num(cost), s = num(salvage), l = num(life), p = num(period), f = num(factor, 2);
    if (c < 0 || s < 0 || l <= 0 || p < 1 || p > l || f <= 0) throw new FormulaError('#NUM!');
    let total = 0, dep = 0;
    for (let k = 1; k <= p; k++) {
      dep = Math.max(0, Math.min(((c - total) * f) / l, c - s - total));
      total += dep;
    }
    return dep;
  },
};

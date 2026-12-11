// Bonds, bills and discounted securities, as Excel computes them: coupon dates and days, price,
// yield and duration of a bond with coupons, accrued interest, discount and money-market rates,
// and US Treasury bills. Dates are serial numbers; `basis` is the day-count convention.

import { FormulaError, num, type Arg } from './args';
import { checkBasis, couponDates, dayCount, toSerial, fromSerial, yearDays, yearFrac } from './dayCount';

const date = (a: Arg | undefined) => Math.floor(num(a));
const basisOf = (a: Arg | undefined) => checkBasis(num(a, 0));
const freqOf = (a: Arg | undefined) => {
  const f = Math.trunc(num(a));
  if (![1, 2, 4].includes(f)) throw new FormulaError('#NUM!');
  return f;
};
const positive = (...xs: number[]) => {
  if (xs.some((x) => !(x > 0))) throw new FormulaError('#NUM!');
};
const ordered = (a: number, b: number) => {
  if (a >= b) throw new FormulaError('#NUM!');
};

/** The coupon facts Excel's COUP* functions give, for settlement s and maturity m. */
export function coupons(s: number, m: number, freq: number, basis: number) {
  const { pcd, ncd, n } = couponDates(s, m, freq);
  const E = basis === 1 ? ncd - pcd : basis === 3 ? 365 / freq : 360 / freq;
  const A = dayCount(pcd, s, basis);
  const DSC = basis === 0 || basis === 4 ? E - A : ncd - s;
  return { pcd, ncd, n, E, A, DSC };
}

/** Price per 100 of face value of a bond paying coupons (Excel's PRICE). */
export function bondPrice(s: number, m: number, rate: number, yld: number, redemption: number, freq: number, basis: number): number {
  const { n, E, A, DSC } = coupons(s, m, freq, basis);
  const c = (100 * rate) / freq;
  if (n === 1) return (redemption + c) / (1 + ((DSC / E) * yld) / freq) - (c * A) / E;
  const v = 1 + yld / freq;
  let p = redemption / v ** (n - 1 + DSC / E);
  for (let k = 1; k <= n; k++) p += c / v ** (k - 1 + DSC / E);
  return p - (c * A) / E;
}

/** Macaulay duration in years (Excel's DURATION). */
export function bondDuration(s: number, m: number, rate: number, yld: number, freq: number, basis: number): number {
  const { n, E, DSC } = coupons(s, m, freq, basis);
  const c = (100 * rate) / freq, v = 1 + yld / freq;
  let num = 0, den = 0;
  for (let k = 1; k <= n; k++) {
    const t = k - 1 + DSC / E;
    const cf = c + (k === n ? 100 : 0);
    num += (t * cf) / v ** t;
    den += cf / v ** t;
  }
  return num / den / freq;
}

/** A yield that gives price `pr`: Newton from 5 %, then bisection between −99 % and 1000 %. */
function solveYield(f: (y: number) => number, pr: number): number {
  let y = 0.05;
  for (let i = 0; i < 100; i++) {
    const d = f(y) - pr;
    if (Math.abs(d) < 1e-10) return y;
    const h = 1e-7;
    const slope = (f(y + h) - f(y - h)) / (2 * h);
    if (!Number.isFinite(slope) || slope === 0) break;
    const next = y - d / slope;
    if (!Number.isFinite(next) || next <= -0.99) break;
    if (Math.abs(next - y) < 1e-12) return next;
    y = next;
  }
  let lo = -0.99, hi = 10;
  if (Math.sign(f(lo) - pr) === Math.sign(f(hi) - pr)) throw new FormulaError('#NUM!');
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (Math.sign(f(mid) - pr) === Math.sign(f(lo) - pr)) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const serialOf = (x: number) => toSerial(fromSerial(x));

export const BOND_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  /** COUPNCD(settlement; maturity; frequency; [basis]): the next coupon date. */
  COUPNCD: (s, m, f, b) => serialOf(coupons(date(s), date(m), freqOf(f), basisOf(b)).ncd),
  /** COUPPCD: the last coupon date before settlement. */
  COUPPCD: (s, m, f, b) => serialOf(coupons(date(s), date(m), freqOf(f), basisOf(b)).pcd),
  /** COUPNUM: how many coupons are left to be paid. */
  COUPNUM: (s, m, f, b) => coupons(date(s), date(m), freqOf(f), basisOf(b)).n,
  /** COUPDAYS: the days in the coupon period settlement falls in. */
  COUPDAYS: (s, m, f, b) => coupons(date(s), date(m), freqOf(f), basisOf(b)).E,
  /** COUPDAYBS: days from the start of the coupon period to settlement. */
  COUPDAYBS: (s, m, f, b) => coupons(date(s), date(m), freqOf(f), basisOf(b)).A,
  /** COUPDAYSNC: days from settlement to the next coupon. */
  COUPDAYSNC: (s, m, f, b) => coupons(date(s), date(m), freqOf(f), basisOf(b)).DSC,

  /** PRICE(settlement; maturity; rate; yld; redemption; frequency; [basis]). */
  PRICE: (s, m, rate, yld, red, f, b) => {
    const r = num(rate), y = num(yld), R = num(red);
    if (r < 0 || y < 0) throw new FormulaError('#NUM!');
    positive(R);
    return bondPrice(date(s), date(m), r, y, R, freqOf(f), basisOf(b));
  },
  /** YIELD(settlement; maturity; rate; pr; redemption; frequency; [basis]). */
  YIELD: (s, m, rate, pr, red, f, b) => {
    const S = date(s), M = date(m), r = num(rate), P = num(pr), R = num(red), F = freqOf(f), B = basisOf(b);
    if (r < 0) throw new FormulaError('#NUM!');
    positive(P, R);
    const { n, E, A, DSC } = coupons(S, M, F, B);
    if (n === 1) {
      const c = (100 * r) / F, dirty = P + (c * A) / E;
      return ((R + c - dirty) / dirty) * ((F * E) / DSC);
    }
    return solveYield((y) => bondPrice(S, M, r, y, R, F, B), P);
  },
  /** DURATION(settlement; maturity; coupon; yld; frequency; [basis]): Macaulay duration in years. */
  DURATION: (s, m, cpn, yld, f, b) => {
    const c = num(cpn), y = num(yld);
    if (c < 0 || y < 0) throw new FormulaError('#NUM!');
    return bondDuration(date(s), date(m), c, y, freqOf(f), basisOf(b));
  },
  /** MDURATION: the modified duration, Macaulay's divided by 1 + yld/frequency. */
  MDURATION: (s, m, cpn, yld, f, b) => {
    const c = num(cpn), y = num(yld), F = freqOf(f);
    if (c < 0 || y < 0) throw new FormulaError('#NUM!');
    return bondDuration(date(s), date(m), c, y, F, basisOf(b)) / (1 + y / F);
  },
  /** ACCRINT(issue; first_interest; settlement; rate; par; frequency; [basis]): interest accrued since issue. */
  ACCRINT: (issue, _first, s, rate, par, f, b) => {
    const I = date(issue), S = date(s), r = num(rate), p = num(par, 1000);
    freqOf(f);
    ordered(I, S);
    positive(r, p);
    return p * r * yearFrac(I, S, basisOf(b));
  },
  /** ACCRINTM(issue; settlement; rate; [par]; [basis]): interest of a security that pays it all at maturity. */
  ACCRINTM: (issue, s, rate, par, b) => {
    const I = date(issue), S = date(s), r = num(rate), p = num(par, 1000);
    ordered(I, S);
    positive(r, p);
    const B = basisOf(b);
    return (p * r * dayCount(I, S, B)) / yearDays(I, S, B);
  },
  /** DISC(settlement; maturity; pr; redemption; [basis]): the discount rate. */
  DISC: (s, m, pr, red, b) => {
    const S = date(s), M = date(m), P = num(pr), R = num(red);
    ordered(S, M);
    positive(P, R);
    return (R - P) / R / yearFrac(S, M, basisOf(b));
  },
  /** INTRATE(settlement; maturity; investment; redemption; [basis]): the interest rate of a fully invested security. */
  INTRATE: (s, m, inv, red, b) => {
    const S = date(s), M = date(m), I = num(inv), R = num(red);
    ordered(S, M);
    positive(I, R);
    return (R - I) / I / yearFrac(S, M, basisOf(b));
  },
  /** PRICEDISC(settlement; maturity; discount; redemption; [basis]). */
  PRICEDISC: (s, m, disc, red, b) => {
    const S = date(s), M = date(m), d = num(disc), R = num(red);
    ordered(S, M);
    positive(d, R);
    return R - d * R * yearFrac(S, M, basisOf(b));
  },
  /** RECEIVED(settlement; maturity; investment; discount; [basis]): what is received at maturity. */
  RECEIVED: (s, m, inv, disc, b) => {
    const S = date(s), M = date(m), I = num(inv), d = num(disc);
    ordered(S, M);
    positive(I, d);
    const out = I / (1 - d * yearFrac(S, M, basisOf(b)));
    if (!(out > 0)) throw new FormulaError('#NUM!');
    return out;
  },
  /** YIELDDISC(settlement; maturity; pr; redemption; [basis]): the yield of a discounted security. */
  YIELDDISC: (s, m, pr, red, b) => {
    const S = date(s), M = date(m), P = num(pr), R = num(red);
    ordered(S, M);
    positive(P, R);
    return (R - P) / P / yearFrac(S, M, basisOf(b));
  },
  /** PRICEMAT(settlement; maturity; issue; rate; yld; [basis]): price of a security paying its interest at maturity. */
  PRICEMAT: (s, m, issue, rate, yld, b) => {
    const S = date(s), M = date(m), I = date(issue), r = num(rate), y = num(yld), B = basisOf(b);
    ordered(S, M);
    if (r < 0 || y < 0) throw new FormulaError('#NUM!');
    const Y = yearDays(S, M, B);
    const dim = dayCount(I, M, B), a = dayCount(I, S, B), dsm = dayCount(S, M, B);
    return (100 + (dim / Y) * r * 100) / (1 + (dsm / Y) * y) - (a / Y) * r * 100;
  },
  /** YIELDMAT(settlement; maturity; issue; rate; pr; [basis]). */
  YIELDMAT: (s, m, issue, rate, pr, b) => {
    const S = date(s), M = date(m), I = date(issue), r = num(rate), P = num(pr), B = basisOf(b);
    ordered(S, M);
    if (r < 0) throw new FormulaError('#NUM!');
    positive(P);
    const Y = yearDays(S, M, B);
    const dim = dayCount(I, M, B), a = dayCount(I, S, B), dsm = dayCount(S, M, B);
    const paid = P / 100 + (a / Y) * r;
    return ((1 + (dim / Y) * r - paid) / paid) * (Y / dsm);
  },
  /** TBILLPRICE(settlement; maturity; discount): price per 100 of a Treasury bill (up to a year). */
  TBILLPRICE: (s, m, disc) => {
    const S = date(s), M = date(m), d = num(disc);
    ordered(S, M);
    positive(d);
    if (M - S > 366) throw new FormulaError('#NUM!');
    return 100 * (1 - (d * (M - S)) / 360);
  },
  /** TBILLYIELD(settlement; maturity; pr). */
  TBILLYIELD: (s, m, pr) => {
    const S = date(s), M = date(m), P = num(pr);
    ordered(S, M);
    positive(P);
    if (M - S > 366) throw new FormulaError('#NUM!');
    return ((100 - P) / P) * (360 / (M - S));
  },
  /** TBILLEQ(settlement; maturity; discount): the bond-equivalent yield of a Treasury bill. */
  TBILLEQ: (s, m, disc) => {
    const S = date(s), M = date(m), d = num(disc), dsm = M - S;
    ordered(S, M);
    positive(d);
    if (dsm > 366) throw new FormulaError('#NUM!');
    if (dsm <= 182) return (365 * d) / (360 - d * dsm);
    const price = 100 * (1 - (d * dsm) / 360);
    const a = dsm / 365 - 0.5, bq = dsm / 365, cq = 1 - 100 / price;
    return (-bq + Math.sqrt(bq * bq - 4 * a * cq)) / (2 * a);
  },
};

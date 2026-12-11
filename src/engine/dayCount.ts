// Dates as Excel serial numbers and the day-count conventions of bonds ("basis"):
// 0 US 30/360 (NASD), 1 actual/actual, 2 actual/360, 3 actual/365, 4 European 30/360.

import { FormulaError } from './args';

const EPOCH = Date.UTC(1899, 11, 30);
const DAY = 86_400_000;

export interface Ymd {
  y: number;
  m: number; // 1..12
  d: number;
}

export const fromSerial = (s: number): Ymd => {
  const t = new Date(EPOCH + Math.floor(s) * DAY);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
};
export const toSerial = ({ y, m, d }: Ymd) => Math.round((Date.UTC(y, m - 1, d) - EPOCH) / DAY);
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const lastOfMonth = (a: Ymd) => a.d === daysInMonth(a.y, a.m);

export function checkBasis(basis: number): number {
  const b = Math.trunc(basis);
  if (b < 0 || b > 4) throw new FormulaError('#NUM!');
  return b;
}

/** Days from a to b counted 30/360 (US/NASD or European). */
export function days360(a: number, b: number, european: boolean): number {
  const p = fromSerial(a), q = fromSerial(b);
  let d1 = p.d, d2 = q.d;
  if (european) {
    if (d1 === 31) d1 = 30;
    if (d2 === 31) d2 = 30;
  } else {
    const feb = (x: Ymd) => x.m === 2 && lastOfMonth(x);
    if (feb(p)) {
      if (feb(q)) d2 = 30;
      d1 = 30;
    }
    if (d2 === 31 && d1 >= 30) d2 = 30;
    if (d1 === 31) d1 = 30;
  }
  return (q.y - p.y) * 360 + (q.m - p.m) * 30 + (d2 - d1);
}

/** Days between two dates in the convention of `basis`. */
export function dayCount(a: number, b: number, basis: number): number {
  if (basis === 0) return days360(a, b, false);
  if (basis === 4) return days360(a, b, true);
  return Math.floor(b) - Math.floor(a);
}

/** Days in the year for `basis` (for actual/actual, the average over the years the dates span). */
export function yearDays(a: number, b: number, basis: number): number {
  if (basis === 0 || basis === 2 || basis === 4) return 360;
  if (basis === 3) return 365;
  const p = fromSerial(a), q = fromSerial(b);
  if (p.y === q.y || (q.y === p.y + 1 && (q.m < p.m || (q.m === p.m && q.d <= p.d)))) {
    // Within one year: 366 if a 29 February falls in it.
    const leapDay = (y: number) => (isLeap(y) ? toSerial({ y, m: 2, d: 29 }) : NaN);
    const spans = [leapDay(p.y), leapDay(q.y)].some((t) => t >= Math.floor(a) && t <= Math.floor(b));
    return spans || (p.y === q.y && isLeap(p.y)) ? 366 : 365;
  }
  let total = 0;
  for (let y = p.y; y <= q.y; y++) total += isLeap(y) ? 366 : 365;
  return total / (q.y - p.y + 1);
}

/** The fraction of a year between two dates (Excel's YEARFRAC). */
export const yearFrac = (a: number, b: number, basis: number) => dayCount(a, b, basis) / yearDays(a, b, basis);

/** The same day `months` months away, at the month's end when `eom` (or when the day doesn't exist). */
export function addMonths(s: number, months: number, eom: boolean): number {
  const p = fromSerial(s);
  const k = p.y * 12 + (p.m - 1) + months;
  const y = Math.floor(k / 12), m = (k % 12) + 1;
  const last = daysInMonth(y, m);
  return toSerial({ y, m, d: eom ? last : Math.min(p.d, last) });
}

/** The coupon dates around settlement, from maturity backwards every 12/freq months. */
export function couponDates(settlement: number, maturity: number, freq: number): { pcd: number; ncd: number; n: number } {
  if (![1, 2, 4].includes(freq) || settlement >= maturity) throw new FormulaError('#NUM!');
  const step = 12 / freq;
  const eom = lastOfMonth(fromSerial(maturity));
  let n = 0;
  let ncd = maturity;
  let pcd = addMonths(maturity, -step, eom);
  while (pcd > settlement) {
    n++;
    ncd = pcd;
    pcd = addMonths(maturity, -step * (n + 1), eom);
  }
  return { pcd, ncd, n: n + 1 };
}

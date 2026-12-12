// Datos → Moneda constante: the pieces the card puts together — the sheet with the monthly
// inflation series, the MONEDA.CONSTANTE formula, and good first guesses (the dates next to the
// amounts, where the result goes, the base month). The arithmetic is in engine/inflation.ts.
import { rectLabel, toKey, type Rect } from '../model/address';
import type { Cell, Sheet, Value } from '../model/types';

export const INFLATION_SHEET = 'Inflación';

export interface Month {
  y: number;
  /** 1–12 */
  m: number;
}

const DAY = 86400000;
const EPOCH = Date.UTC(1899, 11, 30);
/** The Excel date of the first day of a month. */
export const monthSerial = (y: number, m: number) => Math.round((Date.UTC(y, m - 1, 1) - EPOCH) / DAY);
/** Year and month of an Excel date. */
export function ymOf(serial: number): Month {
  const d = new Date(EPOCH + Math.floor(serial) * DAY);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 };
}
/** "2026-10" ↔ a month, as an <input type="month"> takes it. */
export const monthText = ({ y, m }: Month) => `${y}-${String(m).padStart(2, '0')}`;
export function parseMonth(text: string): Month | null {
  const x = /^(\d{4})-(\d{2})$/.exec(text.trim());
  return x && +x[2] >= 1 && +x[2] <= 12 ? { y: +x[1], m: +x[2] } : null;
}
const MONTHS = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sep.', 'oct.', 'nov.', 'dic.'];
export const monthLabel = ({ y, m }: Month) => `${MONTHS[m - 1]} ${y}`;
export const monthCount = ({ y, m }: Month) => y * 12 + m - 1;

/** The cells of the Inflación sheet: month and monthly rate, with where it came from on the header. */
export function inflationCells(months: { fecha: string; valor: number }[], source: string, broughtOn: string): Record<string, Cell> {
  const cells: Record<string, Cell> = {
    A1: { raw: 'Mes', fmt: { bold: true }, note: `${source}. Traído el ${broughtOn}. Datos → Moneda constante lo trae de nuevo.` },
    B1: { raw: 'Inflación mensual', fmt: { bold: true } },
  };
  months.forEach((r, i) => {
    const [y, m] = r.fecha.split('-').map(Number);
    cells[toKey(i + 1, 0)] = { raw: String(monthSerial(y, m)), fmt: { numFmtCode: 'mm/yyyy' } };
    cells[toKey(i + 1, 1)] = { raw: String(+r.valor.toPrecision(6)), fmt: { numFmtCode: '0.0%' } };
  });
  return cells;
}

/** The series on the Inflación sheet ('Inflación'!$A$2:$B$N), its first and last month. */
export function inflationRange(sheet: Sheet | undefined): { ref: string; first: Month; last: Month } | null {
  if (!sheet) return null;
  let n = 0;
  while (sheet.cells[toKey(n + 1, 0)]) n++;
  if (!n) return null;
  const first = Number(sheet.cells.A2.raw), last = Number(sheet.cells[toKey(n, 0)].raw);
  if (!Number.isFinite(first) || !Number.isFinite(last)) return null;
  return { ref: `'${sheet.name}'!$A$2:$B$${n + 1}`, first: ymOf(first), last: ymOf(last) };
}

const isDate = (v: Value | undefined) => typeof v === 'number' && v > 3000 && v < 80000;

/** The nearest column to the left of the amounts whose cells (on the same rows) are dates. */
export function guessDates(values: Record<string, Value>, amounts: Rect): Rect | null {
  if (amounts.c0 !== amounts.c1) return null;
  for (let c = amounts.c0 - 1; c >= Math.max(0, amounts.c0 - 6); c--) {
    let dates = 0, other = 0;
    for (let r = amounts.r0; r <= amounts.r1; r++) {
      const v = values[toKey(r, c)];
      if (isDate(v)) dates++;
      else if (v !== null && v !== undefined && v !== '' && typeof values[toKey(r, amounts.c0)] === 'number') other++;
    }
    if (dates && !other) return { r0: amounts.r0, r1: amounts.r1, c0: c, c1: c };
  }
  return null;
}

function extremeMonth(values: Record<string, Value>, dates: Rect, sign: 1 | -1): Month | null {
  let best = -Infinity;
  for (let r = dates.r0; r <= dates.r1; r++)
    for (let c = dates.c0; c <= dates.c1; c++) {
      const v = values[toKey(r, c)];
      if (isDate(v)) best = Math.max(best, sign * (v as number));
    }
  return Number.isFinite(best) ? ymOf(sign * best) : null;
}
/** The latest month among the dates (the usual base: "en pesos de hoy"). */
export const latestMonth = (values: Record<string, Value>, dates: Rect) => extremeMonth(values, dates, 1);
export const earliestMonth = (values: Record<string, Value>, dates: Rect) => extremeMonth(values, dates, -1);

/** The rates of the Inflación sheet by month count (as engine/inflation.ts counts them). */
export function seriesMonths(sheet: Sheet): Map<number, number> {
  const out = new Map<number, number>();
  for (let r = 1; sheet.cells[toKey(r, 0)]; r++) {
    const d = Number(sheet.cells[toKey(r, 0)].raw), v = Number(sheet.cells[toKey(r, 1)]?.raw);
    if (Number.isFinite(d) && Number.isFinite(v)) out.set(monthCount(ymOf(d)), v);
  }
  return out;
}

/** Where the result goes: the first column right of the amounts that is empty on those rows. */
export function freeTarget(sheet: Sheet, amounts: Rect): string {
  const h = amounts.r1 - amounts.r0, w = amounts.c1 - amounts.c0;
  for (let c = amounts.c1 + 1; c < amounts.c1 + 30; c++) {
    let free = true;
    for (let r = amounts.r0; r <= amounts.r0 + h && free; r++) for (let k = 0; k <= w && free; k++) if (sheet.cells[toKey(r, c + k)]?.raw) free = false;
    if (free) return toKey(amounts.r0, c);
  }
  return toKey(amounts.r0, amounts.c1 + 1);
}

const decimal = (x: number) => String(+x.toPrecision(10)).replace('.', ',');

/** =MONEDA.CONSTANTE(montos; fechas; FECHA(y;m;1); inflación). */
export function constantFormula(amounts: Rect, dates: Rect, base: Month, inflation: { ref: string } | { rate: number }): string {
  const inf = 'ref' in inflation ? inflation.ref : decimal(inflation.rate);
  return `=MONEDA.CONSTANTE(${rectLabel(amounts)};${rectLabel(dates)};FECHA(${base.y};${base.m};1);${inf})`;
}

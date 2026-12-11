// What COTIZACION can bring and how its arguments are read: the dollar rates (oficial, blue,
// MEP, CCL, mayorista, cripto, tarjeta), other currencies, inflation and country risk, today
// or on a date. Each request has a key; the values brought are kept in the book under it.

export type QuoteKind = 'dolar' | 'moneda' | 'inflacion' | 'riesgo';
export type QuoteSide = 'compra' | 'venta' | 'promedio' | 'valor';

export interface QuoteRequest {
  kind: QuoteKind;
  /** Dollar: the market (blue, bolsa…); currency: its code (EUR…); inflation: mensual or interanual. */
  casa: string;
  side: QuoteSide;
  /** 'YYYY-MM-DD' for a past value; none for the latest. */
  date?: string;
}

/** A value brought from outside, kept in the book (Workbook.quotes). */
export interface QuoteValue {
  /** Null when it could not be brought (see `error`). */
  value: number | null;
  /** When the source says the value is from (ISO date or date-time). */
  at?: string;
  /** When Cells brought it (ISO). */
  fetched: string;
  source: string;
  /** Kept as it is: not brought again (to close a report on a date). */
  frozen?: boolean;
  error?: string;
}

const plainText = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[\s_.-]+/g, ' ').trim();

export const DOLLARS: Record<string, string> = {
  oficial: 'oficial',
  blue: 'blue',
  bolsa: 'MEP',
  contadoconliqui: 'CCL',
  mayorista: 'mayorista',
  cripto: 'cripto',
  tarjeta: 'tarjeta',
};
const DOLLAR_ALIASES: Record<string, string> = {
  oficial: 'oficial', bna: 'oficial', blue: 'blue', informal: 'blue', paralelo: 'blue',
  mep: 'bolsa', bolsa: 'bolsa', ccl: 'contadoconliqui', 'contado con liqui': 'contadoconliqui',
  'contado con liquidacion': 'contadoconliqui', contadoconliqui: 'contadoconliqui',
  mayorista: 'mayorista', cripto: 'cripto', crypto: 'cripto', usdt: 'cripto', tarjeta: 'tarjeta', turista: 'tarjeta',
};
export const CURRENCIES: Record<string, string> = { EUR: 'Euro', BRL: 'Real', CLP: 'Peso chileno', UYU: 'Peso uruguayo' };
const CURRENCY_ALIASES: Record<string, string> = {
  euro: 'EUR', eur: 'EUR', real: 'BRL', brl: 'BRL', 'peso chileno': 'CLP', clp: 'CLP', 'peso uruguayo': 'UYU', uyu: 'UYU',
};

/** The request a COTIZACION call asks for, or why it can't be read. `date` is an Excel serial. */
export function parseQuote(tipo: string, casa?: string, lado?: string, date?: number): QuoteRequest | string {
  const t = plainText(tipo);
  const c = casa === undefined ? '' : plainText(casa);
  const l = lado === undefined ? '' : plainText(lado);
  const day = date === undefined ? undefined : serialToIso(date);
  const side: QuoteSide | null = !l ? 'venta' : l === 'compra' || l === 'venta' || l === 'promedio' ? l : null;
  const badSide = `El lado es "compra", "venta" o "promedio", no "${lado}".`;
  if (t === 'dolar' || t === 'usd' || t === 'dolares') {
    const k = c ? DOLLAR_ALIASES[c] : 'oficial';
    if (!k) return `No conozco el dólar "${casa}". Opciones: oficial, blue, mep, ccl, mayorista, cripto, tarjeta.`;
    return side ? { kind: 'dolar', casa: k, side, ...(day ? { date: day } : {}) } : badSide;
  }
  if (CURRENCY_ALIASES[t]) {
    if (c && c !== 'oficial') return 'Para otras monedas solo está la cotización oficial.';
    if (day) return 'Para otras monedas solo está la cotización de hoy.';
    return side ? { kind: 'moneda', casa: CURRENCY_ALIASES[t], side } : badSide;
  }
  if (t === 'inflacion' || t === 'ipc') {
    const k = !c || c === 'mensual' ? 'mensual' : c === 'interanual' || c === 'anual' ? 'interanual' : '';
    if (!k) return 'La inflación es "mensual" o "interanual".';
    return { kind: 'inflacion', casa: k, side: 'valor', ...(day ? { date: day } : {}) };
  }
  if (t === 'riesgo' || t === 'riesgo pais' || t === 'embi') return { kind: 'riesgo', casa: 'pais', side: 'valor', ...(day ? { date: day } : {}) };
  return `No conozco "${tipo}". Opciones: "dolar", "euro", "real", "peso chileno", "peso uruguayo", "inflacion", "riesgo pais".`;
}

export const quoteKey = (r: QuoteRequest) => [r.kind, r.casa, r.side, r.date ?? ''].join('|');

export function requestOf(key: string): QuoteRequest {
  const [kind, casa, side, date] = key.split('|');
  return { kind: kind as QuoteKind, casa, side: side as QuoteSide, ...(date ? { date } : {}) };
}

/** "Dólar blue (venta)", "Inflación mensual de oct. 2026"… */
export function quoteLabel(r: QuoteRequest): string {
  const when = r.date ? ` del ${r.date.split('-').reverse().join('/')}` : '';
  if (r.kind === 'dolar') return `Dólar ${DOLLARS[r.casa] ?? r.casa} (${r.side})${when}`;
  if (r.kind === 'moneda') return `${CURRENCIES[r.casa] ?? r.casa} oficial (${r.side})`;
  if (r.kind === 'inflacion') return `Inflación ${r.casa}${r.date ? ` de ${r.date.slice(5, 7)}/${r.date.slice(0, 4)}` : ' (último dato)'}`;
  return `Riesgo país${when}`;
}

/** A value of today changes; one of a past date doesn't (it's brought once). */
export const isLive = (r: QuoteRequest) => !r.date;

const DAY = 86400000;
const EPOCH = Date.UTC(1899, 11, 30);
export const serialToIso = (s: number) => new Date(EPOCH + Math.floor(s) * DAY).toISOString().slice(0, 10);

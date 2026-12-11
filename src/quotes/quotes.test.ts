import { describe, expect, it } from 'vitest';
import { Book } from '../collab/book';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook, type Workbook } from '../model/types';
import { parseQuote, quoteKey, requestOf, type QuoteRequest } from './catalog';
import { describeQuote, outsideCells } from './describe';
import { dueKeys } from './plan';
import { fetchQuotes, forgetAnswers } from './providers';

const req = (r: QuoteRequest | string) => {
  if (typeof r === 'string') throw new Error(r);
  return r;
};

describe('COTIZACION arguments', () => {
  it('reads dollars with aliases, side and date', () => {
    expect(parseQuote('Dólar')).toEqual({ kind: 'dolar', casa: 'oficial', side: 'venta' });
    expect(parseQuote('dolar', 'MEP', 'compra')).toEqual({ kind: 'dolar', casa: 'bolsa', side: 'compra' });
    expect(parseQuote('usd', 'ccl')).toMatchObject({ casa: 'contadoconliqui' });
    // 46027 = 05/01/2026
    expect(parseQuote('dolar', 'blue', 'promedio', 46027)).toEqual({ kind: 'dolar', casa: 'blue', side: 'promedio', date: '2026-01-05' });
  });
  it('reads currencies, inflation and country risk', () => {
    expect(parseQuote('euro')).toEqual({ kind: 'moneda', casa: 'EUR', side: 'venta' });
    expect(parseQuote('Peso Uruguayo', undefined, 'compra')).toMatchObject({ casa: 'UYU', side: 'compra' });
    expect(parseQuote('inflación', 'interanual')).toEqual({ kind: 'inflacion', casa: 'interanual', side: 'valor' });
    expect(parseQuote('riesgo país')).toEqual({ kind: 'riesgo', casa: 'pais', side: 'valor' });
  });
  it('explains what it cannot read', () => {
    expect(parseQuote('yen')).toMatch(/No conozco/);
    expect(parseQuote('dolar', 'lunar')).toMatch(/dólar "lunar"/);
    expect(parseQuote('dolar', 'blue', 'medio')).toMatch(/compra/);
    expect(parseQuote('euro', 'blue')).toMatch(/oficial/);
  });
  it('round-trips the key', () => {
    const r = req(parseQuote('dolar', 'blue', 'compra', 46027));
    expect(requestOf(quoteKey(r))).toEqual(r);
  });
});

function fakeFetch(routes: Record<string, unknown>) {
  const calls: string[] = [];
  const f = async (url: string) => {
    calls.push(url);
    const body = routes[url];
    return { ok: body !== undefined, status: body === undefined ? 404 : 200, json: async () => body };
  };
  return { f, calls };
}

const DOLARES = [
  { moneda: 'USD', casa: 'oficial', compra: 1000, venta: 1050, fechaActualizacion: '2026-12-10T15:00:00.000Z' },
  { moneda: 'USD', casa: 'blue', compra: 1650, venta: 1670, fechaActualizacion: '2026-12-10T21:02:00.000Z' },
];

describe('sources', () => {
  it('brings today’s dollars with one request for all of them', async () => {
    forgetAnswers();
    const { f, calls } = fakeFetch({ 'https://dolarapi.com/v1/dolares': DOLARES });
    const out = await fetchQuotes([req(parseQuote('dolar', 'blue')), req(parseQuote('dolar', 'blue', 'promedio')), req(parseQuote('dolar'))], f, 1);
    expect(calls).toEqual(['https://dolarapi.com/v1/dolares']);
    expect(out['dolar|blue|venta|']).toMatchObject({ value: 1670, source: 'DolarApi', at: '2026-12-10T21:02:00.000Z' });
    expect(out['dolar|blue|promedio|'].value).toBe(1660);
    expect(out['dolar|oficial|venta|'].value).toBe(1050);
  });
  it('takes the last market day on or before a past date', async () => {
    forgetAnswers();
    const { f } = fakeFetch({
      'https://api.argentinadatos.com/v1/cotizaciones/dolares/blue': [
        { casa: 'blue', compra: 1200, venta: 1220, fecha: '2026-01-02' },
        { casa: 'blue', compra: 1210, venta: 1230, fecha: '2026-01-05' },
      ],
    });
    // Sunday 04/01/2026 → Friday's value.
    const out = await fetchQuotes([req(parseQuote('dolar', 'blue', 'venta', 46026))], f, 1);
    expect(out['dolar|blue|venta|2026-01-04']).toMatchObject({ value: 1220, at: '2026-01-02', source: 'ArgentinaDatos' });
  });
  it('keeps inflation as a fraction and finds a month', async () => {
    forgetAnswers();
    const { f } = fakeFetch({
      'https://api.argentinadatos.com/v1/finanzas/indices/inflacion': [
        { fecha: '2026-09-30', valor: 2.1 },
        { fecha: '2026-10-31', valor: 2.2 },
      ],
    });
    const out = await fetchQuotes([req(parseQuote('inflacion')), req(parseQuote('inflacion', 'mensual', undefined, 46280))], f, 1); // 15/09/2026
    expect(out['inflacion|mensual|valor|'].value).toBeCloseTo(0.022);
    expect(out['inflacion|mensual|valor|2026-09-15'].value).toBeCloseTo(0.021);
  });
  it('comes back with an error, not a value, when a source fails', async () => {
    forgetAnswers();
    const { f } = fakeFetch({});
    const out = await fetchQuotes([req(parseQuote('riesgo pais'))], f, 1);
    expect(out['riesgo|pais|valor|']).toMatchObject({ value: null, source: 'ArgentinaDatos' });
    expect(out['riesgo|pais|valor|'].error).toMatch(/404/);
  });
});

function bookWith(raw: string, quotes?: Workbook['quotes']): Workbook {
  const wb = newWorkbook();
  wb.sheets[0].cells.A1 = { raw };
  if (quotes) wb.quotes = quotes;
  return wb;
}

describe('the formula', () => {
  it('waits, then shows the value the book keeps, and says which cell asked', () => {
    const wb = bookWith('=COTIZACION("dolar";"blue")*2');
    const first = evaluateWorkbook(wb);
    expect(first.values[wb.sheets[0].id].A1).toEqual({ error: '#CARGANDO' });
    expect([...first.quotes!.get('dolar|blue|venta|')!]).toEqual([`${wb.sheets[0].id}!A1`]);
    wb.quotes = { 'dolar|blue|venta|': { value: 1670, fetched: '2026-12-10T21:05:00Z', source: 'DolarApi' } };
    expect(evaluateWorkbook(wb).values[wb.sheets[0].id].A1).toBe(3340);
  });
  it('reads Spanish dates and gives #N/A for a failed value, #VALUE! for a bad argument', () => {
    const wb = bookWith('=COTIZACION("dolar";"mep";"compra";FECHA(2026;1;5))', { 'dolar|bolsa|compra|2026-01-05': { value: null, fetched: '2026-12-10T21:05:00Z', source: 'ArgentinaDatos', error: 'No hay datos' } });
    const ev = evaluateWorkbook(wb);
    expect(ev.values[wb.sheets[0].id].A1).toEqual({ error: '#N/A' });
    const bad = bookWith('=COTIZACION("yen")');
    expect(evaluateWorkbook(bad).values[bad.sheets[0].id].A1).toEqual({ error: '#VALUE!' });
  });
  it('a workbook without COTIZACION asks for nothing', () => {
    expect(evaluateWorkbook(bookWith('=1+1')).quotes).toBeUndefined();
  });
  it('describes the cells', () => {
    const wb = bookWith('=COTIZACION("dolar";"blue")');
    const ev = evaluateWorkbook(wb);
    expect(outsideCells(ev.quotes, undefined, wb.sheets[0].id)?.get('A1')).toMatch(/Dólar blue \(venta\) · trayendo/);
    expect(describeQuote('riesgo|pais|valor|', { value: 911, at: '2026-12-09', fetched: 'x', source: 'ArgentinaDatos', frozen: true })).toBe('Riesgo país · ArgentinaDatos · 09/12/2026 · congelado');
  });
});

describe('what to bring', () => {
  const now = Date.parse('2026-12-10T21:30:00Z');
  const at = (min: number) => new Date(now - min * 60000).toISOString();
  it('brings missing values, aged ones of today and failed ones after a while', () => {
    const kept = {
      'dolar|blue|venta|': { value: 1, fetched: at(20), source: 'DolarApi' },
      'dolar|oficial|venta|': { value: 1, fetched: at(5), source: 'DolarApi' },
      'dolar|blue|venta|2026-01-05': { value: 1, fetched: at(600), source: 'ArgentinaDatos' },
      'dolar|mep|venta|': { value: 1, fetched: at(600), source: 'DolarApi', frozen: true },
      'riesgo|pais|valor|': { value: null, fetched: at(3), source: 'ArgentinaDatos', error: 'x' },
    };
    const asked = [...Object.keys(kept), 'euro|EUR|venta|'];
    expect(dueKeys(asked, kept, 15, now).sort()).toEqual(['dolar|blue|venta|', 'euro|EUR|venta|', 'riesgo|pais|valor|']);
    expect(dueKeys(asked, kept, 0, now).sort()).toEqual(['euro|EUR|venta|', 'riesgo|pais|valor|']);
  });
});

describe('in the book', () => {
  it('values brought are saved and shared but not undone', () => {
    const book = Book.fromWorkbook(newWorkbook());
    const origins: unknown[] = [];
    book.doc.on('update', (_u: Uint8Array, origin: unknown) => origins.push(origin));
    book.edit({ type: 'setCell', sheetId: book.snapshot.sheets[0].id, key: 'A1', raw: '=COTIZACION("dolar")' });
    book.newStep();
    book.background({ type: 'quotes', patch: { 'dolar|oficial|venta|': { value: 1050, fetched: 'x', source: 'DolarApi' } } });
    expect(origins.every((o) => book.isLocal(o))).toBe(true);
    book.undo();
    expect(book.snapshot.sheets[0].cells.A1).toBeUndefined();
    expect(book.snapshot.quotes?.['dolar|oficial|venta|']?.value).toBe(1050);
    const copy = new Book(book.encode());
    expect(copy.snapshot.quotes?.['dolar|oficial|venta|']?.value).toBe(1050);
    book.edit({ type: 'quotes', patch: { 'dolar|oficial|venta|': null } });
    expect(book.snapshot.quotes).toEqual({});
  });
});

import { describe, expect, it } from 'vitest';
import { Book, toBase64 } from '../collab/book';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook, type Workbook, type WorkbookSummary } from '../model/types';
import { applyEdit } from '../state/workbook';
import type { StoredBook } from '../storage/store';
import { linkKey } from './catalog';
import { changed, fetchLinks } from './fetchLinks';
import { absoluteRef, findTarget, validName } from './read';
import { dueLinks, soonest } from './useLinks';

function dolar(): Workbook {
  const wb = newWorkbook('Dólar');
  wb.id = 'dolar';
  wb.updatedAt = '2026-12-12T10:00:00.000Z';
  const s = wb.sheets[0];
  s.cells.A1 = { raw: 'Blue' };
  s.cells.B1 = { raw: '1670' };
  s.cells.A2 = { raw: 'MEP' };
  s.cells.B2 = { raw: '=B1-10' };
  wb.names = { dolar_blue: `'Hoja 1'!$B$1`, tabla: `'Hoja 1'!$A$1:$B$2` };
  return wb;
}
const summary = (wb: Workbook): WorkbookSummary => ({ id: wb.id, name: wb.name, updatedAt: wb.updatedAt });
const loader = (...wbs: Workbook[]) => async (id: string): Promise<StoredBook | null> => {
  const wb = wbs.find((w) => w.id === id);
  return wb ? { wb, state: toBase64(Book.fromWorkbook(wb).encode()) } : null;
};

describe('reading another book', () => {
  it('finds names, cells and ranges', () => {
    const wb = dolar();
    expect(findTarget(wb, 'DOLAR_BLUE')).toMatchObject({ r0: 0, c0: 1, r1: 0, c1: 1 });
    expect(findTarget(wb, 'A2:B2')).toMatchObject({ r0: 1, c0: 0, r1: 1, c1: 1 });
    expect(findTarget(wb, "'Hoja 1'!B2")).toMatchObject({ r0: 1, c0: 1 });
    expect(findTarget(wb, 'euro_blue')).toMatch(/no tiene un nombre «euro_blue»/);
    expect(findTarget(wb, 'Otra!B2')).toMatch(/no tiene la hoja «Otra»/);
  });
  it('brings values calculated, one cell or a block, and says what is missing', async () => {
    const wb = dolar();
    const keys = [linkKey('dólar', 'dolar_blue'), linkKey('Dólar ', 'tabla'), linkKey('Dólar', 'b2'), linkKey('Pesos', 'x'), linkKey('Dólar', 'nada')];
    const out = await fetchLinks(keys, [summary(wb)], 'yo', loader(wb), {}, Date.parse('2026-12-12T11:00:00Z'));
    expect(out['dólar|dolar_blue']).toMatchObject({ rows: [[1670]], book: 'Dólar', bookId: 'dolar', at: wb.updatedAt });
    expect(out['dólar|tabla'].rows).toEqual([['Blue', 1670], ['MEP', 1660]]);
    expect(out['dólar|b2'].rows).toEqual([[1660]]);
    expect(out['pesos|x']).toMatchObject({ rows: [], error: 'No encontré un libro «pesos» entre tus libros.' });
    expect(out['dólar|nada'].error).toMatch(/no tiene un nombre/);
  });
  it('keeps the last values when the book can no longer be read, and refuses itself', async () => {
    const wb = dolar();
    const key = linkKey('Dólar', 'dolar_blue');
    const kept = { [key]: { rows: [[1600]], book: 'Dólar', bookId: 'dolar', at: 'antes', fetched: 'x' } };
    const out = await fetchLinks([key], [summary(wb)], 'yo', async () => { throw new Error('offline'); }, kept, 1);
    expect(out[key]).toMatchObject({ rows: [[1600]], error: expect.stringMatching(/sin conexión/) });
    const self = await fetchLinks([key], [summary(wb)], 'dolar', loader(wb), {}, 1);
    expect(self[key].error).toMatch(/mismo libro/);
  });
  it('brings today’s web values of the other book before reading it (web → «Dólar» → this book)', async () => {
    const wb = dolar();
    wb.sheets[0].cells.B1 = { raw: '=COTIZACION("dolar";"blue")' };
    wb.quotes = { 'dolar|blue|venta|': { value: 1600, fetched: '2026-12-12T08:00:00Z', source: 'DolarApi' } };
    const out = await fetchLinks([linkKey('Dólar', 'dolar_blue')], [summary(wb)], 'yo', loader(wb), {}, Date.parse('2026-12-12T11:00:00Z'), async (keys) =>
      Object.fromEntries(keys.map((k) => [k, { value: 1700, fetched: 'now', source: 'DolarApi' }])),
    );
    expect(out['dólar|dolar_blue'].rows).toEqual([[1700]]);
  });
});

describe('ENLACE in a formula', () => {
  it('waits, then shows one value or spills a block', () => {
    const wb = newWorkbook();
    const s = wb.sheets[0];
    s.cells.A1 = { raw: '=ENLACE("Dólar";"dolar_blue")*2' };
    s.cells.A3 = { raw: '=ENLACE("Dólar";"tabla")' };
    let ev = evaluateWorkbook(wb);
    expect(ev.values[s.id].A1).toEqual({ error: '#CARGANDO' });
    expect([...ev.links!.keys()].sort()).toEqual(['dólar|dolar_blue', 'dólar|tabla']);
    wb.links = {
      'dólar|dolar_blue': { rows: [[1670]], book: 'Dólar', fetched: 'x' },
      'dólar|tabla': { rows: [['Blue', 1670], ['MEP', 1660]], book: 'Dólar', fetched: 'x' },
    };
    ev = evaluateWorkbook(wb);
    expect(ev.values[s.id].A1).toBe(3340);
    expect([ev.values[s.id].A3, ev.values[s.id].B3, ev.values[s.id].A4, ev.values[s.id].B4]).toEqual(['Blue', 1670, 'MEP', 1660]);
    wb.links['dólar|dolar_blue'] = { rows: [], book: 'Dólar', fetched: 'x', error: 'No encontré…' };
    expect(evaluateWorkbook(wb).values[s.id].A1).toEqual({ error: '#REF!' });
  });
});

describe('names and keeping up to date', () => {
  it('defines and removes names', () => {
    let wb = newWorkbook();
    wb = applyEdit(wb, { type: 'setName', name: 'Dolar_Blue', ref: absoluteRef('Hoja 1', 1, 1, 1, 1) });
    expect(wb.names).toEqual({ Dolar_Blue: "'Hoja 1'!$B$2" });
    wb = applyEdit(wb, { type: 'setName', name: 'dolar_blue', ref: absoluteRef("Ana's", 0, 0, 2, 1) });
    expect(wb.names).toEqual({ dolar_blue: "'Ana''s'!$A$1:$B$3" });
    wb = applyEdit(wb, { type: 'setName', name: 'DOLAR_BLUE', ref: null });
    expect(wb.names).toEqual({});
    expect(['dolar_blue', 'Tasa.mensual', 'año', '_x'].every(validName)).toBe(true);
    expect(['B2', 'xfd10', 'r', '2x', 'con espacio', 'VERDADERO'].some(validName)).toBe(false);
  });
  it('reads again when the other book was saved, after a failure, and every 15 minutes', () => {
    const now = 10_000_000;
    const books = [{ id: 'dolar', name: 'Dólar', updatedAt: 'v2' }];
    const kept = {
      'dólar|a': { rows: [[1]], book: 'Dólar', bookId: 'dolar', at: 'v1', fetched: 'x' },
      'dólar|b': { rows: [[1]], book: 'Dólar', bookId: 'dolar', at: 'v2', fetched: 'x' },
      'dólar|c': { rows: [[1]], book: 'Dólar', bookId: 'dolar', at: 'v1', fetched: 'x', frozen: true },
      'dólar|d': { rows: [], book: 'Dólar', fetched: 'x', error: 'no' },
    };
    const tried = new Map([['dólar|b', now - 60_000], ['dólar|d', now - 30_000]]);
    expect(dueLinks([...Object.keys(kept), 'dólar|e'], kept, books, tried, now)).toEqual(['dólar|a', 'dólar|e']);
    tried.set('dólar|b', now - 16 * 60_000);
    tried.set('dólar|d', now - 61_000);
    expect(dueLinks(Object.keys(kept), kept, books, tried, now)).toEqual(['dólar|a', 'dólar|b', 'dólar|d']);
    expect(changed(kept['dólar|b'], { ...kept['dólar|b'], fetched: 'y' })).toBe(false);
    expect(changed(kept['dólar|b'], { ...kept['dólar|b'], rows: [[2]] })).toBe(true);
  });
});

describe('soonest', () => {
  it('waits for a source saved again just after the last reading', () => {
    const key = linkKey('Dólar', 'blue');
    const kept = { [key]: { rows: [[1]], book: 'Dólar', bookId: 'd', at: 'a', fetched: 'x' } };
    const books: WorkbookSummary[] = [{ id: 'd', name: 'Dólar', updatedAt: 'b' }];
    const tried = new Map([[key, 1000]]);
    expect(soonest([key], kept, books, tried, 2500)).toBe(550);
    expect(soonest([key], kept, [{ id: 'd', name: 'Dólar', updatedAt: 'a' }], tried, 2500)).toBeNull();
  });
});

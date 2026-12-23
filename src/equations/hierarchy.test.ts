import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook, type Workbook } from '../model/types';
import { bookHierarchy, sheetHierarchy, zoneEdges, zoneOfCell } from './hierarchy';

/** A small «viento» sheet: data copied down, two blocks, a title, and a second sheet that reads it. */
function book(): Workbook {
  const wb = newWorkbook('Torre');
  const s = wb.sheets[0];
  s.name = 'viento';
  const cells: Record<string, string> = {
    A1: 'Viento en la torre',
    B3: 'z', C3: 'V (m/seg)', D3: 'Kz', E3: 'qz',
    C4: '51',
  };
  for (let r = 5; r <= 10; r++) {
    cells[`B${r}`] = String(r * 3);
    cells[`C${r}`] = `=C${r - 1}`;
    cells[`D${r}`] = `=2.01*(B${r}/366)^(2/7)`;
    cells[`E${r}`] = `=0.613*C${r}^2*D${r}`;
  }
  cells.A13 = 'Resultados';
  cells.B14 = '=MAX(E5:E10)';
  s.cells = Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }]));
  const t = { ...newWorkbook('x').sheets[0], id: 'mnq', name: 'MNQ' };
  t.cells = { A1: { raw: 'Cortes' }, B3: { raw: '=viento!E5*40' }, B4: { raw: '=viento!E6*40' } };
  wb.sheets.push(t);
  return wb;
}

describe('hierarchy', () => {
  const wb = book();
  const ev = evaluateWorkbook(wb);
  const h = sheetHierarchy(wb, ev.values, wb.sheets[0]);

  it('a card per block of copied formulas, a value copied down is data, and data runs are one card', () => {
    const kinds = Object.fromEntries(h.units.map((u) => [u.range, u.kind]));
    expect(kinds['D5:D10']).toBe('block');
    expect(kinds['E5:E10']).toBe('block');
    expect(kinds['C5:C10']).toBe('copied');
    expect(kinds['B5:B10']).toBe('data');
    expect(kinds.B14).toBe('formula');
  });

  it('cables between cards count their references', () => {
    const e = h.edges.find((x) => x.from.endsWith('D5:D10') && x.to.endsWith('E5:E10'))!;
    expect(e.count).toBe(6);
  });

  it('zones follow the empty rows and the titles, and are named after them', () => {
    expect(h.zones.map((z) => z.name)).toEqual(['Viento en la torre', 'Resultados']);
    expect(zoneOfCell(h, 'E7')?.name).toBe('Viento en la torre');
    expect(zoneEdges(h)).toEqual([{ from: h.zones[0].id, to: h.zones[1].id, count: 6 }]);
  });

  it('without titles nor empty lines, the sheet is one zone', () => {
    const one = sheetHierarchy(wb, ev.values, wb.sheets[0], { blankLines: false, titles: false, chains: false });
    expect(one.zones).toHaveLength(1);
  });

  it('the book: a card per sheet and the references between sheets', () => {
    const sheets = Object.fromEntries(wb.sheets.map((s) => [s.id, sheetHierarchy(wb, ev.values, s)]));
    const b = bookHierarchy(wb, sheets);
    expect(b.sheets.map((s) => s.formulas)).toEqual([19, 2]);
    expect(b.edges).toEqual([{ from: wb.sheets[0].id, to: 'mnq', count: 2 }]);
  });
});

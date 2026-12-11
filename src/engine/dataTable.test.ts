import { describe, expect, it } from 'vitest';
import { newWorkbook, type Workbook } from '../model/types';
import { dataTable } from './dataTable';

function book(cells: Record<string, string>): Workbook {
  const wb = newWorkbook();
  for (const [k, raw] of Object.entries(cells)) wb.sheets[0].cells[k] = { raw };
  return wb;
}

describe('sensitivity tables', () => {
  it('two inputs: the corner formula for each pair', () => {
    // B1 rate, B2 periods, B3 = payment of 1000.
    const wb = book({ B1: '0.1', B2: '10', B3: '=-PMT(B1,B2,1000)', D5: '=B3', E5: '5', F5: '10', D6: '0', D7: '0.1' });
    const r = dataTable(wb, { sheetId: wb.sheets[0].id, rect: { r0: 4, c0: 3, r1: 6, c1: 5 }, rowInput: 'B2', colInput: 'B1' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const at = Object.fromEntries(r.cells.map((c) => [c.key, c.value as number]));
    expect(at.E6).toBeCloseTo(200, 9);
    expect(at.F6).toBeCloseTo(100, 9);
    expect(at.F7).toBeCloseTo(162.745394882, 6);
    expect(r.runs).toBe(4);
    // The book itself didn't change.
    expect(wb.sheets[0].cells.B1.raw).toBe('0.1');
  });

  it('one input down a column, several results', () => {
    const wb = book({ B1: '2', B2: '=B1*B1', B3: '=B1+1', D1: '', E1: '=B2', F1: '=B3', D2: '1', D3: '3' });
    const r = dataTable(wb, { sheetId: wb.sheets[0].id, rect: { r0: 0, c0: 3, r1: 2, c1: 5 }, colInput: 'B1' });
    expect(r.ok && r.cells.map((c) => [c.key, c.value])).toEqual([['E2', 1], ['F2', 2], ['E3', 9], ['F3', 4]]);
  });

  it('says what is missing', () => {
    const wb = book({ B1: '=1' });
    expect(dataTable(wb, { sheetId: wb.sheets[0].id, rect: { r0: 0, c0: 0, r1: 2, c1: 2 }, colInput: 'B1' })).toMatchObject({ ok: false });
  });
});

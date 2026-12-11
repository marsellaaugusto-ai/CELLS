import { describe, expect, it } from 'vitest';
import { moveBlock, coveredCells, landing } from './moveBlock';
import type { Workbook } from './types';

const book = (): Workbook => ({
  id: 'b',
  name: 'Libro',
  updatedAt: '',
  sheets: [
    {
      id: 's1', name: 'Hoja 1', rows: 100, cols: 26,
      cells: { A1: { raw: '2' }, B1: { raw: '=A1*10', fmt: { bold: true } }, C1: { raw: '=SUM(A1:B1)' }, D1: { raw: '=A1+$Z$9' }, E1: { raw: '=SUM(A1:E9)' } },
      layout: { charts: [{ id: 'g', type: 'column', range: 'A1:B1' }], merges: [{ r0: 0, c0: 0, r1: 0, c1: 1 }] },
    },
    { id: 's2', name: 'Otra', rows: 100, cols: 26, cells: { A1: { raw: "='Hoja 1'!B1+'Hoja 1'!A1" } } },
  ],
  vars: { 's1!A1': { symbol: 'x' } },
});

describe('moving a block', () => {
  it('moves the cells with their formats and keeps their formulas as written', () => {
    const wb = moveBlock(book(), { sheetId: 's1', src: { r0: 0, c0: 0, r1: 0, c1: 1 }, to: { r: 4, c: 0 } });
    const c = wb.sheets[0].cells;
    expect(c.A1).toBeUndefined();
    expect(c.B1).toBeUndefined();
    expect(c.A5.raw).toBe('2');
    // B1 pointed at A1, which moved with it.
    expect(c.B5.raw).toBe('=A5*10');
    expect(c.B5.fmt?.bold).toBe(true);
  });

  it('formulas elsewhere follow; a range only partly inside does not', () => {
    const wb = moveBlock(book(), { sheetId: 's1', src: { r0: 0, c0: 0, r1: 0, c1: 1 }, to: { r: 4, c: 0 } });
    const c = wb.sheets[0].cells;
    expect(c.C1.raw).toBe('=SUM(A5:B5)');
    expect(c.D1.raw).toBe('=A5+$Z$9');
    expect(c.E1.raw).toBe('=SUM(A1:E9)');
    expect(wb.sheets[1].cells.A1.raw).toBe("='Hoja 1'!B5+'Hoja 1'!A5");
    expect(wb.sheets[0].layout?.charts?.[0].range).toBe('A5:B5');
    expect(wb.sheets[0].layout?.merges?.[0]).toEqual({ r0: 4, c0: 0, r1: 4, c1: 1 });
    expect(wb.vars).toEqual({ 's1!A5': { symbol: 'x' } });
  });

  it('an overlapping move works, and what it covers is reported', () => {
    const wb0 = book();
    const mv = { sheetId: 's1', src: { r0: 0, c0: 0, r1: 0, c1: 1 }, to: { r: 0, c: 1 } };
    expect(coveredCells(wb0.sheets[0], mv)).toEqual(['C1']);
    const c = moveBlock(wb0, mv).sheets[0].cells;
    expect(c.A1).toBeUndefined();
    expect(c.B1.raw).toBe('2');
    expect(c.C1.raw).toBe('=B1*10');
    expect(landing({ ...mv, to: { r: -1, c: 0 } })).toBeNull();
  });
});

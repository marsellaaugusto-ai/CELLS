import { describe, expect, it } from 'vitest';
import type { Workbook } from '../model/types';
import { evaluateWorkbook } from './evaluate';
import { AGGREGATES, groupBy, pivotBy } from './pivot';
import { translateFormula } from './translate';

const SALES = [
  ['Zona', 'Producto', 'Mes', 'Ventas'],
  ['Norte', 'Tornillo', 'ene', 10],
  ['Sur', 'Tuerca', 'ene', 4],
  ['Norte', 'Tuerca', 'feb', 6],
  ['norte', 'Tornillo', 'feb', 5],
  ['Sur', 'Tornillo', 'feb', 7],
];
const col = (j: number) => SALES.map((r) => [r[j]]);
const cols = (...js: number[]) => SALES.map((r) => js.map((j) => r[j]));

/** A sheet with the sales table in A1:D6 and the given formulas, its shown values. */
function sheet(formulas: Record<string, string>) {
  const cells: Record<string, { raw: string }> = {};
  SALES.forEach((r, i) => r.forEach((v, j) => (cells[`${'ABCD'[j]}${i + 1}`] = { raw: String(v) })));
  for (const [k, raw] of Object.entries(formulas)) cells[k] = { raw };
  const wb: Workbook = { id: 'b', name: 'b', updatedAt: '', sheets: [{ id: 's', name: 'Hoja 1', rows: 100, cols: 26, cells }] };
  return evaluateWorkbook(wb);
}

describe('GROUPBY', () => {
  it('groups, sums, sorts and adds a total (headers found by themselves)', () => {
    expect(groupBy(col(0), col(3), AGGREGATES.SUM)).toEqual([
      ['Zona', 'Ventas'],
      ['Norte', 21],
      ['Sur', 11],
      ['Total', 32],
    ]);
  });

  it('nests fields with subtotals, and sorts by a value descending', () => {
    const out = groupBy(cols(0, 1), col(3), AGGREGATES.SUM, { totalDepth: 2, sortOrder: -3 });
    expect(out).toEqual([
      ['Zona', 'Producto', 'Ventas'],
      ['Norte', 'Tornillo', 15],
      ['Norte', 'Tuerca', 6],
      ['Norte', '', 21],
      ['Sur', 'Tornillo', 7],
      ['Sur', 'Tuerca', 4],
      ['Sur', '', 11],
      ['Total', '', 32],
    ]);
  });

  it('counts, shares of the total and filters', () => {
    expect(groupBy(col(1), col(3), AGGREGATES.COUNTA, { totalDepth: 0 })).toEqual([['Producto', 'Ventas'], ['Tornillo', 3], ['Tuerca', 2]]);
    const pct = groupBy(col(0), col(3), AGGREGATES.PERCENTOF);
    expect(pct[1][1]).toBeCloseTo(21 / 32);
    const febOnly = SALES.map((r) => r[2] === 'feb');
    expect(groupBy(col(0), col(3), AGGREGATES.SUM, { filter: febOnly })).toEqual([['Zona', 'Ventas'], ['Norte', 11], ['Sur', 7], ['Total', 18]]);
  });
});

describe('PIVOTBY', () => {
  it('spreads a field across the columns, with totals both ways', () => {
    expect(pivotBy(col(0), col(2), col(3), AGGREGATES.SUM)).toEqual([
      ['', 'ene', 'feb', 'Total'],
      ['Zona', 'Ventas', 'Ventas', 'Ventas'],
      ['Norte', 10, 11, 21],
      ['Sur', 4, 7, 11],
      ['Total', 14, 18, 32],
    ]);
  });

  it('leaves empty the crossings without data', () => {
    const out = pivotBy(col(1), col(0), col(3), AGGREGATES.SUM, { headers: 1, rowTotalDepth: 0, colTotalDepth: 0 });
    expect(out).toEqual([
      ['', 'Norte', 'Sur'],
      ['Tornillo', 15, 7],
      ['Tuerca', 6, 4],
    ]);
  });
});

describe('as formulas', () => {
  it('AGRUPARPOR and PIVOTARPOR take the function by its name, and spill', () => {
    const { values, spills } = sheet({ F1: '=AGRUPARPOR(A1:A6; D1:D6; SUMA)', F10: '=PIVOTARPOR(B2:B6; A2:A6; D2:D6; PROMEDIO; 0; 0; ; 0)' });
    expect(values.s.F1).toBe('Zona');
    expect(values.s.G2).toBe(21);
    expect(values.s.F4).toBe('Total');
    expect(spills.s.F1).toEqual({ rows: 4, cols: 2 });
    expect(values.s.G11).toBe(7.5);
    expect(values.s.H12).toBe(4);
  });

  it('reads and writes the way Excel files carry them', () => {
    expect(translateFormula('AGRUPARPOR(A1:A6;D1:D6;SUMA;3;2)')).toBe('GROUPBY(A1:A6,D1:D6,"SUM",3,2)');
    expect(translateFormula('AGRUPARPOR(A1:A6;D1:D6;SUMA)', { excel: true })).toBe('_xlfn.GROUPBY(A1:A6,D1:D6,_xleta.SUM)');
    expect(translateFormula('_xlfn.GROUPBY(A1:A6,D1:D6,_xleta.AVERAGE)')).toBe('GROUPBY(A1:A6,D1:D6,"AVERAGE")');
    // Outside these functions a bare name stays as it was.
    expect(translateFormula('SUMA(A1:A3)+MAX')).toBe('SUM(A1:A3)+MAX');
  });
});

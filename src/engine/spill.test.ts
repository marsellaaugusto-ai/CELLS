import { describe, expect, it } from 'vitest';
import { newWorkbook, type Workbook } from '../model/types';
import { evaluateWorkbook } from './evaluate';

function book(raw: Record<string, string>): Workbook {
  const wb = newWorkbook('Matrices');
  wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
  return wb;
}
const run = (raw: Record<string, string>) => {
  const wb = book(raw);
  const ev = evaluateWorkbook(wb);
  return { ev, v: ev.values[wb.sheets[0].id], spills: ev.spills[wb.sheets[0].id] ?? {} };
};

describe('matrices that spill', () => {
  const A = { A1: '4', B1: '7', A2: '2', B2: '6' };

  it('writes an inverse into the cells beside its formula', () => {
    const { v, spills } = run({ ...A, D1: '=MINVERSA(A1:B2)' });
    expect(spills).toEqual({ D1: { rows: 2, cols: 2 } });
    expect(v.D1).toBeCloseTo(0.6);
    expect(v.E1).toBeCloseTo(-0.7);
    expect(v.D2).toBeCloseTo(-0.2);
    expect(v.E2).toBeCloseTo(0.4);
  });

  it('spills a transpose, a product and a range times a number', () => {
    const { v } = run({ ...A, D1: '=TRANSPONER(A1:B2)', G1: '=MMULT(A1:B2;A1:B2)', J1: '=A1:B2*10' });
    expect([v.D1, v.E1, v.D2, v.E2]).toEqual([4, 2, 7, 6]);
    expect([v.G1, v.H1, v.G2, v.H2]).toEqual([30, 70, 20, 50]);
    expect([v.J1, v.K1, v.J2, v.K2]).toEqual([40, 70, 20, 60]);
  });

  it('shows #SPILL! when a cell in the way is not empty, and nothing spills', () => {
    const { v, spills } = run({ ...A, D1: '=MINVERSA(A1:B2)', E2: 'ocupado' });
    expect(v.D1).toEqual({ error: '#SPILL!' });
    expect(spills).toEqual({});
    expect(v.E1).toBeUndefined();
  });

  it('lets other formulas read the spilled cells, before or after the anchor', () => {
    const { v } = run({ ...A, A5: '=E2*10', D1: '=MINVERSA(A1:B2)', H1: '=SUMA(D1:E2)', H2: '=D2+E2' });
    expect(v.A5).toBeCloseTo(4);
    expect(v.H1).toBeCloseTo(0.1);
    expect(v.H2).toBeCloseTo(0.2);
  });

  it('chains matrices: the inverse of a spilled product', () => {
    const { v } = run({ ...A, D1: '=MMULT(A1:B2;A1:B2)', G1: '=MMULT(D1:E2;MINVERSA(D1:E2))' });
    expect(v.G1).toBeCloseTo(1);
    expect(v.H1).toBeCloseTo(0);
    expect(v.G2).toBeCloseTo(0);
    expect(v.H2).toBeCloseTo(1);
  });

  it('keeps one value for formulas that came from a file (Excel already resolved them)', () => {
    const wb = book({ ...A });
    wb.sheets[0].cells.D1 = { raw: '=MINVERSA(A1:B2)', cached: 0.6 };
    const ev = evaluateWorkbook(wb);
    expect(ev.values[wb.sheets[0].id].D1).toBeCloseTo(0.6);
    expect(ev.spills).toEqual({});
  });

  it('adds, compares and stretches matrices element by element', () => {
    const { v } = run({ ...A, D1: '=A1:B2+A1:B2', G1: '=A1:B2*A1:A2', J1: '=(A1:B2>5)*1', M1: '=A1:B2-{1,2,3}' });
    expect([v.D1, v.E1, v.D2, v.E2]).toEqual([8, 14, 4, 12]);
    expect([v.G1, v.H1, v.G2, v.H2]).toEqual([16, 28, 4, 12]); // the column is stretched across
    expect([v.J1, v.K1, v.J2, v.K2]).toEqual([0, 1, 0, 1]);
    expect(v.O1).toEqual({ error: '#N/A' }); // sizes that don't match
  });

  it('a formula that only points at a cell with an error shows that error', () => {
    const wb = book({ A1: '=1/0', B1: '=A1' });
    expect(evaluateWorkbook(wb).values[wb.sheets[0].id].B1).toEqual({ error: '#DIV/0!' });
  });
});

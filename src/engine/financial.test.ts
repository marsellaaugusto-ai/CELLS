import { describe, expect, it } from 'vitest';
import type { Workbook } from '../model/types';
import { evaluateWorkbook } from './evaluate';

/** Values of formulas in a one-sheet book, with some data. */
function calc(cells: Record<string, string>) {
  const wb: Workbook = { id: 'b', name: 'b', updatedAt: '', sheets: [{ id: 's', name: 'Hoja 1', rows: 100, cols: 26, cells: Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }])) }] };
  return evaluateWorkbook(wb).values.s;
}

describe('financial functions (values from Excel’s documentation)', () => {
  it('TASA, NPER, PAGOINT, PAGOPRIN', () => {
    const v = calc({ A1: '=TASA(48;-200;8000)', A2: '=NPER(0,01;-100;-1000;10000;1)', A3: '=PAGOINT(0,1/12;1;36;8000)', A4: '=PAGOPRIN(0,1/12;1;24;2000)', A5: '=PAGO.INT.ENTRE(0,09/12;30*12;125000;13;24;0)' });
    expect(v.A1 as number).toBeCloseTo(0.0077014724, 9);
    expect(v.A2 as number).toBeCloseTo(59.6738657, 6);
    expect(v.A3 as number).toBeCloseTo(-66.6666667, 6);
    expect(v.A4 as number).toBeCloseTo(-75.62, 2);
    expect(v.A5 as number).toBeCloseTo(-11135.23213, 4);
  });

  it('TIR and TIR.NO.PER', () => {
    const v = calc({
      A1: '-70000', A2: '12000', A3: '15000', A4: '18000', A5: '21000', A6: '26000',
      B1: '=TIR(A1:A5)', B2: '=TIR(A1:A6)',
      C1: '-10000', C2: '2750', C3: '4250', C4: '3250', C5: '2750',
      D1: '=FECHA(2008;1;1)', D2: '=FECHA(2008;3;1)', D3: '=FECHA(2008;10;30)', D4: '=FECHA(2009;2;15)', D5: '=FECHA(2009;4;1)',
      E1: '=TIR.NO.PER(C1:C5;D1:D5)', E2: '=TIR({1;2})',
    });
    expect(v.B1 as number).toBeCloseTo(-0.021244848, 8);
    expect(v.B2 as number).toBeCloseTo(0.086630948, 8);
    expect(v.E1 as number).toBeCloseTo(0.373362535, 7);
    expect(v.E2).toEqual({ error: '#NUM!' });
  });

  it('depreciation and rates', () => {
    const v = calc({
      A1: '=SLN(30000;7500;10)', A2: '=SYD(30000;7500;10;1)', A3: '=DB(1000000;100000;6;1;7)', A4: '=DB(1000000;100000;6;2;7)',
      A5: '=DDB(2400;300;10;1)', A6: '=DDB(2400;300;10;2)', A7: '=INT.EFECTIVO(0,0525;4)', A8: '=TASA.NOMINAL(0,053543;4)',
    });
    expect(v.A1).toBe(2250);
    expect(v.A2 as number).toBeCloseTo(4090.909091, 5);
    expect(v.A3 as number).toBeCloseTo(186083.33, 2);
    expect(v.A4 as number).toBeCloseTo(259639.42, 2);
    expect(v.A5).toBe(480);
    expect(v.A6).toBe(384);
    expect(v.A7 as number).toBeCloseTo(0.0535427, 7);
    expect(v.A8 as number).toBeCloseTo(0.0525, 5);
  });
});

describe('data functions', () => {
  it('FILTRAR, ORDENAR and UNICOS spill', () => {
    const v = calc({ A1: '3', A2: '-1', A3: '2', A4: '3', C1: '=FILTRAR(A1:A4;A1:A4>0)', D1: '=ORDENAR(A1:A4)', E1: '=UNICOS(A1:A4)', F1: '=ORDENAR(A1:A4;1;-1)' });
    expect([v.C1, v.C2, v.C3, v.C4 ?? null]).toEqual([3, 2, 3, null]);
    expect([v.D1, v.D2, v.D3, v.D4]).toEqual([-1, 2, 3, 3]);
    expect([v.E1, v.E2, v.E3, v.E4 ?? null]).toEqual([3, -1, 2, null]);
    expect(v.F1).toBe(3);
  });

  it('PRUEBA.T and ESTIMACION.LINEAL', () => {
    const xs = [3, 4, 5, 8, 9, 1, 2, 4, 5], ys = [6, 19, 3, 2, 14, 4, 5, 17, 1];
    const cells: Record<string, string> = { H1: '=PRUEBA.T(A1:A9;B1:B9;2;1)', H2: '=ESTIMACION.LINEAL(D1:D4;C1:C4)' };
    xs.forEach((x, i) => (cells[`A${i + 1}`] = String(x)));
    ys.forEach((y, i) => (cells[`B${i + 1}`] = String(y)));
    [1, 2, 3, 4].forEach((x, i) => ((cells[`C${i + 1}`] = String(x)), (cells[`D${i + 1}`] = String(2 * x + 1))));
    const v = calc(cells);
    expect(v.H1 as number).toBeCloseTo(0.196016, 5);
    expect(v.H2 as number).toBeCloseTo(2, 10);
    expect(v.I2 as number).toBeCloseTo(1, 10);
  });

  it('INTERPOLAR in a table, and INTERPOLAR.DOBLE in a table of two entries', () => {
    const v = calc({
      A1: '0', A2: '10', A3: '20', B1: '1', B2: '3', B3: '4',
      C1: '=INTERPOLAR(15;A1:A3;B1:B3)', C2: '=INTERPOLAR(25;A1:A3;B1:B3)', C3: '=INTERPOLAR(25;A1:A3;B1:B3;VERDADERO)',
      // A table: heights 0, 10 down; exposures 1, 2 across.
      E1: '1', F1: '2', D2: '0', D3: '10', E2: '10', F2: '20', E3: '30', F3: '40',
      G1: '=INTERPOLAR.DOBLE(1,5;5;E1:F1;D2:D3;E2:F3)',
    });
    expect(v.C1).toBe(3.5);
    expect(v.C2).toEqual({ error: '#N/A' });
    expect(v.C3).toBe(4.5);
    expect(v.G1).toBe(25);
  });
});

describe('amortization schedule', () => {
  it('French: equal payments that add up; German: equal principal', () => {
    const v = calc({ A1: '=AMORTIZACION(0,01;12;10000)', H1: '=AMORTIZACION(0,01;4;1000;"alemán")' });
    expect([v.A1, v.B1, v.E1]).toEqual(['Período', 'Cuota', 'Saldo']);
    expect(v.B2 as number).toBeCloseTo(888.4879, 4);
    expect(v.C2 as number).toBeCloseTo(100, 10);
    expect(v.E13).toBe(0);
    // German: 250 of principal each time; the first payment 250 + 10 of interest.
    expect([v.K2, v.I2, v.K5, v.L5]).toEqual([250, 260, 250, 0]);
  });
});


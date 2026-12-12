import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import type { Sheet, Workbook } from '../model/types';
import { constantFormula, freeTarget, guessDates, inflationCells, inflationRange, latestMonth, monthSerial, ymOf, INFLATION_SHEET } from './constantPrices';

describe('moneda constante (the card)', () => {
  it('builds the series sheet and a formula that uses it', () => {
    const series = inflationCells([{ fecha: '2026-01-31', valor: 0.02 }, { fecha: '2026-02-28', valor: 0.03 }, { fecha: '2026-03-31', valor: 0.04 }], 'INDEC', '12/12/2026');
    const inf: Sheet = { id: 'i', name: INFLATION_SHEET, rows: 100, cols: 26, cells: series };
    const range = inflationRange(inf)!;
    expect(range).toEqual({ ref: "'Inflación'!$A$2:$B$4", first: { y: 2026, m: 1 }, last: { y: 2026, m: 3 } });
    const data: Sheet = {
      id: 's', name: 'Hoja 1', rows: 100, cols: 26,
      cells: {
        A1: { raw: 'Fecha' }, B1: { raw: 'Ventas' },
        A2: { raw: String(monthSerial(2026, 1) + 9) }, B2: { raw: '1000' },
        A3: { raw: String(monthSerial(2026, 3)) }, B3: { raw: '1000' },
      },
    };
    const values0 = evaluateWorkbook({ id: 'b', name: 'b', updatedAt: '', sheets: [data] }).values.s;
    const amounts = { r0: 1, r1: 2, c0: 1, c1: 1 };
    const dates = guessDates(values0, amounts)!;
    expect(dates).toEqual({ r0: 1, r1: 2, c0: 0, c1: 0 });
    expect(latestMonth(values0, dates)).toEqual({ y: 2026, m: 3 });
    expect(freeTarget(data, amounts)).toBe('C2');
    const f = constantFormula(amounts, dates, { y: 2026, m: 3 }, range);
    expect(f).toBe("=MONEDA.CONSTANTE(B2:B3;A2:A3;FECHA(2026;3;1);'Inflación'!$A$2:$B$4)");
    const wb: Workbook = { id: 'b', name: 'b', updatedAt: '', sheets: [{ ...data, cells: { ...data.cells, C2: { raw: f } } }, inf] };
    const v = evaluateWorkbook(wb).values.s;
    expect(v.C2 as number).toBeCloseTo(1000 * 1.03 * 1.04, 9);
    expect(v.C3 as number).toBeCloseTo(1000, 9);
    expect(constantFormula(amounts, dates, { y: 2026, m: 3 }, { rate: 0.025 })).toBe('=MONEDA.CONSTANTE(B2:B3;A2:A3;FECHA(2026;3;1);0,025)');
    expect(ymOf(monthSerial(2025, 12))).toEqual({ y: 2025, m: 12 });
  });
});

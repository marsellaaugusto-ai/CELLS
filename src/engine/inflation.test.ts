import { describe, expect, it } from 'vitest';
import type { Workbook } from '../model/types';
import { evaluateWorkbook } from './evaluate';
import { monthOf, priceFactor } from './inflation';

function calc(cells: Record<string, string>) {
  const wb: Workbook = { id: 'b', name: 'b', updatedAt: '', sheets: [{ id: 's', name: 'Hoja 1', rows: 100, cols: 26, cells: Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }])) }] };
  return evaluateWorkbook(wb).values.s;
}

describe('moneda constante', () => {
  it('moves prices month by month', () => {
    const inf = { months: new Map([[100, 0.1], [101, 0.2]]) };
    expect(priceFactor(99, 101, inf)).toBeCloseTo(1.32, 12);
    expect(priceFactor(101, 99, inf)).toBeCloseTo(1 / 1.32, 12);
    expect(() => priceFactor(99, 102, inf)).toThrow();
    expect(monthOf(46023)).toBe(2026 * 12 + 0); // 2026-01-01
  });

  it('MONEDA.CONSTANTE with a fixed rate and with a table', () => {
    const v = calc({
      A1: 'Mes', B1: 'Inflación',
      A2: '=FECHA(2026;1;1)', B2: '0,02',
      A3: '=FECHA(2026;2;1)', B3: '0,03',
      A4: '=FECHA(2026;3;1)', B4: '0,04',
      D1: '=FECHA(2026;1;15)', E1: '1000',
      D2: '=FECHA(2026;2;10)', E2: '1000',
      D3: '=FECHA(2026;3;31)', E3: '1000',
      F1: '=MONEDA.CONSTANTE(E1:E3;D1:D3;FECHA(2026;3;1);A1:B4)',
      G1: '=MONEDA.CONSTANTE(E1;D1;FECHA(2026;3;5);1%)',
      H1: '=INFLACION.ACUMULADA(FECHA(2026;1;1);FECHA(2026;3;1);A2:B4)',
      H2: '=MONEDA.CONSTANTE(E1;D1;FECHA(2026;5;1);A2:B4)',
    });
    expect(v.F1 as number).toBeCloseTo(1000 * 1.03 * 1.04, 9);
    expect(v.F2 as number).toBeCloseTo(1040, 9);
    expect(v.F3 as number).toBeCloseTo(1000, 9);
    expect(v.G1 as number).toBeCloseTo(1000 * 1.01 ** 2, 9);
    expect(v.H1 as number).toBeCloseTo(1.03 * 1.04 - 1, 12);
    expect(v.H2).toEqual({ error: '#N/A' });
  });
});

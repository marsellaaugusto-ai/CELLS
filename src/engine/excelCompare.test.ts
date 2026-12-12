import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from './evaluate';
import { newWorkbook, type Value } from '../model/types';

function calc(cells: Record<string, string>): Record<string, Value> {
  const wb = newWorkbook();
  wb.sheets[0].cells = Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }]));
  return evaluateWorkbook(wb).values[wb.sheets[0].id];
}

describe('comparisons and criteria as in Excel', () => {
  it('an empty cell is "" next to a text, 0 next to a number; texts ignore capitals', () => {
    const v = calc({ A1: '=B1=""', A2: '=B1=0', A3: '=SI(B1="";"vacía";"llena")', A4: '="si"="SI"', A5: '="a"<"B"', A6: '=B1<>""', C1: 'Hola', A7: '=C1=""' });
    expect([v.A1, v.A2, v.A3, v.A4, v.A5, v.A6, v.A7]).toEqual([true, true, 'vacía', true, true, false, false]);
  });

  it('criteria from an empty cell count as 0 instead of failing', () => {
    const v = calc({
      C1: '0', C2: '5', D1: '7', D2: '1', E1: 'SI', E2: 'no',
      A1: '=SUMAR.SI(C1:C2;B9;D1:D2)', A2: '=CONTAR.SI(C1:C2;B9)', A3: '=SUMAR.SI.CONJUNTO(D1:D2;C1:C2;B9)', A4: '=PROMEDIO.SI(C1:C2;B9;D1:D2)', A5: '=SUMAR.SI(E1:E2;"si";D1:D2)',
    });
    expect([v.A1, v.A2, v.A3, v.A4, v.A5]).toEqual([7, 1, 7, 7, 7]);
  });
});

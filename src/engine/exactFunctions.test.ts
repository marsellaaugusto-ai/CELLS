import { expect, it } from 'vitest';
import type { Workbook } from '../model/types';
import { evaluateWorkbook } from './evaluate';
import { exactCalc, HILB } from '../examples/exactCalc';
import { at } from '../examples/draft';

const book = (cells: Record<string, string>): Workbook => ({
  id: 'b', name: 'b', updatedAt: '',
  sheets: [{ id: 's', name: 'H', rows: 60, cols: 20, cells: Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }])) }],
});

it('las funciones exactas en la hoja, encadenadas sin redondear', () => {
  const ev = evaluateWorkbook(book({
    A1: '=EXACTO("1/3 + 1/6")',
    A2: '=EXACTO("x^2 - 2"; "x"; A1)',
    A3: '=SUMA.EXACTA(A1; A2; 0,1)',
    A4: '=DECIMAL.EXACTO(A1)',
    A5: '=DECIMAL.EXACTO("2/3"; 4)',
    A6: '=FACT.EXACTO(25)',
    A7: '=EXACTO.VALOR("1/4")',
    A8: '=PERIODO("1/7")',
    A9: '=EXACTO("1/0")',
    A10: '=EXACTO("2^(1/2)")',
    A11: '=FRACCION.MIXTA("-7/3")',
    A12: '=COMBINAT.EXACTO(60; 30)',
    A13: '=PRODUCTO.EXACTO("2/3"; "3/4"; 4)',
    A14: '=EXACTO(0,1)',
    B1: '2', C1: '1', B2: '1', C2: '3', D1: '1', D2: '2',
    E1: '=RESOLVER.EXACTO(B1:C2; D1:D2)',
    E4: '=MINVERSA.EXACTA(B1:C2)',
    E6: '=MDETERM.EXACTO(B1:C2)',
  }));
  const v = ev.values.s;
  expect(v.A1).toBe('1/2');
  expect(v.A2).toBe('-7/4');
  expect(v.A3).toBe('-23/20');
  expect(v.A4).toBe('0,5');
  expect(v.A5).toBe('0,6667');
  expect(v.A6).toBe('15511210043330985984000000');
  expect(v.A7).toBe(0.25);
  expect(v.A8).toBe(6);
  expect(v.A9).toEqual({ error: '#DIV/0!' });
  expect(v.A10).toEqual({ error: '#VALUE!' });
  expect(v.A11).toBe('-2 1/3');
  expect(v.A12).toBe('118264581564861424'); // past 2^53: text, every digit
  expect(v.A13).toBe(2);
  expect(v.A14).toBe('1/10');
  expect([v.E1, v.E2]).toEqual(['1/5', '3/5']);
  expect([v.E4, v.F4, v.E5, v.F5]).toEqual(['3/5', '-1/5', '-1/5', '2/5']);
  expect(v.E6).toBe(5);
  expect(ev.notes?.get('s!A10')).toMatch(/exponente entero/);
});

it('el ejemplo: Hilbert exacto da enteros, con decimales no', () => {
  const wb = exactCalc();
  const ev = evaluateWorkbook(wb);
  const v = ev.values[wb.sheets[0].id];
  expect(v.B6).toBe(0);
  expect(v.C5).toBe(false);
  expect(v.C6).toBe('3/10');
  expect(v.B16).toBe('1572584048032918633353217/1111984844349868137938112');
  expect(String(v.C16)).toMatch(/^1,414213562373095048801688724/);
  const { n, i0, e0, xi0, d0 } = HILB;
  expect(v[at(19, 2)]).toBe('265252859812191058636308480000000');
  const w = ev.values[wb.sheets[1].id];
  expect(w[at(e0, 3)] as number).toBeGreaterThan(1e-12);
  // The exact inverse: whole numbers, H⁻¹(1,1) = n² (81 for n = 9).
  expect(w[at(xi0, 0)]).toBe(81);
  expect(w[at(i0, 0)]).not.toBe(81);
  expect(w[at(d0, 2)]).toBe('1/1028781784378569697887052962909388800000000');
  // MINVERSA with doubles is off by thousands somewhere.
  expect(w[at(d0 + 1, 5)] as number).toBeGreaterThan(1000);
  expect(w[at(d0 + 4, 0)]).toBe(1);
  expect(w[at(d0 + 4, n - 1)]).toBe(0);
});

import { describe, expect, it } from 'vitest';
import { newWorkbook } from '../model/types';
import { evaluateWorkbook } from './evaluate';
import { complexLabel, complexValue, parseComplex, polarText } from './complex';

function sheet(formula: string, cells: Record<string, string> = {}) {
  const wb = newWorkbook();
  wb.sheets[0].cells = Object.fromEntries(Object.entries({ ...cells, Z1: formula }).map(([k, v]) => [k, { raw: v }]));
  return evaluateWorkbook(wb).values[wb.sheets[0].id];
}
const calc = (formula: string, cells?: Record<string, string>) => sheet(formula, cells).Z1;

describe('reading and writing complex numbers', () => {
  it('reads what Excel writes, and a little more', () => {
    expect(parseComplex('3+2i')).toEqual({ re: 3, im: 2 });
    expect(parseComplex('-i')).toEqual({ re: 0, im: -1 });
    expect(parseComplex('2.5-0.5j')).toEqual({ re: 2.5, im: -0.5 });
    expect(parseComplex(' 1 - 2i ')).toEqual({ re: 1, im: -2 });
    expect(parseComplex('0,5+i')).toEqual({ re: 0.5, im: 1 });
    expect(parseComplex(4)).toEqual({ re: 4, im: 0 });
    expect(parseComplex('1e3i')).toEqual({ re: 0, im: 1000 });
    expect(parseComplex('hola')).toBeNull();
    expect(parseComplex('3+')).toBeNull();
  });
  it('writes without float noise', () => {
    expect(complexValue({ re: -1, im: 1.2e-16 })).toBe(-1);
    expect(complexValue({ re: 0, im: -1 })).toBe('-i');
    expect(polarText({ re: 1, im: 1 })).toBe('1.41421∠45°');
    expect(complexLabel({ re: -1.4415321174362, im: 0.468382177770736 })).toBe('−1,442+0,4684i');
  });
});

describe('complex functions in the sheet', () => {
  it('CCR(a+bi) = a + b', () => {
    expect(calc('=CCR("3+2i")')).toBe(5);
    expect(calc('=CCR("4-7i")')).toBe(-3);
    expect(calc('=CCR(A1)', { A1: '-i' })).toBe(-1);
    expect(calc('=CCR(6)')).toBe(6);
    expect(calc('=CCR("hola")')).toEqual({ error: '#NUM!' });
  });

  it('Excel’s IM family, with Spanish names', () => {
    expect(calc('=COMPLEJO(3;-4)')).toBe('3-4i');
    expect(calc('=IM.ABS("3-4i")')).toBe(5);
    expect(calc('=IM.REAL("3-4i")')).toBe(3);
    expect(calc('=IMAGINARIO("3-4i")')).toBe(-4);
    expect(calc('=GRADOS(IM.ANGULO("1+i"))')).toBeCloseTo(45);
    expect(calc('=IM.CONJUGADA("3-4i")')).toBe('3+4i');
    expect(calc('=IM.PRODUCT("1+i";"1-i")')).toBe(2);
    expect(calc('=IM.SUM(A1:A3)', { A1: '1+i', A2: '2', A3: '-3i' })).toBe('3-2i');
    expect(calc('=IM.DIV("1";"i")')).toBe('-i');
    expect(calc('=IM.DIV("1";0)')).toEqual({ error: '#NUM!' });
    expect(calc('=IM.POT("i";2)')).toBe(-1);
    expect(calc('=IM.RAIZ2(-4)')).toBe('2i');
    expect(calc('=IM.EXP(COMPLEJO(0;PI()))')).toBe(-1);
    expect(calc('=IM.SUSTR("5+2i";"1+i")')).toBe('4+i');
  });

  it('roots spill as a regular polygon; polar forms', () => {
    const v = sheet('=IM.RAICES(1;4)');
    expect([v.Z1, v.Z2, v.Z3, v.Z4]).toEqual([1, 'i', -1, '-i']);
    expect(calc('=IM.POLAR("1+i")')).toBe('1.41421∠45°');
    expect(calc('=COMPLEJO.POLAR(2;90;VERDADERO)')).toBe('2i');
    expect(calc('=IM.RAICES(1;0)')).toEqual({ error: '#NUM!' });
  });
});

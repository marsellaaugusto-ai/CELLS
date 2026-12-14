import { describe, expect, it } from 'vitest';
import { evalExact } from './expr';
import {
  ExactError, add, decimalText, det, fracText, fromNumber, inverse, mixedText, parseRat, periodLength, periodicText, pow, rat, solve, toNumber, type Rat,
} from './rational';

const R = (s: string) => parseRat(s)!;
const hilbert = (n: number): Rat[][] => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => rat(1n, BigInt(i + j + 1))));

describe('racionales exactos', () => {
  it('0,1 + 0,2 es exactamente 3/10', () => {
    expect(fracText(add(R('0,1'), R('0.2')))).toBe('3/10');
    expect(fracText(add(fromNumber(0.1), fromNumber(0.2)))).toBe('3/10');
    expect(fracText(R('-2.5e-3'))).toBe('-1/400');
    expect(fracText(R('6/-1'.replace('-', '')))).toBe('6');
  });

  it('decimales periódicos, mixtos y redondeo', () => {
    expect(periodicText(rat(1n, 6n))).toBe('0,1(6)');
    expect(periodicText(rat(22n, 7n))).toBe('3,(142857)');
    expect(periodicText(rat(-1n, 8n))).toBe('-0,125');
    expect(periodLength(rat(1n, 7n))).toBe(6);
    expect(periodLength(rat(1n, 97n))).toBe(96);
    expect(mixedText(rat(-7n, 3n))).toBe('-2 1/3');
    expect(decimalText(rat(2n, 3n), 5)).toBe('0,66667');
    expect(decimalText(rat(-1n, 3n), 0)).toBe('0');
  });

  it('potencias grandes sin perder cifras', () => {
    const p = pow(rat(2n), rat(200n));
    expect(p.n.toString()).toBe('1606938044258990275541962092341162602522202993782792835301376');
    expect(fracText(pow(rat(2n, 3n), rat(-3n)))).toBe('27/8');
    expect(() => pow(rat(2n), rat(1n, 2n))).toThrow(ExactError);
    expect(toNumber(rat(10n ** 400n + 1n, 10n ** 399n))).toBeCloseTo(10, 12);
  });

  it('la inversa de Hilbert 8×8 da enteros exactos (con doubles se pierde)', () => {
    const inv = inverse(hilbert(8));
    expect(inv.every((row) => row.every((x) => x.d === 1n))).toBe(true);
    expect(fracText(inv[0][0])).toBe('64');
    expect(fracText(inv[7][7])).toBe('176679360'); // checked with Python's fractions
    expect(fracText(det(hilbert(4)))).toBe('1/6048000');
  });

  it('sistemas: única, ninguna o infinitas soluciones', () => {
    const A = [[R('2'), R('1')], [R('1'), R('3')]];
    const x = solve(A, [[R('1')], [R('2')]]);
    expect(x.map((r) => fracText(r[0]))).toEqual(['1/5', '3/5']);
    expect(() => solve([[R('1'), R('1')], [R('2'), R('2')]], [[R('1')], [R('3')]])).toThrow('no tiene solución');
    expect(() => solve([[R('1'), R('1')], [R('2'), R('2')]], [[R('1')], [R('2')]])).toThrow('infinitas');
    expect(() => inverse([[R('1'), R('2')], [R('2'), R('4')]])).toThrow('singular');
  });

  it('la calculadora exacta', () => {
    expect(fracText(evalExact('1/3 + 1/6'))).toBe('1/2');
    expect(fracText(evalExact('0,1+0,2-0,3'))).toBe('0');
    expect(fracText(evalExact('-2^2'))).toBe('-4');
    expect(fracText(evalExact('2^-2 · 3'))).toBe('3/4');
    expect(fracText(evalExact('2x(x+1)', new Map([['x', rat(1n, 3n)]])))).toBe('8/9');
    expect(() => evalExact('1/(1-1)')).toThrow('División por cero');
    expect(() => evalExact('y+1')).toThrow('no tiene valor');
    expect(() => evalExact('(1+2')).toThrow('Falta');
  });

  it('lee los periódicos que escribe y los signos × ÷ ·', () => {
    for (const t of ['1/7', '1/6', '-22/7', '5/12', '1/81']) {
      const a = parseRat(t)!;
      expect(fracText(parseRat(periodicText(a))!)).toBe(fracText(a));
    }
    expect(fracText(parseRat('0,1(6)')!)).toBe('1/6');
    expect(fracText(evalExact('2÷4·3'))).toBe('3/2');
    expect(fracText(evalExact('2×0,(3)'))).toBe('2/3');
  });
});

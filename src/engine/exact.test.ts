import { describe, expect, it } from 'vitest';
import { exactComplexText, exactText, toFraction } from './exact';

describe('exact forms of computed numbers', () => {
  it('fractions, from what the sheet computes', () => {
    expect(exactText(1 / 3)).toBe('1/3');
    expect(exactText(-5 / 4)).toBe('-5/4');
    expect(exactText(0.1 + 0.2)).toBe('3/10');
    expect(exactText(355 / 113)).toBe('355/113');
    expect(toFraction(0.142857142857142)).toEqual([1, 7]);
  });

  it('π, roots, e and quadratic numbers', () => {
    expect(exactText(Math.PI)).toBe('π');
    expect(exactText((3 * Math.PI) / 4)).toBe('3π/4');
    expect(exactText(Math.SQRT2)).toBe('√2');
    expect(exactText(Math.SQRT1_2)).toBe('√2/2');
    expect(exactText(Math.sqrt(12))).toBe('2√3');
    expect(exactText(-Math.sqrt(3) / 2)).toBe('-√3/2');
    expect(exactText(Math.E / 2)).toBe('e/2');
    expect(exactText((1 + Math.sqrt(5)) / 2)).toBe('(1+√5)/2');
    expect(exactText(2 - Math.sqrt(3))).toBe('2-√3');
  });

  it('leaves integers, measured-looking decimals and noise alone', () => {
    expect(exactText(4)).toBeNull();
    expect(exactText(0.1234567)).toBeNull();
    expect(exactText(Math.log(7))).toBeNull();
    expect(exactText(1e-14)).toBeNull();
  });

  it('complex numbers part by part', () => {
    expect(exactComplexText({ re: 0.5, im: Math.sqrt(3) / 2 })).toBe('(1/2)+(√3/2)i');
    expect(exactComplexText({ re: 0, im: -1 / 3 })).toBe('-(1/3)i');
    expect(exactComplexText({ re: 2, im: 3 })).toBeNull();
    expect(exactComplexText({ re: 1.5, im: -5 / 7 })).toBe('(3/2)-(5/7)i');
    expect(exactComplexText({ re: -2 / 3, im: 1 })).toBe('(-2/3)+i');
    expect(exactComplexText({ re: 2, im: -1 / 3 })).toBe('2-(1/3)i');
  });
});

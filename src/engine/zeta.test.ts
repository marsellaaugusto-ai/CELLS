import { describe, expect, it } from 'vitest';
import { abs } from './complex';
import { dirichletL, gamma, hardyZ, hurwitz, kronecker, kroneckerCharacter, zeta } from './zeta';

const r = (v: number) => ({ re: v, im: 0 });

describe('zeta', () => {
  it('matches the known values', () => {
    expect(zeta(r(2)).re).toBeCloseTo(Math.PI ** 2 / 6, 12);
    expect(zeta(r(4)).re).toBeCloseTo(Math.PI ** 4 / 90, 12);
    expect(zeta(r(0)).re).toBeCloseTo(-0.5, 12);
    expect(zeta(r(-1)).re).toBeCloseTo(-1 / 12, 12);
    expect(zeta(r(-3)).re).toBeCloseTo(1 / 120, 12);
    expect(zeta(r(0.5)).re).toBeCloseTo(-1.4603545088095868, 10);
    expect(zeta(r(-2)).re).toBe(0);
  });
  it('vanishes at the first zeros on the critical line', () => {
    for (const t of [14.134725141734693, 21.022039638771555, 25.010857580145688])
      expect(abs(zeta({ re: 0.5, im: t }))).toBeLessThan(1e-9);
    expect(abs(zeta({ re: 0.5, im: 20 }))).toBeGreaterThan(0.1);
  });
  it('has a pole at 1', () => {
    expect(() => zeta(r(1))).toThrow(RangeError);
    expect(zeta(r(1.0001)).re).toBeGreaterThan(9000);
  });
  it('Hurwitz at a = 1/2 is (2^s − 1)·ζ(s)', () => {
    expect(hurwitz(r(3), 0.5).re).toBeCloseTo(7 * zeta(r(3)).re, 10);
  });
});

describe('gamma', () => {
  it('is the factorial on whole numbers, and √π at ½', () => {
    expect(gamma(r(5)).re).toBeCloseTo(24, 9);
    expect(gamma(r(0.5)).re).toBeCloseTo(Math.sqrt(Math.PI), 12);
    expect(gamma(r(-0.5)).re).toBeCloseTo(-2 * Math.sqrt(Math.PI), 10);
    // |Γ(i)|² = π / (sinh π)
    expect(abs(gamma({ re: 0, im: 1 })) ** 2).toBeCloseTo(Math.PI / Math.sinh(Math.PI), 10);
    expect(() => gamma(r(-2))).toThrow(RangeError);
  });
});

describe('Dirichlet L', () => {
  it('the Kronecker symbol', () => {
    expect(kroneckerCharacter(-4)).toEqual([1, 0, -1, 0]);
    expect(kroneckerCharacter(5)).toEqual([1, -1, -1, 1, 0]);
    expect(kronecker(-3, 2)).toBe(-1);
  });
  it("L(1, χ₄) = π/4 (Leibniz) and L(2, χ₄) is Catalan's constant", () => {
    expect(dirichletL(r(1), [1, 0, -1, 0]).re).toBeCloseTo(Math.PI / 4, 8);
    expect(dirichletL(r(2), [1, 0, -1, 0]).re).toBeCloseTo(0.915965594177219, 12);
  });
  it('the principal character mod 1 is ζ', () => {
    expect(dirichletL(r(3), [1]).re).toBeCloseTo(zeta(r(3)).re, 12);
    expect(() => dirichletL(r(1), [1])).toThrow(RangeError);
  });
});

describe('ZETA, L.DIRICHLET and IM.GAMMA in the sheet', () => {
  it('work from formulas', async () => {
    const { newWorkbook } = await import('../model/types');
    const { evaluateWorkbook } = await import('./evaluate');
    const calc = (f: string, cells: Record<string, string> = {}) => {
      const wb = newWorkbook();
      wb.sheets[0].cells = Object.fromEntries(Object.entries({ ...cells, Z1: f }).map(([k, v]) => [k, { raw: v }]));
      return evaluateWorkbook(wb).values[wb.sheets[0].id].Z1;
    };
    expect(calc('=ZETA(2)') as number).toBeCloseTo(Math.PI ** 2 / 6, 12);
    expect(calc('=ZETA(1)')).toEqual({ error: '#DIV/0!' });
    expect(calc('=IM.ABS(ZETA("0,5+14,134725141734693i"))') as number).toBeLessThan(1e-9);
    expect(calc('=L.DIRICHLET(1;-4)') as number).toBeCloseTo(Math.PI / 4, 8);
    expect(calc('=L.DIRICHLET(2;A1:A4)', { A1: '1', A2: '0', A3: '-1', A4: '0' }) as number).toBeCloseTo(0.915965594177219, 12);
    expect(calc('=IM.GAMMA(5)') as number).toBeCloseTo(24, 9);
    expect(typeof calc('=ZETA("2+i")')).toBe('string');
  });
});

describe('Hardy Z', () => {
  it('is real, |ζ(½ + it)| in size, and changes sign at the zeros', () => {
    expect(hardyZ(0)).toBeCloseTo(-1.4603545088095868, 10);
    for (const t of [10, 20, 30]) expect(Math.abs(hardyZ(t))).toBeCloseTo(abs(zeta({ re: 0.5, im: t })), 9);
    expect(Math.sign(hardyZ(14))).not.toBe(Math.sign(hardyZ(14.3)));
  });
});

import { describe, expect, it } from 'vitest';
import { derivativeAt, integrate, limitOf } from './calculus';

describe('derivativeAt', () => {
  it('smooth functions, orders 1 to 4', () => {
    expect(derivativeAt(Math.sin, 1).value).toBeCloseTo(Math.cos(1), 10);
    expect(derivativeAt((x) => x ** 3, 2).value).toBeCloseTo(12, 9);
    expect(derivativeAt((x) => x ** 3, 2, 2).value).toBeCloseTo(12, 7);
    expect(derivativeAt(Math.exp, 0.5, 3).value).toBeCloseTo(Math.exp(0.5), 6);
    expect(derivativeAt(Math.sin, 0.3, 4).value).toBeCloseTo(Math.sin(0.3), 4);
    expect(derivativeAt(Math.exp, 300).value / Math.exp(300)).toBeCloseTo(1, 8);
    expect(derivativeAt((x) => x * x, 0).value).toBe(0);
  });
  it('says why there is no derivative', () => {
    const corner = derivativeAt(Math.abs, 0);
    expect(corner.error).toBe('#NUM!');
    expect(corner.notes[0]).toMatch(/pico.*izquierda es -1.*derecha 1/);
    expect(derivativeAt((x) => (x < 1 ? x : x + 2), 1).notes[0]).toMatch(/salta/);
    const asym = derivativeAt((x) => 1 / x, 0);
    expect(asym.error).toBe('#DIV/0!');
    expect(asym.notes[0]).toMatch(/asíntota/);
    expect(derivativeAt(Math.cbrt, 0).notes[0]).toMatch(/vertical/);
    expect(derivativeAt((x) => Math.sin(x) / x, 0).notes[0]).toMatch(/hueco.*1/);
    const sqrt = derivativeAt(Math.sqrt, 0);
    expect(sqrt.error).toBe('#NUM!');
    const one = derivativeAt((x) => Math.sqrt(x) * x, 0);
    expect(one.value).toBeCloseTo(0, 5);
    expect(one.notes[0]).toMatch(/a la derecha/);
  });
});

describe('integrate', () => {
  it('finite, smooth', () => {
    expect(integrate(Math.sin, 0, Math.PI).value).toBeCloseTo(2, 12);
    expect(integrate((x) => x * x, 0, 3).value).toBeCloseTo(9, 12);
    expect(integrate(Math.cos, 0, 2 * Math.PI).value).toBeCloseTo(0, 12);
    expect(integrate((x) => x, 1, 0).value).toBeCloseTo(-0.5, 12);
  });
  it('infinite limits', () => {
    expect(integrate((x) => Math.exp(-x * x), -Infinity, Infinity).value).toBeCloseTo(Math.sqrt(Math.PI), 9);
    expect(integrate((x) => 1 / (1 + x * x), 0, Infinity).value).toBeCloseTo(Math.PI / 2, 9);
    expect(integrate((x) => Math.exp(x), -Infinity, 0).value).toBeCloseTo(1, 9);
  });
  it('singular ends that converge', () => {
    const r = integrate((x) => 1 / Math.sqrt(x), 0, 1);
    expect(r.value).toBeCloseTo(2, 7);
    expect(integrate(Math.log, 0, 1).value).toBeCloseTo(-1, 7);
  });
  it('divergent', () => {
    const r = integrate((x) => 1 / x, 0, 1);
    expect(r.error).toBe('#NUM!');
    expect(r.notes[0]).toMatch(/diverge.*x = 0/);
    expect(integrate((x) => 1 / x, 1, Infinity).error).toBe('#NUM!');
  });
  it('limits as text', () => {
    expect(limitOf('inf')).toBe(Infinity);
    expect(limitOf('-∞')).toBe(-Infinity);
    expect(limitOf('2,5')).toBe(2.5);
  });
});

import { describe, expect, it } from 'vitest';
import { convergenceRadius, derivative, euler, integral, polarArea, polarSectors, polyAt, riemann, rk4, taylorCauchy, taylorFit } from './calculus';
import { compileComplex } from './complexExpr';

const fz = (src: string) => compileComplex(src, undefined, 'x');

describe('derivatives and integrals', () => {
  it('differentiates', () => {
    expect(derivative(Math.sin, 1)).toBeCloseTo(Math.cos(1), 9);
    expect(derivative((x) => x ** 3, 100)).toBeCloseTo(30000, 4);
  });
  it('integrates', () => {
    expect(integral(Math.sin, 0, Math.PI)).toBeCloseTo(2, 10);
    expect(integral((x) => x * x, 3, 0)).toBeCloseTo(-9, 10);
    expect(integral(Math.sqrt, 0, 1)).toBeCloseTo(2 / 3, 6);
  });
});

describe('Riemann sums', () => {
  const f = (x: number) => x * x;
  it('left and right bracket an increasing function', () => {
    const l = riemann(f, 0, 3, 6, 'left').sum, r = riemann(f, 0, 3, 6, 'right').sum;
    expect(l).toBeLessThan(9);
    expect(r).toBeGreaterThan(9);
    expect(r - l).toBeCloseTo((f(3) - f(0)) * 0.5, 12);
  });
  it('midpoint and trapezoids are of order 2', () => {
    const e = (n: number, rule: 'mid' | 'trap') => Math.abs(riemann(f, 0, 3, n, rule).sum - 9);
    expect(e(10, 'mid') / e(20, 'mid')).toBeCloseTo(4, 6);
    expect(e(10, 'trap') / e(20, 'trap')).toBeCloseTo(4, 6);
    expect(riemann(f, 0, 3, 6, 'trap').pieces[0]).toHaveLength(4);
  });
});

describe('Taylor', () => {
  it('reads exact coefficients with complex numbers', () => {
    const c = taylorCauchy(fz('sen(x)'), Math.sin, 0, 7)!;
    expect(c[1]).toBeCloseTo(1, 12);
    expect(c[3]).toBeCloseTo(-1 / 6, 12);
    expect(c[7]).toBeCloseTo(-1 / 5040, 12);
    expect(c[2]).toBe(0);
    const e = taylorCauchy(fz('e^x'), Math.exp, 1, 4)!;
    expect(e[4]).toBeCloseTo(Math.E / 24, 10);
  });
  it('shrinks the circle around a pole or a branch cut', () => {
    // 1/(1 + x²) has poles at ±i: at a = 0 the circle of radius 1 touches them.
    const c = taylorCauchy(fz('1/(1+x^2)'), (x) => 1 / (1 + x * x), 0, 8)!;
    expect(c[8]).toBeCloseTo(1, 6);
    expect(convergenceRadius(c)).toBeCloseTo(1, 1);
    const l = taylorCauchy(fz('ln(x)'), Math.log, 0.5, 5)!;
    expect(l[1]).toBeCloseTo(2, 8);
    expect(l[5]).toBeCloseTo(2 ** 5 / 5, 5);
  });
  it('knows a series that converges everywhere', () => {
    expect(convergenceRadius(taylorCauchy(fz('cos(x)'), Math.cos, 0, 24)!)).toBe(Infinity);
  });
  it('fits from real values when needed', () => {
    const c = taylorFit((x) => Math.abs(x) + x * x, 2, 3);
    expect(c[0]).toBeCloseTo(6, 6);
    expect(c[1]).toBeCloseTo(5, 5);
    expect(c[2]).toBeCloseTo(1, 4);
    expect(polyAt([1, 2, 3], 1, 2)).toBe(6);
  });
});

describe('differential equations', () => {
  it("Euler's error halves with the step; RK4 is close to exact", () => {
    // y′ = y, y(0) = 1: y(1) = e.
    const F = (_x: number, y: number) => y;
    const err = (h: number) => Math.abs(euler(F, 0, 1, h, 1).at(-1)![1] - Math.E);
    expect(err(0.1) / err(0.05)).toBeGreaterThan(1.9);
    expect(err(0.1) / err(0.05)).toBeLessThan(2.1);
    expect(rk4(F, 0, 1, 1).at(-1)![1]).toBeCloseTo(Math.E, 10);
    expect(euler(F, 1, 1, 0.5, 0).at(-1)![0]).toBe(0);
  });
});

describe('polar areas', () => {
  it('cardioid 1 + cos θ has area 3π/2', () => {
    const r = (t: number) => 1 + Math.cos(t);
    expect(polarArea(r, 0, 2 * Math.PI)).toBeCloseTo((3 * Math.PI) / 2, 9);
    expect(polarSectors(r, 0, 2 * Math.PI, 400).sum).toBeCloseTo((3 * Math.PI) / 2, 4);
  });
});

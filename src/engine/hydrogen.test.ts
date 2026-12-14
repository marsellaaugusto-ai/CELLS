import { describe, expect, it } from 'vitest';
import { energyH, psiH, radialH, realYlm, validQuantum } from './hydrogen';

/** ∫₀^∞ f(r) dr by the trapezoid rule, far enough for these orbitals. */
const integrate = (f: (r: number) => number, top = 80, steps = 40000) => {
  const h = top / steps;
  let s = 0;
  for (let i = 1; i < steps; i++) s += f(i * h);
  return h * (s + (f(0) + f(top)) / 2);
};

describe('hydrogen atom', () => {
  it('R₁₀ = 2e^(−r) and ψ₁₀₀(0) = 1/√π', () => {
    expect(radialH(1, 0, 0)).toBeCloseTo(2, 10);
    expect(radialH(1, 0, 1.3)).toBeCloseTo(2 * Math.exp(-1.3), 10);
    expect(psiH(1, 0, 0, 0, 0, 0)).toBeCloseTo(1 / Math.sqrt(Math.PI), 10);
  });

  it('every radial part is normalized: ∫ R² r² dr = 1', () => {
    for (const [n, l] of [[1, 0], [2, 0], [2, 1], [3, 1], [3, 2], [4, 3]])
      expect(integrate((r) => (radialH(n, l, r) * r) ** 2)).toBeCloseTo(1, 4);
  });

  it('R₂₀ changes sign at r = 2 (its node); R₃₀ has two nodes', () => {
    expect(radialH(2, 0, 1.9) * radialH(2, 0, 2.1)).toBeLessThan(0);
    const signs = [0.5, 3, 10].map((r) => Math.sign(radialH(3, 0, r)));
    expect(signs).toEqual([1, -1, 1]);
  });

  it('real harmonics: p_z along z, p_x along x, p_y along y', () => {
    expect(realYlm(1, 0, 0, 0)).toBeCloseTo(Math.sqrt(3 / (4 * Math.PI)), 10);
    expect(psiH(2, 1, 1, 1, 0, 0)).toBeGreaterThan(0);
    expect(psiH(2, 1, 1, 0, 1, 0)).toBeCloseTo(0, 12);
    expect(psiH(2, 1, -1, 0, 1, 0)).toBeGreaterThan(0);
    expect(psiH(2, 1, 0, 0, 0, -1)).toBeLessThan(0);
  });

  it('quantum numbers out of range give no value; energies −13.6/n² eV', () => {
    expect(validQuantum(2, 2, 0)).toBe(false);
    expect(validQuantum(3, 2, -2)).toBe(true);
    expect(psiH(2, 1, 2, 1, 1, 1)).toBeNaN();
    expect(energyH(2)).toBeCloseTo(-3.4014, 3);
  });
});

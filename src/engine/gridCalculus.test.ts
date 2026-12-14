import { describe, expect, it } from 'vitest';
import { derivData, fornberg, gradient, heatNumber, integrateData, laplacian, noiseNote, partial, smooth } from './gridCalculus';

const close = (a: number[], b: number[], d = 9) => a.forEach((v, i) => expect(v, `#${i}`).toBeCloseTo(b[i], d));

describe('derivatives of data', () => {
  it('Fornberg reproduces the classic stencils', () => {
    close(fornberg(0, [-1, 0, 1], 2)[1], [-0.5, 0, 0.5]);
    close(fornberg(0, [-1, 0, 1], 2)[2], [1, -2, 1]);
    close(fornberg(0, [0, 1, 2], 1)[1], [-1.5, 2, -0.5]);
  });
  it('exact on quadratics, also with uneven x and at the ends', () => {
    const x = [0, 0.3, 1, 1.2, 2, 3.5, 4];
    const y = x.map((t) => 3 * t * t - t + 2);
    close(derivData(y, x, 1), x.map((t) => 6 * t - 1));
    close(derivData(y, x, 2), x.map(() => 6), 7);
  });
  it('sin, evenly spaced: second-order accurate', () => {
    const h = 0.05, x = Array.from({ length: 60 }, (_, i) => i * h);
    const d = derivData(x.map(Math.sin), x, 1);
    d.forEach((v, i) => expect(Math.abs(v - Math.cos(x[i]))).toBeLessThan(2e-3));
    const d3 = derivData(x.map(Math.sin), x, 3);
    d3.forEach((v, i) => expect(Math.abs(v + Math.cos(x[i]))).toBeLessThan(2e-2));
  });
  it('says when the data are noisy', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5);
    const x = Array.from({ length: 100 }, (_, i) => i * 0.01);
    const clean = x.map((t) => Math.sin(3 * t));
    expect(noiseNote(clean, x, 1, derivData(clean, x, 1))).toBeNull();
    const noisy = clean.map((v) => v + 0.02 * rnd());
    expect(noiseNote(noisy, x, 1, derivData(noisy, x, 1))).toMatch(/ruido.*SUAVIZAR/);
    const s = smooth(noisy, x, 15, 2);
    expect(Math.max(...s.map((v, i) => Math.abs(v - clean[i])))).toBeLessThan(0.012);
  });
  it('rejects repeated x', () => {
    expect(() => derivData([1, 2, 3], [0, 1, 1])).toThrow(/iguales/);
  });
});

describe('blocks', () => {
  // u = x²y + y³, x across columns (dx = 0,5), y down rows (dy = 0,25).
  const dx = 0.5, dy = 0.25;
  const block = Array.from({ length: 6 }, (_, i) => Array.from({ length: 7 }, (_, j) => (j * dx) ** 2 * (i * dy) + (i * dy) ** 3));
  it('partial derivatives', () => {
    const ux = partial(block, 'x', 1, dx, dy);
    const uyy = partial(block, 'y', 2, dx, dy);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 7; j++) {
      expect(ux[i][j]).toBeCloseTo(2 * (j * dx) * (i * dy), 9);
      expect(uyy[i][j]).toBeCloseTo(6 * (i * dy), 7);
    }
    const lap = laplacian(block, dx, dy);
    expect(lap[2][3]).toBeCloseTo(2 * 2 * dy + 6 * 2 * dy, 7);
  });
  it('gradient', () => {
    const plane = [[0, 1, 2], [0, 1, 2]];
    expect(gradient(plane)[0][1]).toBeCloseTo(1, 12);
    expect(gradient(plane, 1, 1, 'angulo')[0][1]).toBeCloseTo(0, 12);
  });
});

describe('integrals and FTCS', () => {
  it('trapezoids', () => {
    expect(integrateData([0, 1, 2], [0, 1, 2])[0]).toBeCloseTo(2, 12);
    close(integrateData([1, 1, 1], null, true), [0, 1, 2]);
  });
  it('stability of the heat scheme', () => {
    expect(heatNumber(1, 0.004, 0.1).r).toBeCloseTo(0.4, 12);
    expect(heatNumber(1, 0.004, 0.1).note).toBeNull();
    expect(heatNumber(1, 0.006, 0.1).note).toMatch(/Inestable.*0,005/);
  });
});

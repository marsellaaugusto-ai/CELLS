import { describe, expect, it } from 'vitest';
import { smallestStretch, transform2 } from './transform';

describe('what a 2×2 matrix does', () => {
  it('names the usual maps', () => {
    expect(transform2([[0, -1], [1, 0]]).what).toMatch(/^Rotación de 90°/);
    expect(transform2([[1, 0], [0, -1]]).what).toMatch(/^Reflexión respecto de la recta que forma 0°/);
    expect(transform2([[1, 1], [0, 1]]).what).toMatch(/^Cizalla/);
    expect(transform2([[2, 0], [0, 3]]).what).toBe('Escala: multiplica x por 2 e y por 3.');
    expect(transform2([[2, 0], [0, 2]]).what).toBe('Homotecia: agranda todo 2 veces.');
    expect(transform2([[1, 2], [2, 4]]).what).toMatch(/^Aplasta el plano/);
    expect(transform2([[2, 1], [1, 2]]).what).toMatch(/perpendiculares/);
    expect(transform2([[1, -1], [1, 1]]).what).toMatch(/^Gira 45° y escala por 1,4142/);
    expect(transform2([[0, 1], [1, 0]]).what).toMatch(/^Reflexión respecto de la recta que forma 45°/);
  });

  it('eigenvalues and eigenvectors', () => {
    const t = transform2([[2, 1], [1, 2]]);
    expect(t.eigen.map((e) => e.value)).toEqual([3, 1]);
    const [x, y] = t.eigen[0].vector;
    expect(Math.abs(x)).toBeCloseTo(Math.SQRT1_2);
    expect(x * y).toBeGreaterThan(0);
    expect(transform2([[0, -1], [1, 0]]).complex).toEqual({ re: 0, im: 1 });
    expect(transform2([[1, 1], [0, 1]]).eigen).toEqual([{ value: 1, vector: [1, 0] }]);
    expect(smallestStretch([[2, 0], [0, 3]])).toBeCloseTo(2);
    expect(smallestStretch([[1, 2], [2, 4]])).toBeCloseTo(0);
  });
});

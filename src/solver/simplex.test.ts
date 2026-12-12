import { describe, expect, it } from 'vitest';
import { integerSimplex, simplex } from './simplex';

describe('simplex', () => {
  it('solves the classic production mix', () => {
    // max 3x + 5y; x ≤ 4; 2y ≤ 12; 3x + 2y ≤ 18 → (2, 6), 36
    const r = simplex([3, 5], [{ a: [1, 0], op: '<=', b: 4 }, { a: [0, 2], op: '<=', b: 12 }, { a: [3, 2], op: '<=', b: 18 }]);
    expect(r.status).toBe('optimal');
    expect(r.x[0]).toBeCloseTo(2, 9);
    expect(r.x[1]).toBeCloseTo(6, 9);
    expect(r.value).toBeCloseTo(36, 9);
  });

  it('handles ≥ and = rows (phase 1), infeasible and unbounded problems', () => {
    // min 2x + 3y (max −…) with x + y ≥ 10, x − y = 2 → x = 6, y = 4, 24
    const r = simplex([-2, -3], [{ a: [1, 1], op: '>=', b: 10 }, { a: [1, -1], op: '=', b: 2 }]);
    expect(r.status).toBe('optimal');
    expect(r.x[0]).toBeCloseTo(6, 9);
    expect(-r.value).toBeCloseTo(24, 9);
    expect(simplex([1, 1], [{ a: [1, 1], op: '<=', b: 1 }, { a: [1, 1], op: '>=', b: 2 }]).status).toBe('infeasible');
    expect(simplex([1, 0], [{ a: [0, 1], op: '<=', b: 1 }]).status).toBe('unbounded');
    // A negative right-hand side, and a degenerate (redundant) equality.
    const d = simplex([1, 1], [{ a: [-1, -1], op: '>=', b: -5 }, { a: [1, 1], op: '=', b: 5 }, { a: [2, 2], op: '=', b: 10 }]);
    expect(d.status).toBe('optimal');
    expect(d.value).toBeCloseTo(5, 9);
  });

  it('finds whole-number answers by branch and bound', () => {
    // A knapsack: values 10, 13, 7, 8; weights 3, 4, 2, 3; capacity 7; each item 0 or 1.
    const values = [10, 13, 7, 8], weights = [3, 4, 2, 3];
    const rows = [{ a: weights, op: '<=' as const, b: 7 }, ...values.map((_, j) => ({ a: values.map((__, k) => (k === j ? 1 : 0)), op: '<=' as const, b: 1 }))];
    const r = integerSimplex(values, rows, values.map(() => true));
    expect(r.status).toBe('optimal');
    // Brute force over the 16 choices.
    let best = 0;
    for (let m = 0; m < 16; m++) {
      const pick = [0, 1, 2, 3].filter((j) => m & (1 << j));
      if (pick.reduce((s, j) => s + weights[j], 0) <= 7) best = Math.max(best, pick.reduce((s, j) => s + values[j], 0));
    }
    expect(r.value).toBeCloseTo(best, 9);
    expect(r.x.every((v) => v === 0 || v === 1)).toBe(true);
  });
});

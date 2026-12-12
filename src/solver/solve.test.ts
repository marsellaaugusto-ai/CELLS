import { describe, expect, it } from 'vitest';
import { solveNow } from './solve';
import type { Problem } from './problem';

const base = (p: Partial<Problem> & Pick<Problem, 'x0' | 'evaluate' | 'ops' | 'sense'>): Problem => ({
  integer: p.x0.map(() => false),
  binary: p.x0.map(() => false),
  nonNegative: true,
  ...p,
});

describe('solve', () => {
  it('finds the best production mix exactly when the model is linear', () => {
    // Profit 3x + 5y; x ≤ 4; 2y ≤ 12; 3x + 2y ≤ 18 → x = 2, y = 6, profit 36.
    const r = solveNow(
      base({
        x0: [0, 0],
        sense: 'max',
        ops: ['<=', '<=', '<='],
        evaluate: ([x, y]) => ({ obj: 3 * x + 5 * y, g: [x - 4, 2 * y - 12, 3 * x + 2 * y - 18] }),
      }),
    );
    expect(r.method).toBe('linear');
    expect(r.status).toBe('optimal');
    expect(r.x).toEqual([2, 6]);
    expect(r.obj).toBe(36);
  });

  it('minimizes, reaches a value, and keeps cells whole', () => {
    // Diet: cost 2a + 3b with a + 2b ≥ 7, 3a + b ≥ 6.
    const diet = base({ x0: [5, 5], sense: 'min', ops: ['>=', '>='], evaluate: ([a, b]) => ({ obj: 2 * a + 3 * b, g: [a + 2 * b - 7, 3 * a + b - 6] }) });
    const r = solveNow(diet);
    expect(r.obj).toBeCloseTo(11, 9);
    expect(solveNow({ ...diet, integer: [true, true] }).x.every(Number.isInteger)).toBe(true);
    const v = solveNow(base({ x0: [1], sense: 'value', target: 50, ops: [], evaluate: ([a]) => ({ obj: 4 * a + 2, g: [] }) }));
    expect(v.x[0]).toBe(12);
  });

  it('lets cells go negative when asked and says when nothing fits', () => {
    const r = solveNow(base({ x0: [0], sense: 'min', nonNegative: false, ops: ['>='], evaluate: ([a]) => ({ obj: a, g: [a + 5] }) }));
    expect(r.x[0]).toBe(-5);
    const none = solveNow(base({ x0: [0], sense: 'max', ops: ['<=', '>='], evaluate: ([a]) => ({ obj: a, g: [a - 1, a - 2] }) }));
    expect(none.status).toBe('infeasible');
  });

  it('searches numerically when the model is not linear', () => {
    // The box with the most volume from a 30 × 30 sheet: cut x from each corner → x = 5, V = 2000.
    const r = solveNow(base({ x0: [1], sense: 'max', ops: ['<='], evaluate: ([x]) => ({ obj: x * (30 - 2 * x) ** 2, g: [x - 15] }) }));
    expect(r.method).toBe('nonlinear');
    expect(r.status).toBe('local');
    expect(r.x[0]).toBeCloseTo(5, 3);
    // The point on the circle x² + y² = 25 closest to (6, 8): (3, 4).
    const c = solveNow(
      base({ x0: [1, 1], sense: 'min', ops: ['='], evaluate: ([x, y]) => ({ obj: (x - 6) ** 2 + (y - 8) ** 2, g: [x * x + y * y - 25] }) }),
    );
    expect(c.x[0]).toBeCloseTo(3, 2);
    expect(c.x[1]).toBeCloseTo(4, 2);
  });

  it('gives up cleanly when the book returns errors', () => {
    expect(solveNow(base({ x0: [1], sense: 'max', ops: [], evaluate: () => null })).status).toBe('error');
  });
});

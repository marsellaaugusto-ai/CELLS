import { describe, expect, it } from 'vitest';
import { cholesky, gramSchmidt, leastSquares, lu, polyFit, qr, svd } from './decompositions';
import { gaussSteps, gaussTable, fraction } from './gaussSteps';
import { angle, cross, dot, orbit, project, steadyState } from './vectors';
import { multiply, rref, type Matrix } from './linalg';
import { newWorkbook } from '../model/types';
import { evaluateWorkbook } from './evaluate';

const T = (a: Matrix): Matrix => a[0].map((_, j) => a.map((r) => r[j]));
const close = (a: Matrix, b: Matrix, digits = 9) => a.forEach((r, i) => r.forEach((x, j) => expect(x).toBeCloseTo(b[i][j], digits)));
const isIdentity = (a: Matrix) => close(a, a.map((r, i) => r.map((_, j) => (i === j ? 1 : 0))));

const A = [
  [2, 1, 1],
  [4, -6, 0],
  [-2, 7, 2],
];

describe('LU', () => {
  it('P·A = L·U, with L unit lower triangular and U upper triangular', () => {
    const { P, L, U, swaps } = lu(A);
    expect(swaps).toBe(0);
    expect(L).toEqual([[1, 0, 0], [2, 1, 0], [-1, -1, 1]]);
    expect(U).toEqual([[2, 1, 1], [0, -8, -2], [0, 0, 1]]);
    close(multiply(P, A), multiply(L, U));
  });

  it('swaps rows only when a pivot is 0', () => {
    const B = [[0, 1], [2, 3]];
    const { P, L, U, swaps } = lu(B);
    expect(swaps).toBe(1);
    expect(P).toEqual([[0, 1], [1, 0]]);
    close(multiply(P, B), multiply(L, U));
  });
});

describe('QR, Cholesky, Gram–Schmidt', () => {
  it('A = Q·R, Qᵀ·Q = I, R upper triangular with a non-negative diagonal', () => {
    const M = [[1, 1], [1, 0], [0, 1]];
    const { Q, R } = qr(M);
    expect(Q.length).toBe(3);
    expect(R.length).toBe(2);
    isIdentity(multiply(T(Q), Q));
    close(multiply(Q, R), M);
    expect(R[1][0]).toBe(0);
    expect(R[0][0]).toBeGreaterThan(0);
    expect(R[1][1]).toBeGreaterThan(0);
    // Q's columns are what Gram–Schmidt gives.
    close(Q, gramSchmidt(M));
  });

  it('Gram–Schmidt turns a dependent column into 0, and can leave the lengths', () => {
    const g = gramSchmidt([[1, 2, 1], [0, 0, 1]]);
    expect(g.map((r) => r[1])).toEqual([0, 0]);
    expect(gramSchmidt([[3, 1], [0, 2]], false)).toEqual([[3, 0], [0, 2]]);
  });

  it('Cholesky: L·Lᵀ = A, and #NUM! when A is not positive definite', () => {
    const S = [[4, 2, 2], [2, 5, 3], [2, 3, 6]];
    const L = cholesky(S);
    close(multiply(L, T(L)), S);
    expect(L[0][1]).toBe(0);
    expect(() => cholesky([[1, 2], [2, 1]])).toThrow('definida positiva');
  });
});

describe('SVD', () => {
  it('A = U·Σ·Vᵀ with the singular values largest first', () => {
    const M = [[3, 0], [4, 5]];
    const { U, s, V } = svd(M);
    expect(s[0]).toBeCloseTo(Math.sqrt(45));
    expect(s[1]).toBeCloseTo(Math.sqrt(5));
    const S = s.map((x, i) => s.map((_, j) => (i === j ? x : 0)));
    close(multiply(multiply(U, S), T(V)), M);
    isIdentity(multiply(T(U), U));
    isIdentity(multiply(T(V), V));
  });

  it('works for wide and rank-deficient matrices', () => {
    const W = [[1, 2, 3], [2, 4, 6]];
    const { U, s, V } = svd(W);
    expect(s).toHaveLength(2);
    expect(s[1]).toBe(0);
    expect(U.length).toBe(2);
    expect(V.length).toBe(3);
    const S = s.map((x, i) => s.map((_, j) => (i === j ? x : 0)));
    close(multiply(multiply(U, S), T(V)), W);
    isIdentity(multiply(T(U), U));
  });
});

describe('least squares', () => {
  it('fits a line through points that are not on one', () => {
    // y ≈ c₀ + c₁x through (0,1), (1,3), (2,4), (3,4): c₁ = 1, c₀ = 1.5.
    const c = polyFit([0, 1, 2, 3], [1, 3, 4, 4], 1);
    expect(c[0]).toBeCloseTo(1.5);
    expect(c[1]).toBeCloseTo(1);
  });

  it('is the exact solution when A is square and invertible; #NUM! with dependent columns', () => {
    const x = leastSquares([[2, 1], [1, 3]], [3, 5]);
    expect(x[0]).toBeCloseTo(0.8, 12);
    expect(x[1]).toBeCloseTo(1.4, 12);
    expect(() => leastSquares([[1, 2], [2, 4], [3, 6]], [1, 2, 3])).toThrow('independientes');
  });
});

describe('Gauss step by step', () => {
  it('labels each row operation as a course writes it', () => {
    const steps = gaussSteps([[1, 2, 3], [3, 4, 5], [2, 1, 0]]);
    expect(steps.map((s) => s.op)).toEqual(['F₂ ← F₂ − 3·F₁', 'F₃ ← F₃ − 2·F₁', 'F₃ ← F₃ − (3/2)·F₂']);
    expect(steps.at(-1)!.m).toEqual([[1, 2, 3], [0, -2, -4], [0, 0, 0]]);
  });

  it('swaps only when the pivot is 0, adds with negative multipliers, and goes on to the RREF', () => {
    const M = [[0, 2, 4], [1, -1, 1]];
    const steps = gaussSteps(M, true);
    expect(steps[0].op).toBe('F₁ ↔ F₂');
    expect(steps.map((s) => s.op)).toContain('F₂ ← (1/2)·F₂');
    expect(steps.at(-1)!.m).toEqual(rref(M).r);
    expect(gaussSteps([[1, 1], [-2, 0]])[0].op).toBe('F₂ ← F₂ + 2·F₁');
    expect(gaussSteps([[-1, 2]], true)[0].op).toBe('F₁ ← −F₁');
    expect(gaussSteps([[-2, 2]], true)[0].op).toBe('F₁ ← −(1/2)·F₁');
  });

  it('lays the steps out for the sheet', () => {
    const t = gaussTable([[1, 2], [3, 4]]);
    expect(t).toEqual([
      ['Matriz inicial', 1, 2],
      ['', 3, 4],
      ['', '', ''],
      ['F₂ ← F₂ − 3·F₁', 1, 2],
      ['', 0, -2],
    ]);
    expect(fraction(-0.75)).toBe('-3/4');
  });
});

describe('vectors and Aᵏx', () => {
  it('dot, cross, angle, projection', () => {
    expect(dot([1, 2, 3], [4, 5, 6])).toBe(32);
    expect(cross([1, 0, 0], [0, 1, 0])).toEqual([0, 0, 1]);
    expect(angle([1, 0], [0, 2])).toBeCloseTo(Math.PI / 2);
    expect(project([2, 3], [[1], [0]])).toEqual([2, 0]);
    // Onto the plane z = 0, spanned by two columns.
    expect(project([1, 2, 3], [[1, 0], [0, 1], [0, 0]])).toEqual([1, 2, 0]);
  });

  it('iterates a Markov chain to its steady state', () => {
    const P = [[0.9, 0.5], [0.1, 0.5]];
    const xs = orbit(P, [1, 0], 60);
    expect(xs).toHaveLength(61);
    const s = steadyState(P);
    expect(s[0]).toBeCloseTo(5 / 6);
    expect(xs[60][0]).toBeCloseTo(5 / 6);
  });
});

describe('in the sheet', () => {
  function sheet(formula: string, cells: Record<string, string>) {
    const wb = newWorkbook();
    wb.sheets[0].cells = Object.fromEntries(Object.entries({ ...cells, Z1: formula }).map(([k, v]) => [k, { raw: v }]));
    return evaluateWorkbook(wb).values[wb.sheets[0].id];
  }
  const M = { A1: '2', B1: '1', A2: '4', B2: '-6' };

  it('the decompositions spill, and pick their factor by letter', () => {
    const l = sheet('=LU(A1:B2)', M);
    expect([l.Z1, l.AA1, l.Z2, l.AA2]).toEqual([1, 0, 2, 1]);
    const u = sheet('=LU(A1:B2;"U")', M);
    expect([u.Z2, u.AA2]).toEqual([0, -8]);
    expect(sheet('=VALORES.SINGULARES(A1:B2)', { A1: '3', B1: '0', A2: '4', B2: '5' }).Z1).toBeCloseTo(Math.sqrt(45));
    expect(sheet('=QR(A1:B2;"X")', M).Z1).toEqual({ error: '#VALUE!' });
    expect(sheet('=CHOLESKY(A1:B2)', M).Z1).toEqual({ error: '#NUM!' });
  });

  it('Gauss step by step: the table, one step and its operation', () => {
    const t = sheet('=GAUSS.PASOS(A1:B2)', M);
    expect([t.Z1, t.Z4, t.AB5]).toEqual(['Matriz inicial', 'F₂ ← F₂ − 2·F₁', -8]);
    expect(sheet('=GAUSS.OPERACIÓN(A1:B2;1)', M).Z1).toBe('F₂ ← F₂ − 2·F₁');
    const one = sheet('=GAUSS.PASO(A1:B2;1)', M);
    expect([one.Z2, one.AA2]).toEqual([0, -8]);
  });

  it('vectors keep their shape; ITERAR.MATRIZ gives one row per step', () => {
    const v = { A1: '1', A2: '0', A3: '0', B1: '0', B2: '1', B3: '0' };
    const c = sheet('=PRODUCTO.VECTORIAL(A1:A3;B1:B3)', v);
    expect([c.Z1, c.Z2, c.Z3]).toEqual([0, 0, 1]);
    expect(sheet('=PRODUCTO.ESCALAR(A1:A3;B1:B3)', v).Z1).toBe(0);
    const it3 = sheet('=ITERAR.MATRIZ(A1:B2;D1:D2;3)', { A1: '2', B1: '0', A2: '0', B2: '1', D1: '1', D2: '1' });
    expect([it3.Z4, it3.AA4]).toEqual([8, 1]);
    expect(sheet('=ESTADO.ESTACIONARIO(A1:B2)', { A1: '0.9', B1: '0.5', A2: '0.1', B2: '0.5' }).Z1).toBeCloseTo(5 / 6);
  });
});

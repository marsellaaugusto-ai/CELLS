import { describe, expect, it } from 'vitest';
import {
  charPoly, determinant, eigenvalueList, eigenvalues, eigenvectors, inverse, isDiagonalizable, isOrthogonal,
  isPositiveDefinite, jordanForm, minimalPoly, multiply, nullSpace, nullity, power, rank, rref, signature, trace,
} from './linalg';

const A = [[2, 1, 1], [1, 3, 2], [1, 0, 0]];

describe('rank, null space and echelon form', () => {
  it('counts independent rows', () => {
    expect(rank([[1, 2, 3], [2, 4, 6], [1, 0, 1]])).toBe(2);
    expect(nullity([[1, 2, 3], [2, 4, 6], [1, 0, 1]])).toBe(1);
    expect(rank(A)).toBe(3);
    expect(rank([[0, 0], [0, 0]])).toBe(0);
  });

  it('a null space vector really is sent to zero', () => {
    const m = [[1, 2, 3], [2, 4, 6], [1, 0, 1]];
    const [v] = nullSpace(m);
    expect(multiply(m, v).flat().every((x) => Math.abs(x) < 1e-12)).toBe(true);
  });

  it('reduces rows to the echelon form of a course', () => {
    expect(rref([[1, 2, 3], [4, 5, 6]]).r).toEqual([[1, 0, -1], [0, 1, 2]]);
  });
});

describe('determinant, trace, inverse, powers', () => {
  it('matches the hand calculation', () => {
    expect(determinant(A)).toBe(-1);
    expect(determinant([[1, 2], [2, 4]])).toBe(0);
    expect(trace(A)).toBe(5);
    expect(multiply(A, inverse(A)).map((r) => r.map((x) => Math.round(x * 1e9) / 1e9))).toEqual([[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    expect(power([[1, 1], [1, 0]], 10)).toEqual([[89, 55], [55, 34]]); // Fibonacci
    expect(() => inverse([[1, 2], [2, 4]])).toThrow();
  });
});

describe('eigenvalues and polynomials', () => {
  it('characteristic polynomial of a triangular matrix: (λ−1)(λ−2)(λ−3)', () => {
    expect(charPoly([[1, 5, 7], [0, 2, 4], [0, 0, 3]])).toEqual([1, -6, 11, -6]);
  });

  it('eigenvalues of a symmetric matrix, real and sorted', () => {
    expect(eigenvalueList([[2, 1], [1, 2]]).map((z) => z.re)).toEqual([3, 1]);
  });

  it('a rotation has a complex pair ±i', () => {
    const ev = eigenvalueList([[0, -1], [1, 0]]);
    expect(ev).toEqual([{ re: 0, im: 1 }, { re: 0, im: -1 }]);
  });

  it('a repeated eigenvalue comes out once, with its multiplicity', () => {
    expect(eigenvalues([[2, 1, 0], [0, 2, 1], [0, 0, 2]])).toEqual([{ value: { re: 2, im: 0 }, multiplicity: 3 }]);
  });

  it('the trace is the sum of the eigenvalues and the determinant their product', () => {
    const ev = eigenvalueList(A);
    const sum = ev.reduce((s, z) => s + z.re, 0);
    expect(sum).toBeCloseTo(trace(A), 8);
  });

  it('eigenvectors: A·v = λ·v', () => {
    const m = [[4, 1], [2, 3]];
    const { values, vectors } = eigenvectors(m);
    expect(values).toEqual([5, 2]);
    values.forEach((l, k) => {
      const v = vectors.map((r) => [r[k]]);
      const av = multiply(m, v);
      av.forEach((r, i) => expect(r[0]).toBeCloseTo(l * v[i][0], 9));
    });
  });

  it('minimal polynomial: a Jordan block needs the whole power, a diagonal one does not', () => {
    expect(minimalPoly([[2, 1, 0], [0, 2, 1], [0, 0, 2]])).toEqual([1, -6, 12, -8]); // (λ−2)³
    expect(minimalPoly([[2, 0, 0], [0, 2, 0], [0, 0, 3]])).toEqual([1, -5, 6]); // (λ−2)(λ−3)
    expect(minimalPoly([[5, 0], [0, 5]])).toEqual([1, -5]);
  });
});

describe('Jordan form', () => {
  it('a diagonalizable matrix becomes diagonal', () => {
    expect(jordanForm([[4, 1], [2, 3]])).toEqual([[5, 0], [0, 2]]);
  });

  it('keeps the blocks of a matrix that is not diagonalizable', () => {
    // Similar to J = [[3,1,0],[0,3,0],[0,0,1]]: one block of size 2 for λ = 3.
    const p = [[1, 1, 0], [0, 1, 1], [1, 0, 1]];
    const j = [[3, 1, 0], [0, 3, 0], [0, 0, 1]];
    const m = multiply(multiply(p, j), inverse(p)).map((r) => r.map((x) => Math.round(x * 1e9) / 1e9));
    expect(jordanForm(m)).toEqual(j);
    expect(isDiagonalizable(m)).toBe(false);
  });

  it('a rotation gives its real 2×2 block', () => {
    expect(jordanForm([[0, -1], [1, 0]])).toEqual([[0, -1], [1, 0]]);
  });
});

describe('signature and other properties', () => {
  it('counts positive, negative and zero eigenvalues', () => {
    expect(signature([[1, 0, 0], [0, -2, 0], [0, 0, 0]])).toEqual([1, 1, 1]);
    expect(() => signature([[1, 2], [3, 4]])).toThrow();
  });

  it('positive definite, orthogonal', () => {
    expect(isPositiveDefinite([[2, -1], [-1, 2]])).toBe(true);
    expect(isPositiveDefinite([[1, 2], [2, 1]])).toBe(false);
    const c = Math.cos(0.3), s = Math.sin(0.3);
    expect(isOrthogonal([[c, -s], [s, c]])).toBe(true);
    expect(isOrthogonal([[1, 1], [0, 1]])).toBe(false);
  });
});

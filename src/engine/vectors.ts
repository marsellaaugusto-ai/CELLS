// Vectors and the dynamics xₖ₊₁ = A·xₖ: dot and cross products, angles, projections (onto a
// vector or onto the column space of a matrix), the iterates Aᵏx of a Markov chain or a Leslie
// population, and a Markov chain's steady state.
// Vectors are read from a row or a column; the sheet functions give results the same shape.

import { leastSquares } from './decompositions';
import { LinalgError, multiply, nullSpace, tidy, type Matrix } from './linalg';

export const dot = (u: number[], v: number[]) => {
  if (u.length !== v.length) throw new LinalgError('#VALUE!', 'Los vectores tienen que tener el mismo largo');
  return u.reduce((s, x, i) => s + x * v[i], 0);
};
export const norm = (u: number[]) => Math.sqrt(dot(u, u));

/** u × v, for vectors of 3 components (2 are read as (x, y, 0)). */
export function cross(u: number[], v: number[]): number[] {
  const three = (w: number[]) => (w.length === 2 ? [...w, 0] : w);
  const [a, b] = [three(u), three(v)];
  if (a.length !== 3 || b.length !== 3) throw new LinalgError('#VALUE!', 'El producto vectorial es entre vectores de 3 componentes');
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]].map((x) => tidy(x));
}

/** The angle between u and v, in radians (0 to π). */
export function angle(u: number[], v: number[]): number {
  const d = norm(u) * norm(v);
  if (d === 0) throw new LinalgError('#NUM!', 'Un vector nulo no tiene dirección');
  return Math.acos(Math.max(-1, Math.min(1, dot(u, v) / d)));
}

/**
 * The projection of b onto a vector a: (a·b / a·a)·a. Onto a matrix of several columns, onto the
 * space they span: A·x̂, x̂ from least squares.
 */
export function project(b: number[], onto: Matrix): number[] {
  const cols = onto[0].length;
  if (cols === 1 || onto.length === 1) {
    const a = cols === 1 ? onto.map((r) => r[0]) : onto[0];
    const aa = dot(a, a);
    if (aa === 0) throw new LinalgError('#NUM!', 'No se puede proyectar sobre el vector nulo');
    const k = dot(a, b) / aa;
    return a.map((x) => tidy(k * x));
  }
  if (onto.length !== b.length) throw new LinalgError('#VALUE!', 'b tiene que tener un número por fila de A');
  const x = leastSquares(onto, b);
  return onto.map((r) => tidy(r.reduce((s, v, j) => s + v * x[j], 0)));
}

/** x₀, x₁ = A·x₀, …, xₖ = Aᵏ·x₀: one vector per step. */
export function orbit(a: Matrix, x: number[], steps: number): number[][] {
  if (a.length !== a[0].length) throw new LinalgError('#VALUE!', 'La matriz tiene que ser cuadrada');
  if (x.length !== a.length) throw new LinalgError('#VALUE!', 'x tiene que tener tantas componentes como filas tiene A');
  if (!Number.isInteger(steps) || steps < 0 || steps > 2000) throw new LinalgError('#VALUE!', 'Los pasos van de 0 a 2000');
  const out = [x];
  for (let k = 0; k < steps; k++) out.push(multiply(a, out[k].map((v) => [v])).map((r) => r[0]));
  return out;
}

/**
 * The steady state of a Markov chain whose columns add up to 1 (xₖ₊₁ = P·xₖ): the eigenvector of
 * eigenvalue 1, scaled to add up to 1. #NUM! when P has no such vector.
 */
export function steadyState(p: Matrix): number[] {
  const n = p.length;
  if (n !== p[0].length) throw new LinalgError('#VALUE!', 'La matriz tiene que ser cuadrada');
  const shifted = p.map((r, i) => r.map((x, j) => (i === j ? x - 1 : x)));
  const basis = nullSpace(shifted, 1e-9);
  if (!basis.length) throw new LinalgError('#NUM!', 'La matriz no tiene autovalor 1: no es de Markov');
  const v = basis[0].map((r) => r[0]);
  const s = v.reduce((t, x) => t + x, 0);
  if (Math.abs(s) < 1e-12) throw new LinalgError('#NUM!', 'El autovector de 1 suma 0: no hay estado estacionario');
  return v.map((x) => tidy(x / s));
}

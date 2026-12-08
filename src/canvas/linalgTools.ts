// The canvas's linear algebra tools, described as data like the calculus ones (calcTools.ts):
// projections and Gram–Schmidt, least squares, the SVD of a 2×2 matrix as three moves, and the
// dynamics xₖ₊₁ = A·xₖ. Their parameters are numbers or cells, and ranges for matrices and data.

import type { CalcTool } from './calcTools';

export type LinalgKind = 'projection' | 'leastSquares' | 'svd' | 'dynamics' | SpaceKind;

/** Vector spaces (spaceLayers.ts): combinations, bases, kernel and image, a matrix as a move, eigenvectors, Gram–Schmidt. */
export type SpaceKind = 'combination' | 'changeBasis' | 'kernel' | 'morph' | 'eigen' | 'gramSchmidt';

export const LINALG_TOOLS: Record<LinalgKind, CalcTool> = {
  projection: {
    params: [
      { key: 'ux', label: 'u₁', def: '3', slider: { min: -5, max: 5 } },
      { key: 'uy', label: 'u₂', def: '2', slider: { min: -5, max: 5 } },
      { key: 'vx', label: 'v₁', def: '4', slider: { min: -5, max: 5 } },
      { key: 'vy', label: 'v₂', def: '-1', slider: { min: -5, max: 5 } },
    ],
  },
  leastSquares: {
    params: [
      { key: 'data', label: 'puntos', def: '', range: true, title: 'Un rango de dos columnas: x e y' },
      { key: 'n', label: 'grado', def: '1', slider: { min: 0, max: 8, int: true }, title: 'El grado del polinomio que se ajusta' },
    ],
    sweep: { key: 'n', from: 0, to: 6, label: 'Subir el grado' },
  },
  svd: {
    params: [
      { key: 'A', label: 'matriz A', def: '', range: true, title: 'Una matriz de 2×2' },
      { key: 't', label: 'paso', def: '3', slider: { min: 0, max: 3 }, title: '0: el círculo · 1: girado por Vᵀ · 2: estirado por Σ · 3: girado por U (= A·círculo)' },
    ],
    sweep: { key: 't', from: 0, to: 3, label: 'Ver A = U·Σ·Vᵀ en tres movimientos' },
  },
  dynamics: {
    params: [
      { key: 'A', label: 'matriz A', def: '', range: true, title: 'Una matriz cuadrada: xₖ₊₁ = A·xₖ' },
      { key: 'x', label: 'x₀', def: '', range: true, title: 'El vector inicial, en una fila o una columna' },
      { key: 'k', label: 'pasos k', def: '10', slider: { min: 0, max: 60, int: true } },
    ],
    sweep: { key: 'k', from: 0, to: 40, label: 'Avanzar los pasos' },
  },
  combination: {
    params: [
      { key: 'ux', label: 'u₁', def: '2', slider: { min: -5, max: 5 } },
      { key: 'uy', label: 'u₂', def: '1', slider: { min: -5, max: 5 } },
      { key: 'vx', label: 'v₁', def: '1', slider: { min: -5, max: 5 } },
      { key: 'vy', label: 'v₂', def: '2', slider: { min: -5, max: 5 } },
      { key: 'a', label: 'a', def: '1.5', slider: { min: -3, max: 3 }, title: 'El coeficiente de u' },
      { key: 'b', label: 'b', def: '1', slider: { min: -3, max: 3 }, title: 'El coeficiente de v' },
    ],
    sweep: { key: 'a', from: -3, to: 3, label: 'Recorrer a: w barre una recta' },
  },
  changeBasis: {
    params: [
      { key: 'b1x', label: 'b₁ (1)', def: '2', slider: { min: -5, max: 5 } },
      { key: 'b1y', label: 'b₁ (2)', def: '1', slider: { min: -5, max: 5 } },
      { key: 'b2x', label: 'b₂ (1)', def: '-1', slider: { min: -5, max: 5 } },
      { key: 'b2y', label: 'b₂ (2)', def: '1', slider: { min: -5, max: 5 } },
      { key: 'px', label: 'p (x)', def: '3', slider: { min: -6, max: 6 }, title: 'El punto, en la base canónica' },
      { key: 'py', label: 'p (y)', def: '3', slider: { min: -6, max: 6 } },
    ],
  },
  kernel: {
    params: [
      { key: 'A', label: 'matriz A', def: '', range: true, title: 'Una matriz (dibujada si es de 2×2)' },
      { key: 'x1', label: 'x₁', def: '2', slider: { min: -5, max: 5 }, title: 'Un vector x para ver adónde lo manda A' },
      { key: 'x2', label: 'x₂', def: '1', slider: { min: -5, max: 5 } },
    ],
  },
  morph: {
    params: [
      { key: 'A', label: 'matriz A', def: '', range: true, title: 'Una matriz de 2×2' },
      { key: 't', label: 't', def: '1', slider: { min: 0, max: 1 }, title: '0: la identidad · 1: A. En el medio, (1 − t)·I + t·A' },
    ],
    sweep: { key: 't', from: 0, to: 1, label: 'Pasar de I a A' },
  },
  eigen: {
    params: [
      { key: 'A', label: 'matriz A', def: '', range: true, title: 'Una matriz de 2×2' },
      { key: 'theta', label: 'ángulo de x', def: '0.5', slider: { min: 0, max: 6.2832 }, title: 'x = (cos θ, sen θ) recorre el círculo unidad' },
    ],
    sweep: { key: 'theta', from: 0, to: 6.2832, label: 'Girar x: ¿cuándo A·x es paralelo a x?' },
  },
  gramSchmidt: {
    params: [
      { key: 'v1x', label: 'v₁ (1)', def: '3', slider: { min: -5, max: 5 } },
      { key: 'v1y', label: 'v₁ (2)', def: '1', slider: { min: -5, max: 5 } },
      { key: 'v2x', label: 'v₂ (1)', def: '2', slider: { min: -5, max: 5 } },
      { key: 'v2y', label: 'v₂ (2)', def: '2', slider: { min: -5, max: 5 } },
      { key: 'step', label: 'paso', def: '4', slider: { min: 0, max: 4, int: true }, title: '0: v₁, v₂ · 1: q₁ · 2: la proyección · 3: lo perpendicular · 4: q₂' },
    ],
    sweep: { key: 'step', from: 0, to: 4, label: 'Paso a paso' },
  },
};

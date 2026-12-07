// The canvas's linear algebra tools, described as data like the calculus ones (calcTools.ts):
// projections and Gram–Schmidt, least squares, the SVD of a 2×2 matrix as three moves, and the
// dynamics xₖ₊₁ = A·xₖ. Their parameters are numbers or cells, and ranges for matrices and data.

import type { CalcTool } from './calcTools';

export type LinalgKind = 'projection' | 'leastSquares' | 'svd' | 'dynamics';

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
};

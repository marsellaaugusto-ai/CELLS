import { describe, expect, it } from 'vitest';
import type { Value } from '../model/types';
import { newLayer, type Layer } from './types';
import { prepareLinalg } from './linalgLayers';
import type { LinalgKind } from './linalgTools';

const cellOf = (values: Record<string, Value>) => (ref: string) => (typeof values[ref] === 'number' ? (values[ref] as number) : NaN);

function prep(kind: LinalgKind, params: Record<string, string>, values: Record<string, Value> = {}) {
  const layer = newLayer(kind, 0, {}) as Layer & { kind: LinalgKind };
  layer.params = { ...layer.params, ...params };
  return prepareLinalg(layer, cellOf(values), values);
}
const fact = (r: ReturnType<typeof prep>, label: string) => {
  if ('error' in r) throw new Error(r.error);
  return r.facts.find((f) => f.label.startsWith(label))?.value;
};

describe('linear algebra on the canvas', () => {
  it('projects u on v and leaves the perpendicular part', () => {
    const r = prep('projection', { ux: '3', uy: '2', vx: '4', vy: '0' });
    expect(fact(r, 'Producto escalar')).toBe('12');
    expect(fact(r, 'proyᵥ u')).toContain('(3; 0)');
    expect(fact(r, 'u − proyᵥ u')).toContain('(0; 2)');
    expect(fact(r, 'Área')).toBe('8');
    expect(prep('projection', { vx: '0', vy: '0' })).toHaveProperty('error');
  });

  it('fits a line by least squares, and reads the points from the sheet', () => {
    const values: Record<string, Value> = { A1: 0, B1: 1, A2: 1, B2: 3, A3: 2, B3: 4, A4: 3, B4: 4 };
    const r = prep('leastSquares', { data: 'A1:B4', n: '1' }, values);
    expect(fact(r, 'Polinomio de grado 1')).toBe('y = 1,5 + x');
    expect(prep('leastSquares', { data: '' })).toEqual({ error: 'Elegí los puntos: un rango de dos columnas, x e y.' });
  });

  it('SVD: the singular values, and the circle ends as A·circle', () => {
    const values: Record<string, Value> = { A1: 3, B1: 0, A2: 4, B2: 5 };
    const r = prep('svd', { A: 'A1:B2', t: '3' }, values);
    expect(fact(r, 'Valores singulares')).toBe(`σ₁ = ${'6,7082'} · σ₂ = ${'2,2361'}`);
    if ('error' in r) throw new Error();
    // At t = 3 the moving curve is A applied to the circle: A·(1, 0) = (3, 4).
    const at0 = [r.draw.curve!.fx(0), r.draw.curve!.fy(0)];
    expect(at0[0]).toBeCloseTo(3);
    expect(at0[1]).toBeCloseTo(4);
    // A reflection (det < 0) also ends in place.
    const flip = prep('svd', { A: 'A1:B2', t: '3' }, { A1: 1, B1: 0, A2: 0, B2: -2 });
    if ('error' in flip) throw new Error(flip.error);
    expect(flip.draw.curve!.fy(Math.PI / 2)).toBeCloseTo(-2);
  });

  it('iterates a Markov chain and finds its steady state', () => {
    const values: Record<string, Value> = { A1: 0.9, B1: 0.5, A2: 0.1, B2: 0.5, D1: 1, D2: 0 };
    const r = prep('dynamics', { A: 'A1:B2', x: 'D1:D2', k: '30' }, values);
    expect(fact(r, 'A es de Markov')).toBe('(0,83333; 0,16667)');
    expect(fact(r, 'Autovalores')).toBe('1 · 0,4');
    expect(prep('dynamics', { A: 'A1:B2', x: 'D1:D3' }, values)).toHaveProperty('error');
  });

  it('a combination over the grid of u and v, and what they span', () => {
    const r = prep('combination', { ux: '2', uy: '1', vx: '1', vy: '2', a: '1', b: '-1' });
    expect(fact(r, 'w = a·u + b·v')).toContain('= (1; -1)');
    expect(fact(r, 'El subespacio')).toContain('todo ℝ²');
    expect(fact(prep('combination', { vx: '4', vy: '2' }), 'El subespacio')).toContain('dependientes');
  });

  it('the coordinates of a point in another basis', () => {
    const r = prep('changeBasis', { b1x: '1', b1y: '1', b2x: '-1', b2y: '1', px: '3', py: '1' });
    expect(fact(r, '[p]_B')).toBe('(2; -1)');
    expect(fact(r, 'b₁ ⟂ b₂')).toContain('ortogonal');
    expect(prep('changeBasis', { b2x: '4', b2y: '2' })).toHaveProperty('error');
  });

  it('kernel and image, with rank + nullity = n, for any size', () => {
    const values: Record<string, Value> = { A1: 1, B1: 2, A2: 2, B2: 4 };
    const r = prep('kernel', { A: 'A1:B2', x1: '1', x2: '0' }, values);
    expect(fact(r, 'Teorema de la dimensión')).toBe('1 + 1 = 2');
    expect(fact(r, 'Base del núcleo')).toBe('(-2; 1)');
    expect(fact(r, 'Base de la imagen')).toBe('(1; 2)');
    const wide = prep('kernel', { A: 'A1:C2' }, { A1: 1, B1: 0, C1: 1, A2: 0, B2: 1, C2: 1 });
    expect(fact(wide, 'Teorema de la dimensión')).toBe('2 + 1 = 3');
    expect(fact(wide, 'Dibujo')).toContain('2×2');
  });

  it('from I to A: the determinant along the way, and where the plane goes flat', () => {
    const values: Record<string, Value> = { A1: 1, B1: 0, A2: 0, B2: -1 };
    const half = prep('morph', { A: 'A1:B2', t: '0.5' }, values);
    expect(fact(half, 'det M(t)')).toBe('0');
    expect(fact(half, 'En el camino')).toContain('t = 0,5');
    expect(fact(prep('morph', { A: 'A1:B2', t: '1' }, values), 'det M(t)')).toContain('dado vuelta');
  });

  it('eigenvectors: x is one when A·x is parallel to it', () => {
    const values: Record<string, Value> = { A1: 2, B1: 0, A2: 0, B2: 3 };
    expect(fact(prep('eigen', { A: 'A1:B2', theta: '0' }, values), 'Ángulo de x a A·x')).toContain('paralelos');
    expect(fact(prep('eigen', { A: 'A1:B2', theta: '0.7' }, values), 'Ángulo de x a A·x')).not.toContain('paralelos');
    const rotation = prep('eigen', { A: 'A1:B2', theta: '0' }, { A1: 0, B1: -1, A2: 1, B2: 0 });
    expect(fact(rotation, 'Sin autovectores reales')).toContain('gira');
  });

  it('Gram–Schmidt step by step ends in an orthonormal basis', () => {
    const r = prep('gramSchmidt', { v1x: '3', v1y: '0', v2x: '2', v2y: '2', step: '4' });
    expect(fact(r, 'q₂ = w₂')).toBe('(0; 1)');
    expect(fact(r, 'Comprobación')).toBe('q₁·q₂ = 0');
    expect(fact(prep('gramSchmidt', { step: '1' }), 'Paso 1')).toContain('normalizado');
    expect(prep('gramSchmidt', { v1x: '0', v1y: '0' })).toHaveProperty('error');
  });
});

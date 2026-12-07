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
});

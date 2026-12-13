import { describe, expect, it } from 'vitest';
import type { Sheet } from '../model/types';
import { fillBadge, moveBadge, sumBadge } from './selBadges';

const sheet = (cells: Record<string, string>): Sheet =>
  ({ id: 's', name: 'Hoja1', rows: 100, cols: 26, cells: Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }])) }) as unknown as Sheet;

describe('selection badges', () => {
  it('sums, and says how many of the cells are numbers', () => {
    expect(sumBadge({ sum: 22948, avg: 5737, nums: 4, count: 5 })).toBe('Σ 22.948 · x̄ 5.737 · 4 de 5');
    expect(sumBadge({ sum: 3.5, avg: 1.75, nums: 2, count: 2 })).toBe('Σ 3,5 · x̄ 1,75');
  });
  it('tells what a fill adds and writes', () => {
    const s = sheet({ B2: '1200', B3: '1500', C2: '=B2*2', D2: 'hola' });
    expect(fillBadge(s, { r0: 1, c0: 1, r1: 2, c1: 1 }, { r0: 1, c0: 1, r1: 5, c1: 1 })).toBe('+3 filas · serie 1.800, 2.100…');
    expect(fillBadge(s, { r0: 1, c0: 1, r1: 2, c1: 1 }, { r0: 0, c0: 1, r1: 2, c1: 1 })).toBe('+1 fila · serie 900');
    expect(fillBadge(s, { r0: 1, c0: 2, r1: 1, c1: 2 }, { r0: 1, c0: 2, r1: 3, c1: 2 })).toBe('+2 filas · fórmulas ajustadas');
    expect(fillBadge(s, { r0: 1, c0: 3, r1: 1, c1: 3 }, { r0: 1, c0: 3, r1: 1, c1: 5 })).toBe('+2 columnas · copia');
    expect(fillBadge(s, { r0: 1, c0: 1, r1: 2, c1: 1 }, { r0: 1, c0: 1, r1: 2, c1: 1 })).toBeNull();
  });
  it('tells where a moved block lands and whether it covers data', () => {
    const s = sheet({ A1: '1', A2: '2', C4: 'x' });
    expect(moveBadge(s, { r0: 0, c0: 0, r1: 1, c1: 0 }, { r0: 0, c0: 0, r1: 1, c1: 0 })).toBeNull();
    expect(moveBadge(s, { r0: 0, c0: 0, r1: 1, c1: 0 }, { r0: 5, c0: 1, r1: 6, c1: 1 })).toEqual({ text: '→ B6:B7', warn: false });
    expect(moveBadge(s, { r0: 0, c0: 0, r1: 1, c1: 0 }, { r0: 2, c0: 2, r1: 3, c1: 2 })).toEqual({ text: '→ C3:C4 · pisa 1 celda', warn: true });
  });
});

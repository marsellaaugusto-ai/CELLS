import { describe, expect, it } from 'vitest';
import { cellsIn, compile, constant, tryCompile } from './expr';

const f = (src: string, x: number, cells: Record<string, number> = {}) => compile(src, ['x'], (r) => cells[r] ?? NaN)({ x });

describe('canvas expressions', () => {
  it('reads arithmetic as on paper', () => {
    expect(f('x^2 - 2x + 1', 3)).toBe(4);
    expect(f('-x^2', 3)).toBe(-9);
    expect(f('2^3^2', 0)).toBe(512);
    expect(f('3(x+1)(x-1)', 2)).toBe(9);
    expect(f('x²+1', 2)).toBe(5);
    expect(f('1/2x', 4)).toBe(2); // (1/2)·x, as a spreadsheet reads it
    expect(f('0,5x', 4)).toBe(2);
    expect(f('1.5e2', 0)).toBe(150);
  });

  it('knows Spanish and English functions, with ; or , between arguments', () => {
    expect(f('sen(pi/2)', 0)).toBeCloseTo(1);
    expect(f('raiz(x)', 9)).toBe(3);
    expect(f('max(1; x; 3)', 7)).toBe(7);
    expect(f('max(1, x)', 7)).toBe(7);
    expect(f('2sen(x)cos(x)', 0.3)).toBeCloseTo(Math.sin(0.6));
    expect(f('ln e', 0)).toBeCloseTo(1);
    expect(f('x^(1/3)', -8)).toBeCloseTo(-2);
  });

  it('reads cells and drops "y =" or "f(x) =" at the start', () => {
    expect(f('A1*x + $B$2', 2, { A1: 3, B2: 1 })).toBe(7);
    expect(f('y = 2x', 3)).toBe(6);
    expect(f('f(x) = x + 1', 3)).toBe(4);
    expect(cellsIn('A1*x + $B$2 - a1')).toEqual(['A1', 'B2']);
  });

  it('implicit equations become F − G; polar θ is t', () => {
    const g = compile('x^2 + y^2 = 4', ['x', 'y']);
    expect(g({ x: 2, y: 0 })).toBe(0);
    expect(compile('y = x^2', ['x', 'y'])({ x: 2, y: 1 })).toBe(-3);
    expect(compile('xy = 1', ['x', 'y'])({ x: 2, y: 3 })).toBe(5);
    expect(compile('cos(3θ)', ['t'])({ t: 0 })).toBe(1);
    expect(compile('r = 1 + cos θ', ['t'])({ t: 0 })).toBe(2);
  });

  it('explains mistakes in Spanish', () => {
    expect(tryCompile('x +', ['x'])).toEqual({ error: 'Falta un número o una variable al final.' });
    expect(tryCompile('(x + 1', ['x'])).toEqual({ error: 'Falta cerrar un paréntesis.' });
    expect('error' in tryCompile('z + 1', ['x'])).toBe(true);
    expect(constant('2*pi', 0)).toBeCloseTo(2 * Math.PI);
    expect(constant('oops', 5)).toBe(5);
  });
});

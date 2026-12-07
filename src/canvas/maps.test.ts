import { describe, expect, it } from 'vitest';
import { compileComplex } from './complexExpr';
import { character, local, matrixMap, preimage, presetOf, pythagorean, steps, type PlaneFn } from './maps';
import { compile } from './expr';

const complexMap = (src: string): PlaneFn => {
  const f = compileComplex(src);
  return (u, v) => {
    const w = f({ re: u, im: v });
    return [w.re, w.im];
  };
};
const coordsMap = (x: string, y: string): PlaneFn => {
  const fx = compile(x, ['u', 'v']), fy = compile(y, ['u', 'v']);
  return (u, v) => [fx({ u, v }), fy({ u, v })];
};
const grid = { u0: -3, u1: 3, du: 1, v0: -3, v1: 3, dv: 1 };

describe('complex expressions', () => {
  it('computes with z, i and the usual functions', () => {
    const at = (src: string, re: number, im: number) => compileComplex(src)({ re, im });
    expect(at('z^2', 2, 1)).toEqual({ re: 3, im: 4 });
    expect(at('z + 1/z', 0, 1)).toEqual({ re: 0, im: 0 });
    expect(at('(1+2i)z', 1, 0)).toEqual({ re: 1, im: 2 });
    expect(at('conj(z)', 1, 2)).toEqual({ re: 1, im: -2 });
    expect(at('x - i y', 1, 2)).toEqual({ re: 1, im: -2 });
    const e = at('e^z', 0, Math.PI);
    expect(e.re).toBeCloseTo(-1);
    expect(e.im).toBeCloseTo(0);
    expect(at('w = 1/z', 0, 0).re).toBeNaN();
    expect(at('A1 z', 1, 0)).toEqual({ re: NaN, im: NaN });
    expect(compileComplex('A1 * z', (r) => (r === 'A1' ? { re: 0, im: 1 } : null))({ re: 2, im: 0 })).toEqual({ re: 0, im: 2 });
  });

  it('explains what it cannot read', () => {
    expect(() => compileComplex('floor(z)')).toThrow(/complejos/);
    expect(() => compileComplex('z +')).toThrow();
  });
});

describe('maps of the plane', () => {
  it('reads the Jacobian: z² doubles the angle, polar coordinates stretch by r', () => {
    const l = local(complexMap('z^2'), 1, 1)!;
    expect(l.J[0][0]).toBeCloseTo(2);
    expect(l.J[1][0]).toBeCloseTo(2);
    expect(l.angle).toBeCloseTo(90);
    const p = local(coordsMap('u cos(v)', 'u sen(v)'), 2, 0.3)!;
    expect(p.hu).toBeCloseTo(1);
    expect(p.hv).toBeCloseTo(2);
    expect(p.det).toBeCloseTo(2);
  });

  it('tells conformal, orthogonal and general maps apart', () => {
    const sq = character(complexMap('z^2'), grid);
    expect(sq.conformal).toBe(true);
    expect(sq.critical).toEqual([[0, 0]]);
    expect(character(complexMap('conj(z)'), grid).antiConformal).toBe(true);
    const par = presetOf('parabolic')!;
    const pg = { u0: 0, u1: 3, du: 0.25, v0: -3, v1: 3, dv: 0.25 };
    const pc = character(coordsMap(par.expr!, par.expr2!), pg);
    // Parabolic coordinates are z²/2: conformal, with the pinch at the origin.
    expect(pc.orthogonal).toBe(true);
    const polar = character(coordsMap('u cos(v)', 'u sen(v)'), { u0: 0.5, u1: 4, du: 0.5, v0: 0, v1: 6, dv: 0.5 });
    expect(polar.orthogonal).toBe(true);
    expect(polar.conformal).toBe(false);
    const shear = character(matrixMap([[1, 1], [0, 1]]), grid);
    expect(shear.orthogonal).toBe(false);
    expect(shear.worstAngle).toBeCloseTo(45, 0);
    expect(shear.detRange).toEqual([expect.closeTo(1), expect.closeTo(1)]);
  });

  it('acts with 3×3 matrices in homogeneous coordinates', () => {
    expect(matrixMap([[1, 0, 2], [0, 1, 3], [0, 0, 1]])(1, 1)).toEqual([3, 4]);
    expect(matrixMap([[1, 0, 0], [0, 1, 0], [0, 0, 2]])(4, 2)).toEqual([2, 1]);
  });

  it('finds where a point comes from', () => {
    const [u, v] = preimage(complexMap('z^2'), 3, 4, { u0: 0, u1: 4, du: 1, v0: 0, v1: 4, dv: 1 })!;
    expect(u).toBeCloseTo(2);
    expect(v).toBeCloseTo(1);
    const par = presetOf('parabolic')!;
    const F = coordsMap(par.expr!, par.expr2!);
    const s = preimage(F, 3, 2, { u0: 0, u1: 3, du: 0.25, v0: -3, v1: 3, dv: 0.25 })!;
    const back = F(...s);
    expect(back[0]).toBeCloseTo(3);
    expect(back[1]).toBeCloseTo(2);
    expect(s[0]).toBeGreaterThanOrEqual(0);
  });

  it('spots Pythagorean triples and caps the grid', () => {
    expect(pythagorean(3, 4)).toEqual([3, 4, 5]);
    expect(pythagorean(-21, 20)).toEqual([21, 20, 29]);
    expect(pythagorean(2, 3)).toBeNull();
    expect(steps(0, 1, 0.25)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(steps(0, 1000, 1).length).toBe(81);
  });
});

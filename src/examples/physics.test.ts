import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { buildView } from '../view3d/build';
import { hydrogenAtom, spacetime } from './physics';

describe('physics examples', () => {
  it('space-time: a star curves space without a hole; squeezed below rₛ it is a black hole with one', () => {
    const wb = spacetime();
    const sh = wb.sheets[0];
    const view = sh.layout!.views3d![0];
    const at = () => {
      const v = evaluateWorkbook(wb).values[sh.id];
      const b = buildView(view, v);
      if (b.kind !== 'grid') throw new Error(b.kind === 'error' ? b.message : b.kind);
      return { v, b, mid: b.z[Math.floor(b.z.length / 2)] };
    };
    const star = at();
    expect(star.v.B9).toMatch(/Estrella|Planeta/);
    expect(Number.isFinite(star.mid)).toBe(true);
    expect(star.v.B12 as number).toBeCloseTo(Math.sqrt(1 - 2 / 6), 6);
    sh.cells.B6 = { ...sh.cells.B6, raw: '1' };
    const hole = at();
    expect(hole.v.B9).toMatch(/Agujero negro/);
    expect(hole.mid).toBeNaN();
    // The surface is continuous at the star's edge: Flamm outside, the interior solution inside.
    sh.cells.B6 = { ...sh.cells.B6, raw: '6' };
    const z = (x: number) => buildView({ ...view, x0: String(x), x1: String(x + 1e-6), y0: '0', y1: '1e-6', n: 2 }, evaluateWorkbook(wb).values[sh.id]);
    const inner = z(6 - 1e-4), outer = z(6 + 1e-4);
    if (inner.kind !== 'grid' || outer.kind !== 'grid') throw new Error('grid');
    expect(inner.z[0]).toBeCloseTo(outer.z[0], 2);
  });

  it('hydrogen: 1s is most likely at one Bohr radius, and the views draw ψ', () => {
    const wb = hydrogenAtom();
    const sh = wb.sheets[0];
    sh.cells.B5 = { ...sh.cells.B5, raw: '1' };
    sh.cells.B6 = { ...sh.cells.B6, raw: '0' };
    let v = evaluateWorkbook(wb).values[sh.id];
    expect(v.B9).toBe('1s');
    expect(v.B10 as number).toBeCloseTo(-13.6057, 3);
    expect(v.B16 as number).toBeCloseTo(1, 0);
    sh.cells.B5 = { ...sh.cells.B5, raw: '3' };
    sh.cells.B6 = { ...sh.cells.B6, raw: '2' };
    v = evaluateWorkbook(wb).values[sh.id];
    expect(v.B16 as number).toBeCloseTo(9, -0.5);
    expect(v.B14 as number).toBeCloseTo(102.6, 0);
    for (const view of sh.layout!.views3d!) expect(buildView(view, v).kind).not.toBe('error');
    // m out of range: the sheet says so.
    sh.cells.B7 = { ...sh.cells.B7, raw: '3' };
    expect(evaluateWorkbook(wb).values[sh.id].B8).toMatch(/^No/);
  });
});

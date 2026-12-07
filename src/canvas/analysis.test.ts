import { describe, expect, it } from 'vitest';
import { conicInfo, crossings, extrema, readPoints, roots, vectorsInfo } from './analysis';
import { conicForm, implicitSegments, functionLines } from './plane';

describe('facts about a function', () => {
  it('roots, without the poles', () => {
    expect(roots((x) => x * x - 2, -3, 3).map((r) => +r.toFixed(9))).toEqual([-1.414213562, 1.414213562]);
    expect(roots((x) => 1 / x, -3, 3)).toEqual([]);
    expect(roots(Math.sin, -1, 7).map((r) => +r.toFixed(6))).toEqual([0, 3.141593, 6.283185]);
  });

  it('extrema and crossings', () => {
    const e = extrema((x) => x ** 3 - 3 * x, -3, 3);
    expect(e.map((p) => [p.kind, +p.x.toFixed(5), +p.y.toFixed(5)])).toEqual([['max', -1, 2], ['min', 1, -2]]);
    expect(extrema(() => 4, -1, 1)).toEqual([]);
    const c = crossings((x) => x * x, (x) => x + 2, -5, 5);
    expect(c.map((p) => +p.x.toFixed(6))).toEqual([-1, 2]);
  });
});

describe('conics by their matrix', () => {
  const kind = (m: number[][]) => conicInfo(m).kind;
  it('classifies by the invariants', () => {
    expect(kind([[1, 0, 0], [0, 1, 0], [0, 0, -4]])).toBe('circle');
    expect(kind([[1, 0, 0], [0, 4, 0], [0, 0, -4]])).toBe('ellipse');
    expect(kind([[1, 0, 0], [0, 1, 0], [0, 0, 4]])).toBe('imaginary');
    expect(kind([[1, 0, 0], [0, -1, 0], [0, 0, -1]])).toBe('hyperbola');
    expect(kind([[1, 0, 0], [0, -1, 0], [0, 0, 0]])).toBe('crossing-lines');
    expect(kind([[1, 0, 0], [0, 0, -0.5], [0, -0.5, 0]])).toBe('parabola'); // x² − y = 0
    expect(kind([[1, 0, 0], [0, 0, 0], [0, 0, -1]])).toBe('parallel-lines');
    expect(kind([[1, 0, 0], [0, 0, 0], [0, 0, 0]])).toBe('double-line');
    expect(kind([[0, 0, 1], [0, 0, 1], [1, 1, 0]])).toBe('none');
  });

  it('centre, axes and reduced equation of a moved ellipse', () => {
    // (x−1)² + 4(y+2)² = 4
    const info = conicInfo([[1, 0, -1], [0, 4, 8], [-1, 8, 13]]);
    expect(info.kind).toBe('ellipse');
    expect(info.center).toEqual({ x: 1, y: -2 });
    expect(info.semiAxes!.map((v) => +v.toFixed(9)).sort()).toEqual([1, 2]);
    expect(info.canonical).toBe("4x'² + 1y'² − 4 = 0");
  });

  it('draws as an implicit curve', () => {
    const d = implicitSegments(conicForm([[1, 0, 0], [0, 1, 0], [0, 0, -4]]), { cx: 0, cy: 0, ppu: 40 }, { w: 400, h: 300 });
    expect(d.length).toBeGreaterThan(100);
    expect(implicitSegments((x, y) => x * y - 1 + 0 * y, { cx: 0, cy: 0, ppu: 40 }, { w: 400, h: 300 })).not.toMatch(/NaN/);
  });
});

describe('curves', () => {
  it('breaks y = 1/x at its asymptote', () => {
    const lines = functionLines(({ x }) => 1 / x, { cx: 0, cy: 0, ppu: 40 }, { w: 400, h: 300 });
    expect(lines.length).toBe(2);
  });
});

describe('points and vectors from the sheet', () => {
  const values = { A1: 1, B1: 2, A2: 3, B2: 4, A3: 5, B3: 6 };
  it('rows are points; columns are vectors', () => {
    expect(readPoints(values, 'A1:B3', false).map((p) => [p.x, p.y])).toEqual([[1, 2], [3, 4], [5, 6]]);
    expect(readPoints(values, 'A1:B2', true).map((p) => [p.x, p.y, p.kx, p.ky])).toEqual([[1, 3, 'A1', 'A2'], [2, 4, 'B1', 'B2']]);
  });
  it('the area two vectors span', () => {
    const v = vectorsInfo([{ x: 2, y: 0 }, { x: 0, y: 3 }]);
    expect(v.det).toBe(6);
    expect(v.angle).toBe(90);
  });
});

import { contentBounds } from './facts';
import { prepare } from './layers';
import { newWorkbook } from '../model/types';
import { newLayer } from './types';

describe('fitting the view', () => {
  it('a parabola with one point on it shows a stretch of the parabola, not a dot', () => {
    const wb = newWorkbook();
    const values = { B9: 2.5, C9: -1.75 };
    const ctx = { wb, sheetId: wb.sheets[0].id, values, computed: { [wb.sheets[0].id]: values } };
    const ready = [prepare(ctx, newLayer('function', 0, { expr: 'x^2 - 2x - 3' })), prepare(ctx, newLayer('points', 1, { range: 'B9:C9' }))];
    const b = contentBounds(ready)!;
    expect(b.x1 - b.x0).toBeGreaterThanOrEqual(10);
    expect(b.y1 - b.y0).toBeGreaterThan(5);
  });
});

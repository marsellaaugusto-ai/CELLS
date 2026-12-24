import { describe, expect, it } from 'vitest';
import { buildView, heatColor, rangeText, readBlock } from './build';
import { starterView } from './types';
import type { Value } from '../model/types';

const vals = (o: Record<string, Value>) => o;

describe('3D views from the sheet', () => {
  it('a surface z = f(x, y) samples the grid and reads cells', () => {
    const b = buildView({ ...starterView('surface', 'v'), expr: 'A1*x*y', x0: '0', x1: '2', y0: '0', y1: '1', n: 3 }, vals({ A1: 2 }));
    if (b.kind !== 'grid') throw new Error(b.kind);
    expect([b.nu, b.nv]).toEqual([3, 3]);
    expect(b.z[8]).toBe(4); // x = 2, y = 1, A1 = 2
    expect(b.bounds.x).toEqual([0, 2]);
    expect(b.bounds.z).toEqual([0, 4]);
  });

  it('a parametric surface: the starter torus has its three coordinates', () => {
    const b = buildView(starterView('parametric', 'v'), {});
    if (b.kind !== 'grid') throw new Error(b.kind);
    expect(b.bounds.x[1]).toBeCloseTo(2.7, 1);
    expect(b.bounds.z[0]).toBeCloseTo(-0.7, 1);
  });

  it('two blocks compared: both surfaces, or their difference around 0', () => {
    const v = vals({ A1: 1, B1: 2, A2: 3, B2: 4, D1: 0, E1: 2, D2: 5, E2: 4, G1: 1 });
    const over = buildView({ ...starterView('table', 'v', 'A1:B2'), compare: 'D1:E2' }, v);
    if (over.kind !== 'grid') throw new Error(over.kind);
    expect([...over.second!]).toEqual([0, 2, 5, 4]);
    expect(over.bounds.z).toEqual([0, 5]);
    const diff = buildView({ ...starterView('table', 'v', 'A1:B2'), compare: 'D1:E2', compareMode: 'diff' }, v);
    if (diff.kind !== 'grid') throw new Error(diff.kind);
    expect([...diff.z]).toEqual([1, 0, -2, 0]);
    expect(diff.tones).toEqual([-2, 2]);
    expect(buildView({ ...starterView('table', 'v', 'A1:B2'), compare: 'G1:G2' }, v).kind).toBe('error');
  });

  it('says what is wrong with an expression', () => {
    const b = buildView({ ...starterView('surface', 'v'), expr: 'x +* 2' }, {});
    expect(b.kind).toBe('error');
  });

  it('a block with headers: first row x, first column y, empty corner', () => {
    const values = vals({ B1: 10, C1: 20, D1: 30, A2: 1, A3: 2, B2: 1, C2: 2, D2: 3, B3: 4, C3: 5, D3: 6 });
    // Needs more than 2 rows to take headers: a 3×4 block with its corner.
    const block = readBlock({ ...values, A4: 3, B4: 7, C4: 8, D4: 9 }, 'A1:D4');
    expect(block?.xs).toEqual([10, 20, 30]);
    expect(block?.ys).toEqual([1, 2, 3]);
    expect(block?.z[2]).toEqual([7, 8, 9]);
    // Without headers: 1, 2, 3…
    expect(readBlock(values, 'B2:D3')?.xs).toEqual([1, 2, 3]);
  });

  it('bars: one per cell, from zero, colored by height', () => {
    const b = buildView({ id: 'v', kind: 'bars', range: 'A1:B2' }, vals({ A1: 1, B1: 2, A2: 3, B2: -1 }));
    if (b.kind !== 'bars') throw new Error(b.kind);
    expect(b.heights).toEqual([1, 2, 3, -1]);
    expect(b.bounds.z).toEqual([-1, 3]);
    expect(b.heat).toBe(true);
  });

  it('a cloud of points with color, size and a time played by a cell', () => {
    const values: Record<string, Value> = { E1: 2 };
    for (let i = 0; i < 5; i++) Object.assign(values, { [`A${i + 1}`]: i, [`B${i + 1}`]: i * i, [`C${i + 1}`]: -i, [`D${i + 1}`]: i });
    const spec = { id: 'v', kind: 'scatter' as const, cols: { x: 'A1:A5', y: 'B1:B5', z: 'C1:C5', size: 'D1:D5', time: 'A1:A5' }, timeCell: 'E1' };
    const b = buildView(spec, values);
    if (b.kind !== 'points') throw new Error(b.kind);
    expect(b.total).toBe(5);
    expect(b.x).toEqual([0, 1, 2]); // up to time 2
    expect(b.size).toEqual([0.5, 0.875, 1.25]);
    expect(b.bounds.y).toEqual([0, 16]); // the box holds every point, shown or not
  });

  it('the heat colors go blue, yellow, red', () => {
    expect(heatColor(0)[2]).toBeGreaterThan(0.6);
    expect(heatColor(0.5)).toEqual([1, 1, 0xbf / 255]);
    expect(heatColor(1)[0]).toBeGreaterThan(0.8);
  });
});

describe('complex relief', () => {
  it('ln|f| as height and the argument as tone, with zeros as pits', () => {
    const b = buildView({ ...starterView('complex', 'v'), expr: 'z - A1', x0: '-1', x1: '1', y0: '-1', y1: '1', n: 3 }, vals({ A1: 1 }));
    if (b.kind !== 'grid') throw new Error(b.kind);
    expect(b.phase).toBe(true);
    // The corner z = 1 − i: f = −i, |f| = 1, arg −π/2.
    expect(b.z[2]).toBeCloseTo(0, 12);
    expect(b.tone[2]).toBeCloseTo(-Math.PI / 2, 12);
    // z = 1 is the zero: the deepest point, cut at −5.
    expect(b.z[5]).toBe(-5);
    expect(b.labels[2]).toBe('ln|f(z)|');
  });
  it('reads zeta, and cuts |f| near a pole', () => {
    const b = buildView({ ...starterView('complex', 'v'), expr: 'zeta(z)', x0: '0', x1: '2', y0: '-1', y1: '1', n: 21, modulus: true }, {});
    if (b.kind !== 'grid') throw new Error(b.kind);
    expect(Math.max(...b.z)).toBeLessThan(100);
  });
});

describe('3D views: names and the legend', () => {
  it('bars take the names above and left of their block', () => {
    const b = buildView({ ...starterView('bars', 'v'), range: 'B2:C3' }, vals({ B1: 'Ene', C1: 'Feb', A2: 'Norte', A3: 'Sur', B2: 1, C2: 2, B3: 3, C3: 4 }));
    if (b.kind !== 'bars') throw new Error(b.kind);
    expect(b.colNames).toEqual(['Ene', 'Feb']);
    expect(b.rowNames).toEqual(['Norte', 'Sur']);
  });

  it('a block with numbers around it has no names', () => {
    const b = buildView({ ...starterView('bars', 'v'), range: 'B2:C3' }, vals({ B1: 5, B2: 1, C2: 2, B3: 3, C3: 4 }));
    if (b.kind !== 'bars') throw new Error(b.kind);
    expect(b.colNames).toBeUndefined();
    expect(b.rowNames).toBeUndefined();
  });

  it('a range is written with the same decimals at both ends', () => {
    expect(rangeText([-2.174, 2.11])).toBe('-2,17 … 2,11');
    expect(rangeText([0, 1234.5])).toBe('0 … 1.235');
    expect(rangeText([0.0012, 0.0345])).toBe('0,0012 … 0,0345');
    expect(rangeText([-1, 2])).toBe('-1 … 2');
    expect(rangeText([0, 3])).toBe('0 … 3');
  });
});

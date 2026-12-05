import { describe, expect, it } from 'vitest';
import { readGrowth, sweep } from './growth';

describe('readGrowth', () => {
  it('names lines, powers and constants', () => {
    expect(readGrowth(sweep((x) => 3 * x + 1, 0, 10)).kind).toBe('linear');
    expect(readGrowth(sweep((x) => 3 * x + 1, 0, 10)).slope).toBeCloseTo(3);
    const cube = readGrowth(sweep((x) => (0.2 * x ** 3) / 12, 0, 6));
    expect(cube.kind).toBe('power');
    expect(cube.text).toContain('cúbica');
    expect(readGrowth(sweep((x) => 5 / x, 0, 4)).text).toContain('inversa');
    expect(readGrowth(sweep(() => 7, 0, 4)).kind).toBe('constant');
    expect(readGrowth(sweep((x) => Math.sin(x), 0, 10)).text).toContain('sube y baja');
  });

  it('skips points without a numeric result', () => {
    const s = sweep((x) => (x === 0 ? null : 2 * x), 0, 4);
    expect(s[0].y).toBeNull();
    expect(readGrowth(s).kind).toBe('linear');
  });
});

describe('short labels', () => {
  it('fit a small chart', () => {
    expect(readGrowth(sweep((x) => x ** 3, 0, 4)).short).toBe('∝ x³');
    expect(readGrowth(sweep((x) => 2 - x, 0, 4)).short).toBe('lineal ↘');
    expect(readGrowth(sweep(() => 1, 0, 4)).short).toBe('no depende');
  });
});

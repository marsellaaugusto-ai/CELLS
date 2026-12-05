import { describe, expect, it } from 'vitest';
import { chartData, niceTicks, parseRange } from './charts';
import type { Value } from './types';

const grid = (rows: Value[][]) => {
  const v: Record<string, Value> = {};
  rows.forEach((row, r) => row.forEach((x, c) => (v[`${String.fromCharCode(65 + c)}${r + 1}`] = x)));
  return v;
};

describe('chartData', () => {
  const sales = grid([
    ['Mes', 'Ventas', 'Costos'],
    ['Ene', 10, 6],
    ['Feb', 12, 7],
    ['Mar', 9, 'x'],
  ]);
  it('reads names from the first row and labels from the first column', () => {
    const d = chartData(sales, parseRange('A1:C4')!, { type: 'column' });
    expect(d.categories).toEqual(['Ene', 'Feb', 'Mar']);
    expect(d.series.map((s) => s.name)).toEqual(['Ventas', 'Costos']);
    expect(d.series[1].values).toEqual([6, 7, null]);
  });
  it('reads series along rows when asked', () => {
    const d = chartData(sales, parseRange('A1:C4')!, { type: 'line', byRow: true });
    expect(d.categories).toEqual(['Ventas', 'Costos']);
    expect(d.series.map((s) => s.name)).toEqual(['Ene', 'Feb', 'Mar']);
  });
  it('uses a first column of numbers as X in a scatter chart', () => {
    const d = chartData(grid([['h', 'J'], [1, 0.01], [2, 0.08], [3, 0.27]]), parseRange('A1:B4')!, { type: 'scatter' });
    expect(d.numericX).toBe(true);
    expect(d.xs).toEqual([1, 2, 3]);
    expect(d.series).toHaveLength(1);
  });
  it('names a single column of numbers by the text to its left', () => {
    const d = chartData(sales, parseRange('B2:B4')!, { type: 'column' });
    expect(d.categories).toEqual(['Ene', 'Feb', 'Mar']);
    expect(d.series[0].values).toEqual([10, 12, 9]);
  });
});

describe('niceTicks', () => {
  it('covers the range with round steps', () => {
    expect(niceTicks(0, 12)).toEqual([0, 2.5, 5, 7.5, 10, 12.5]);
    expect(niceTicks(-3, 7)).toEqual([-4, -2, 0, 2, 4, 6, 8]);
  });
});

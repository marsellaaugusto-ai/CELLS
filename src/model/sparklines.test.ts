import { describe, expect, it } from 'vitest';
import { applyStructure } from './structure';
import type { Workbook } from './types';
import { rangeRect, series, sparkCells, sparkShape, type SparkGroup } from './sparklines';

const g = (data: string, at: string): SparkGroup => ({ id: 'g', type: 'line', data, at });

describe('minigráficos', () => {
  it('pairs each drawing cell with its row or column', () => {
    expect(sparkCells(g('B2:M4', 'N2:N4')).map((x) => x.key)).toEqual(['N2', 'N3', 'N4']);
    expect(sparkCells(g('B2:M4', 'N2:N4'))[1].data).toEqual({ r0: 2, r1: 2, c0: 1, c1: 12 });
    expect(sparkCells(g('B2:D10', 'B11:D11'))[2].data).toEqual({ r0: 1, r1: 9, c0: 3, c1: 3 });
    expect(sparkCells(g('B2:M2', 'N2'))).toEqual([{ key: 'N2', data: rangeRect('B2:M2') }]);
    expect(sparkCells(g('B2:M4', 'N2:N5'))).toEqual([]);
    expect(sparkCells(g('#REF!', 'N2'))).toEqual([]);
  });

  it('reads the numbers and draws them', () => {
    expect(series({ A1: 1, B1: 'x', C1: 3 }, { r0: 0, r1: 0, c0: 0, c1: 2 })).toEqual([1, null, 3]);
    const line = sparkShape([1, 3, null, 2], 'line', { high: true, low: true });
    expect(line.lines).toHaveLength(2);
    expect(line.lines[0][1]).toEqual({ x: 1 / 3, y: 0 });
    expect(line.dots.map((d) => d.kind)).toEqual(['low', 'high']);
    const cols = sparkShape([2, -1, 0], 'column');
    expect(cols.bars).toHaveLength(2);
    expect(cols.bars[1].negative).toBe(true);
    expect(cols.zero).toBeCloseTo(2 / 3, 12);
    const wl = sparkShape([5, -0.1], 'winloss');
    expect(wl.bars.map((b) => b.h)).toEqual([0.5, 0.5]);
  });

  it('follows inserted rows and columns', () => {
    const wb: Workbook = { id: 'b', name: 'b', updatedAt: '', sheets: [{ id: 's', name: 'Hoja 1', rows: 100, cols: 26, cells: {}, layout: { sparklines: [{ id: 'g', type: 'line', data: 'B2:M4', at: 'N2:N4', color: '#1f77d0' }] } }] };
    const after = applyStructure(wb, { sheetId: 's', axis: 'row', kind: 'insert', at: 0, count: 1 });
    expect(after.sheets[0].layout!.sparklines![0]).toEqual({ id: 'g', type: 'line', data: 'B3:M5', at: 'N3:N5', color: '#1f77d0' });
    const cols = applyStructure(after, { sheetId: 's', axis: 'col', kind: 'insert', at: 2, count: 2 });
    expect(cols.sheets[0].layout!.sparklines![0].data).toBe('B3:O5');
  });
});

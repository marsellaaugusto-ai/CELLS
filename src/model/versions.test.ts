import { describe, expect, it } from 'vitest';
import { newWorkbook, type Workbook } from './types';
import { describeDiff, diffBooks, filledCells, MAX_AUTO, shouldSnapshot, toPrune, type VersionInfo } from './versions';

const NOW = Date.parse('2026-12-07T18:00:00Z');
const v = (id: string, minutesAgo: number, auto = true): VersionInfo => ({ id, bookId: 'b', at: new Date(NOW - minutesAgo * 60_000).toISOString(), auto, cells: 0 });

describe('when to take a snapshot', () => {
  it('the first time, and then every 10 minutes of editing', () => {
    expect(shouldSnapshot(undefined, NOW)).toBe(true);
    expect(shouldSnapshot(new Date(NOW - 9 * 60_000).toISOString(), NOW)).toBe(false);
    expect(shouldSnapshot(new Date(NOW - 10 * 60_000).toISOString(), NOW)).toBe(true);
  });
});

describe('which snapshots to keep', () => {
  it('all from today, one per hour this week, one per day before; named ones always', () => {
    const list = [
      v('today1', 30), v('today2', 50),
      v('3daysA', 3 * 1440 + 10), v('3daysB', 3 * 1440 + 20), // the same hour
      v('3daysC', 3 * 1440 + 90),
      v('monthA', 30 * 1440 + 60), v('monthB', 30 * 1440 + 120), // the same day
      v('named', 40 * 1440, false),
    ];
    expect(toPrune(list, NOW).sort()).toEqual(['3daysB', 'monthB']);
  });

  it('never more than the limit', () => {
    const many = Array.from({ length: MAX_AUTO + 5 }, (_, i) => v(`a${i}`, i));
    expect(toPrune(many, NOW)).toEqual(['a80', 'a81', 'a82', 'a83', 'a84']);
  });
});

describe('how a version differs from now', () => {
  function book(cells: Record<string, string>): Workbook {
    const wb = newWorkbook();
    wb.sheets[0].id = 's1';
    wb.sheets[0].cells = Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }]));
    return wb;
  }
  it('counts the cells written differently, and the sheets added or removed', () => {
    const then = book({ A1: '1', B2: '=A1*2', C3: 'x' });
    const now = book({ A1: '1', B2: '=A1*3', D4: 'nuevo' });
    now.sheets.push({ ...now.sheets[0], id: 's2', name: 'Datos', cells: {} });
    const d = diffBooks(then, now);
    expect(d.cells).toEqual([{ sheet: 'Hoja 1', keys: ['B2', 'C3', 'D4'] }]);
    expect(d.sheetsAdded).toEqual(['Datos']);
    expect(describeDiff(d)).toBe('3 celdas distintas en Hoja 1 (B2, C3, D4) · sin la hoja Datos');
    expect(describeDiff(diffBooks(now, now))).toBe('Igual que ahora');
    expect(filledCells(then)).toBe(3);
  });
});

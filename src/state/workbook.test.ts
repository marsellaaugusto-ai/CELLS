import { describe, expect, it } from 'vitest';
import { DEFAULT_COLS, newWorkbook, SHEET_LIMITS } from '../model/types';
import { applyEdit } from './workbook';

describe('the size of a sheet', () => {
  it('grows by rows and columns, up to the largest sheet (Excel\'s)', () => {
    const wb = newWorkbook();
    const sheetId = wb.sheets[0].id;
    let next = applyEdit(wb, { type: 'addCols', sheetId, count: 10 });
    expect(next.sheets[0].cols).toBe(DEFAULT_COLS + 10);
    next = applyEdit(next, { type: 'addRows', sheetId, count: 5_000_000 });
    expect(next.sheets[0].rows).toBe(SHEET_LIMITS.rows);
  });

  it('a paste past the last column keeps what fits', () => {
    const wb = newWorkbook();
    const sheetId = wb.sheets[0].id;
    const next = applyEdit(wb, { type: 'paste', sheetId, r: 0, c: SHEET_LIMITS.cols - 1, rows: [['a', 'b']] });
    expect(next.sheets[0].cols).toBe(SHEET_LIMITS.cols);
    expect(Object.values(next.sheets[0].cells).map((c) => c.raw)).toEqual(['a']);
  });
});

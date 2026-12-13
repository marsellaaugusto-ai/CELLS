import { describe, expect, it } from 'vitest';
import { DEFAULT_COLS, newWorkbook, SHEET_LIMITS } from '../model/types';
import { applyEdit, reach } from './workbook';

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

describe('formats over huge ranges', () => {
  it('a whole-sheet range reaches only as far as the used cells', () => {
    const wb = newWorkbook();
    const s = { ...wb.sheets[0], cells: { C5: { raw: '1' }, A2: { raw: 'x' } } };
    expect(reach(s, { r0: 0, c0: 0, r1: 999, c1: 199 })).toEqual({ r0: 0, c0: 0, r1: 4, c1: 2 });
    // A small range is kept as it is, used or not.
    expect(reach(s, { r0: 10, c0: 10, r1: 20, c1: 20 })).toEqual({ r0: 10, c0: 10, r1: 20, c1: 20 });
  });

  it('bolding whole columns of an empty sheet is quick and touches no cells', () => {
    const wb = newWorkbook();
    const id = wb.sheets[0].id;
    const t = performance.now();
    const next = applyEdit(wb, { type: 'format', sheetId: id, rect: { r0: 0, c0: 0, r1: 999, c1: 199 }, patch: { bold: true } });
    expect(performance.now() - t).toBeLessThan(500);
    expect(Object.keys(next.sheets[0].cells).length).toBeLessThanOrEqual(1);
  });
});

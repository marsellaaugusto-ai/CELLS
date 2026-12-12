import { describe, expect, it } from 'vitest';
import { typedDate } from './typedDate';
import { applyEdit } from '../state/workbook';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook } from './types';

describe('dates and times typed in a cell', () => {
  it('reads days, times and moments as Excel does', () => {
    expect(typedDate('15/01/2026')).toEqual({ value: 46037, code: 'dd/mm/yyyy' });
    expect(typedDate('15-1-26')!.value).toBe(46037);
    expect(typedDate('2026-01-15')!.value).toBe(46037);
    expect(typedDate('8:30')).toEqual({ value: 8.5 / 24, code: 'hh:mm' });
    expect(typedDate('15/01/2026 18:00')).toEqual({ value: 46037.75, code: 'dd/mm/yyyy hh:mm' });
    for (const no of ['31/02/2026', '1/2', '25:00', '12/13/2026', '2026', 'hola', '3-4']) expect(typedDate(no)).toBeNull();
  });

  it('keeps what was typed, calculates with the number and shows it as a date', () => {
    let wb = newWorkbook();
    const sheetId = wb.sheets[0].id;
    wb = applyEdit(wb, { type: 'setCell', sheetId, key: 'A1', raw: '15/01/2026' });
    wb = applyEdit(wb, { type: 'setCell', sheetId, key: 'A2', raw: '=A1+30' });
    wb = applyEdit(wb, { type: 'setCell', sheetId, key: 'B1', raw: '17:45' });
    const s = wb.sheets[0];
    expect(s.cells.A1).toEqual({ raw: '15/01/2026', fmt: { numFmtCode: 'dd/mm/yyyy' } });
    expect(s.cells.B1.fmt).toEqual({ numFmtCode: 'hh:mm' });
    expect(evaluateWorkbook(wb).values[sheetId].A2).toBe(46067);
  });
});

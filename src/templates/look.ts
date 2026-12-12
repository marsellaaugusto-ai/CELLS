import type { CellFormat } from '../model/types';
import type { SheetDraft } from '../examples/draft';

// The look shared by the templates: where to type (teal), the titles of a table (blue),
// totals (bold, with a line above) and the number formats.

export const MONEY = '$ #,##0.00';
export const MONEY0 = '$ #,##0';
export const PCT = '0%';
export const DATE = 'dd/mm/yyyy';
export const TIME = 'hh:mm';

/** A cell to fill in. */
export const INPUT: CellFormat = { tint: 'teal' };
export const HEAD: CellFormat = { bold: true, tint: 'blue' };
export const TOTAL: CellFormat = { bold: true, border: { top: { style: 'thin' } } };

/** Writes a row of titles from a cell to the right. */
export function heads(s: SheetDraft, row: number, fromCol: string, titles: string[]) {
  const c0 = fromCol.charCodeAt(0) - 65;
  titles.forEach((t, i) => s.set(`${String.fromCharCode(65 + c0 + i)}${row}`, t, HEAD));
}

/** A data bar (Excel's) over a range, in the app's blue. */
export function bar(s: SheetDraft, range: string, argb = 'FF1F6FD1') {
  s.conditional(range, { type: 'dataBar', gradient: true, cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb } });
}

/** Excel's red–yellow–green scale (low is red). */
export function redToGreen(s: SheetDraft, range: string) {
  s.conditional(range, {
    type: 'colorScale',
    cfvo: [{ type: 'min' }, { type: 'percentile', value: 50 }, { type: 'max' }],
    color: [{ argb: 'FFF8696B' }, { argb: 'FFFFEB84' }, { argb: 'FF63BE7B' }],
  });
}

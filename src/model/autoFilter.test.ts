import { describe, expect, it } from 'vitest';
import { applyStructure } from './structure';
import type { Sheet, Value, Workbook } from './types';
import { columnChoices, filteredRows, filterExtent, moveFilter, withColumn, type AutoFilter } from './autoFilter';

const rows: Value[][] = [
  ['Zona', 'Ventas'],
  ['Norte', 1200],
  ['Sur', 800],
  ['Norte', 950.5],
  [null, 300],
  ['Este', 800],
];
const values: Record<string, Value> = {};
const cells: Sheet['cells'] = {};
rows.forEach((row, r) =>
  row.forEach((v, c) => {
    if (v === null) return;
    const key = `${'AB'[c]}${r + 1}`;
    values[key] = v;
    cells[key] = { raw: String(v) };
  }),
);
const sheet: Sheet = { id: 's', name: 'Hoja 1', rows: 100, cols: 26, cells };
const base: AutoFilter = { ref: { r0: 0, c0: 0, r1: 5, c1: 1 } };

describe('filtros en encabezados', () => {
  it('lists a column’s values in order, with counts', () => {
    expect(columnChoices(sheet, values, base, 0)).toEqual([
      { text: 'Este', count: 1, on: true },
      { text: 'Norte', count: 2, on: true },
      { text: 'Sur', count: 1, on: true },
      { text: '', count: 1, on: true },
    ]);
    // Numbers by value, as the cells show them.
    expect(columnChoices(sheet, values, base, 1).map((c) => c.text)).toEqual(['300', '800', '950,5', '1.200']);
  });

  it('hides the rows of unticked values, and lists only what the other columns keep', () => {
    const f = withColumn(base, 0, ['Norte', '']);
    expect([...filteredRows(sheet, values, f)]).toEqual([1, 3, 4]);
    expect(columnChoices(sheet, values, f, 1).map((c) => c.text)).toEqual(['800']);
    expect(columnChoices(sheet, values, f, 0).find((c) => c.text === 'Norte')!.on).toBe(false);
    const both = withColumn(f, 1, ['800']);
    expect([...filteredRows(sheet, values, both)]).toEqual([1, 2, 3, 4, 5]);
    expect(withColumn(both, 0, [])).toEqual({ ref: base.ref, cols: { 1: { hide: ['800'] } } });
    expect(withColumn(withColumn(f, 0, []), 1, [])).toEqual({ ref: base.ref });
  });

  it('keeps an Excel filter’s shown values, matching numbers written either way', () => {
    const f: AutoFilter = { ...base, cols: { 1: { show: ['1200', '950.5'] } } };
    expect([...filteredRows(sheet, values, f)]).toEqual([2, 4, 5]);
    expect(columnChoices(sheet, values, f, 1).filter((c) => c.on).map((c) => c.text)).toEqual(['950,5', '1.200']);
  });

  it('takes in rows typed right under it', () => {
    const more = { ...sheet, cells: { ...cells, A7: { raw: 'Sur' } } };
    const v = { ...values, A7: 'Sur' };
    expect(filterExtent(more, v, base).r1).toBe(6);
    expect([...filteredRows(more, v, withColumn(base, 0, ['Sur']))]).toEqual([2, 6]);
  });

  it('follows inserted and deleted rows and columns', () => {
    const f = withColumn(base, 1, ['800']);
    expect(moveFilter(f, { sheetId: 's', axis: 'col', kind: 'insert', at: 1, count: 2 })).toEqual({ ref: { r0: 0, c0: 0, r1: 5, c1: 3 }, cols: { 3: { hide: ['800'] } } });
    expect(moveFilter(f, { sheetId: 's', axis: 'col', kind: 'delete', at: 1, count: 1 })).toEqual({ ref: { r0: 0, c0: 0, r1: 5, c1: 0 } });
    expect(moveFilter(f, { sheetId: 's', axis: 'row', kind: 'delete', at: 0, count: 1 })).toBeUndefined();
    const wb: Workbook = { id: 'b', name: 'b', updatedAt: '', sheets: [{ ...sheet, layout: { autoFilter: f } }] };
    const after = applyStructure(wb, { sheetId: 's', axis: 'row', kind: 'insert', at: 2, count: 1 });
    expect(after.sheets[0].layout!.autoFilter!.ref).toEqual({ r0: 0, c0: 0, r1: 6, c1: 1 });
  });
});

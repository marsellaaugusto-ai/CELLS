import { describe, expect, it } from 'vitest';
import { addDataBar, dataBars, removeDataBars } from './databars';

const rect = { r0: 1, c0: 1, r1: 3, c1: 1 }; // B2:B4

describe('data bars', () => {
  it('stores Excel rules and draws bars by size', () => {
    const cf = addDataBar(undefined, rect, 'FF63C384');
    expect(cf).toEqual([expect.objectContaining({ ref: 'B2:B4' })]);
    const bars = dataBars(cf, { B2: 10, B3: 5, B4: 0, C2: 99 });
    expect(bars.get('B2')!.width).toBe(1);
    expect(bars.get('B3')!.width).toBeCloseTo(0.5);
    expect(bars.get('B4')!.width).toBeCloseTo(0.03);
    expect(bars.has('C2')).toBe(false);
    expect(bars.get('B2')!.color).toBe('#63C384');
  });
  it('splits around an axis with negative numbers', () => {
    const bars = dataBars(addDataBar(undefined, rect, 'FF638EC6'), { B2: 10, B3: -10, B4: 0 });
    expect(bars.get('B2')).toMatchObject({ left: 0.5, width: 0.5, negative: false });
    expect(bars.get('B3')).toMatchObject({ left: 0, width: 0.5, negative: true });
  });
  it('removes only data bars, keeping other rules', () => {
    const other = { ref: 'B2:B4', rules: [{ type: 'cellIs', operator: 'greaterThan', formulae: ['5'] }] };
    const cf = addDataBar([other], rect, 'FF638EC6');
    expect(removeDataBars(cf, { r0: 2, c0: 1, r1: 2, c1: 1 })).toEqual([other]);
  });
});

describe('data bars in .xlsx', () => {
  it('travel to Excel and back', async () => {
    const { writeXlsx, readXlsx } = await import('../io/xlsx');
    const { newWorkbook } = await import('./types');
    const { evaluateWorkbook } = await import('../engine/evaluate');
    const wb = newWorkbook('Barras');
    const sheet = wb.sheets[0];
    sheet.cells = { B2: { raw: '10' }, B3: { raw: '5' }, B4: { raw: '1' } };
    sheet.layout = { conditional: addDataBar(undefined, rect, 'FF63C384') };
    const file = await writeXlsx(wb, evaluateWorkbook(wb).values);
    const back = (await readXlsx(file, 'barras.xlsx')).wb;
    const values = { B2: 10, B3: 5, B4: 1 };
    const bars = dataBars(back.sheets[0].layout?.conditional, values);
    expect(bars.get('B2')!.width).toBe(1);
    expect(bars.get('B2')!.color.toUpperCase()).toBe('#63C384');
  });
});

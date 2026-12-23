import { describe, expect, it } from 'vitest';
import { newWorkbook } from '../model/types';
import { copiedBlock } from './blocks';

describe('a block of several variables copied side by side', () => {
  it('splits into columns when each column has its own header', () => {
    const wb = newWorkbook('Viento');
    const sheet = wb.sheets[0];
    const cells: Record<string, { raw: string }> = { C3: { raw: 'V (m/seg)' }, D3: { raw: 'Kd' }, E3: { raw: 'alfa' }, C4: { raw: '51' }, D4: { raw: '0.85' }, E4: { raw: '7' } };
    for (let r = 5; r <= 12; r++) for (const c of ['C', 'D', 'E']) cells[`${c}${r}`] = { raw: `=${c}${r - 1}` };
    sheet.cells = cells;
    const b = copiedBlock(sheet, 'D8')!;
    expect(b.rect).toEqual({ r0: 4, r1: 11, c0: 3, c1: 3 });
    expect(b.alongCols).toBe(false);
  });

  it('keeps a field without headers over its columns (a plate) as one block', () => {
    const wb = newWorkbook('Placa');
    const sheet = wb.sheets[0];
    const cells: Record<string, { raw: string }> = {};
    for (let r = 2; r <= 6; r++) for (const c of ['B', 'C', 'D', 'E']) cells[`${c}${r}`] = { raw: `=${c}${r - 1}+1` };
    sheet.cells = cells;
    const b = copiedBlock(sheet, 'C4')!;
    expect(b.alongRows && b.alongCols).toBe(true);
  });
});

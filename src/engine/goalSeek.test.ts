import { describe, expect, it } from 'vitest';
import type { Workbook } from '../model/types';
import { goalSeek } from './goalSeek';

const book = (cells: Record<string, string>): Workbook => ({
  id: 'b', name: 'b', updatedAt: '',
  sheets: [{ id: 's', name: 'Hoja 1', rows: 50, cols: 10, cells: Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }])) }],
});

describe('goal seek', () => {
  it('finds the height of a beam for a given stress (σ = 6M / (b·h²))', () => {
    const wb = book({ A1: '20', A2: '0,2', A3: '0,3', A4: '=6*A1/(A2*A3^2)' }); // kN·m, m, m → kPa
    const r = goalSeek(wb, { sheetId: 's', key: 'A4' }, 4000, { sheetId: 's', key: 'A3' });
    expect(r.ok).toBe(true);
    expect(r.x).toBeCloseTo(Math.sqrt((6 * 20) / (0.2 * 4000)), 6);
  });

  it('finds the rate that gives a monthly payment', () => {
    const wb = book({ A1: '0,01', A2: '=PAGO(A1;12;10000)' });
    const r = goalSeek(wb, { sheetId: 's', key: 'A2' }, -900, { sheetId: 's', key: 'A1' });
    expect(r.ok).toBe(true);
    expect(r.value).toBeCloseTo(-900, 4);
  });

  it('says when there is no answer', () => {
    const wb = book({ A1: '2', A2: '=A1^2' });
    expect(goalSeek(wb, { sheetId: 's', key: 'A2' }, -4, { sheetId: 's', key: 'A1' }).ok).toBe(false);
  });
});

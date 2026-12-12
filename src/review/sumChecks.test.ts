import { describe, expect, it } from 'vitest';
import { newWorkbook, type Workbook } from '../model/types';
import { evaluateWorkbook } from '../engine/evaluate';
import { sumChecks } from './sumChecks';

const book = (raw: Record<string, string>, layout?: Workbook['sheets'][0]['layout']): Workbook => {
  const wb = newWorkbook();
  wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
  wb.sheets[0].layout = layout;
  return wb;
};
const check = (wb: Workbook) => sumChecks(wb.sheets[0], evaluateWorkbook(wb).values[wb.sheets[0].id]);

describe('checks on totals', () => {
  it('finds a SUMA that stops before the end of its list', () => {
    const f = check(book({ B1: 'Carga', B2: '1', B3: '2', B4: '3', B5: '4', B6: '=SUMA(B2:B4)' }));
    expect(f.map((x) => x.kind)).toEqual(['short-range']);
    expect(f[0].key).toBe('B6');
    expect(f[0].detail).toMatch(/sigue hasta B5/);
  });

  it('leaves alone a full SUMA and a running sum', () => {
    expect(check(book({ B2: '1', B3: '2', B4: '3', B5: '=SUMA(B2:B4)' }))).toEqual([]);
    expect(check(book({ B2: '1', B3: '2', B4: '3', C2: '=SUMA(B$2:B2)', C3: '=SUMA(B$2:B3)', C4: '=SUMA(B$2:B4)' }))).toEqual([]);
  });

  it('finds a typed total that does not match', () => {
    const f = check(book({ A2: 'Viga 1', B2: '10', A3: 'Viga 2', B3: '20', A4: 'Total', B4: '35' }));
    expect(f[0]).toMatchObject({ kind: 'hand-total', key: 'B4' });
    expect(f[0].detail).toMatch(/suman 30/);
    expect(check(book({ A2: 'x', B2: '10', A3: 'y', B3: '20', A4: 'Total', B4: '30' }))).toEqual([]);
  });

  it('notes a SUMA over hidden rows', () => {
    const f = check(book({ B2: '1', B3: '2', B4: '3', B5: '=SUMA(B2:B4)' }, { hiddenRows: [2] }));
    expect(f[0]).toMatchObject({ kind: 'hidden-rows', key: 'B5' });
    expect(f[0].detail).toMatch(/fila 3/);
  });
});

describe('totals are not data', () => {
  it('leaves the total of a column out of its outliers', async () => {
    const { auditData } = await import('./auditData');
    const wb = book({ A1: 'Carga', A2: '10', A3: '12', A4: '11', A5: '13', A6: '12', A7: '=SUMA(A2:A6)' });
    const f = auditData(wb, evaluateWorkbook(wb));
    expect(f.filter((x) => x.kind === 'outlier')).toEqual([]);
  });
});

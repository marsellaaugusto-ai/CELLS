import { describe, expect, it } from 'vitest';
import { newWorkbook } from '../model/types';
import { finalFormulas, formulasIn, caption, summaryCsv, fileName } from './report';

describe('report', () => {
  const wb = newWorkbook();
  const s = wb.sheets[0];
  s.cells = { A1: { raw: '2' }, A2: { raw: '3' }, B1: { raw: '=A1*A2' }, B2: { raw: '=B1+1' }, C1: { raw: '=SUM(B1:B2)' }, D1: { raw: '=A1/0' } };
  it('finds the results: formulas no other formula uses', () => {
    expect(finalFormulas(wb, s.id).map((c) => c.key)).toEqual(['C1', 'D1']);
  });
  it('lists formulas in a selection', () => {
    expect(formulasIn(wb, s.id, { r0: 0, c0: 0, r1: 1, c1: 1 }).map((c) => c.key)).toEqual(['B1', 'B2']);
  });
  it('writes a caption and a summary', () => {
    const ok = caption({ book: 'L', where: 'Hoja1!C1', raw: '=SUM(B1:B2)', result: '13', check: { total: 3, errors: [], approx: [] }, name: (c) => c.key });
    expect(ok.status).toBe('ok');
    expect(ok.statusText).toContain('3 fórmulas');
    const bad = caption({ book: 'L', where: 'D1', raw: '=A1/0', result: '#DIV/0!', check: { total: 1, errors: [{ cell: { sheetId: s.id, key: 'D1' }, code: '#DIV/0!' }], approx: [] }, name: (c) => c.key });
    expect(bad.status).toBe('error');
    const csv = summaryCsv([{ file: fileName(0, 12, 'Hoja 1', 'D1'), where: 'D1', formula: '=A1/0', result: '#DIV/0!', c: bad, check: { total: 1, errors: [], approx: [] } }]);
    expect(csv).toContain('"01 Hoja 1 D1.png";"D1";"=A1/0"');
    expect(csv).toContain('ERROR');
  });
});

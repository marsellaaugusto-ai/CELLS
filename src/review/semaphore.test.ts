import { describe, expect, it } from 'vitest';
import { newWorkbook } from '../model/types';
import { lightCounts, semaphore } from './semaphore';

describe('the semáforo', () => {
  it('keeps the worst light of each cell and greens the clean formulas', () => {
    const wb = newWorkbook();
    const s = wb.sheets[0];
    s.cells = { A1: { raw: '=1/0' }, A2: { raw: '=A1' }, A3: { raw: '=2+2' }, B1: { raw: '5' } };
    const lights = semaphore(s, [
      { kind: 'empty-ref', severity: 'info', sheetId: s.id, key: 'A1', title: 'nota', detail: '' },
      { kind: 'error', severity: 'error', sheetId: s.id, key: 'A1', title: 'error', detail: '', more: [] },
      { kind: 'manual', severity: 'warn', sheetId: s.id, key: 'B1', title: 'a mano', detail: '' },
      { kind: 'manual', severity: 'warn', sheetId: 'other', key: 'A3', title: 'otra hoja', detail: '' },
    ]);
    expect(lights.get('A1')).toEqual({ light: 'error', why: ['error', 'nota'] });
    expect(lights.get('A3')?.light).toBe('ok');
    expect(lights.get('B1')?.light).toBe('warn');
    expect(lightCounts(lights)).toEqual({ error: 1, warn: 1, info: 0, ok: 2 });
  });
});

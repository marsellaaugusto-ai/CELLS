import { expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { derivatives } from './derivatives';

it('the derivatives example: values, and a note on each catch', () => {
  const wb = derivatives();
  const ev = evaluateWorkbook(wb);
  const id = wb.sheets[0].id;
  const v = ev.values[id];
  expect(v.B7).toBe('sen(x) + x·cos(x)');
  expect(v.B9 as number).toBeCloseTo(Math.sin(2) + 2 * Math.cos(2), 9);
  expect(v.B10 as number).toBeCloseTo(v.B9 as number, 9);
  expect(v.B11 as number).toBeCloseTo(v.B12 as number, 10);
  expect(v.B15 as number).toBeCloseTo(v.C15 as number, 9);
  expect(v.B16 as number).toBeCloseTo(v.C16 as number, 9);
  expect(v.B17 as number).toBeCloseTo(2, 6);
  expect(v.B18 as number).toBeCloseTo(-1, 6);
  for (const k of ['B21', 'B22', 'B23', 'B24', 'B25', 'B26', 'B27']) {
    expect(v[k], k).toHaveProperty('error');
    expect(ev.notes?.get(`${id}!${k}`), k).toBeTruthy();
  }
  expect(v.B31).toBe('2B30·x');
  expect(v.B32 as number).toBeCloseTo(6, 9);
});

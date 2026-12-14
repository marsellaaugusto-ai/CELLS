import { expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { concreteStats } from './concreteStats';

it('the concrete example: each test reads as intended', () => {
  const wb = concreteStats();
  const ev = evaluateWorkbook(wb);
  const v = ev.values[wb.sheets[0].id];
  const errors = Object.entries(v).filter(([, x]) => x && typeof x === 'object' && 'error' in x);
  if (errors.length) throw new Error(JSON.stringify({ errors: errors.slice(0, 5), notes: [...(ev.notes ?? new Map())] }));
  expect(v.E32 as number).toBeGreaterThan(0.05); // Norte looks normal
  expect(v.E33 as number).toBeLessThan(0.05); // the means differ (Sur is higher)
  expect(v.E34 as number).toBeLessThan(0.05); // failure depends on the plant
  expect(v.E35 as number).toBeGreaterThan(0.9);
  expect(v.E36 as number).toBeLessThan(v.F36 as number);
  expect(v.A39).toBe('Distribución');
  expect(typeof v.N205).toBe('number');
  expect(typeof v.Q15).toBe('number');
});

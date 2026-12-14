import { expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { BAR, coolingBar } from './coolingBar';
import { at as toKey } from './draft';

it('the cooling bar: FTCS matches the exact solution and its own derivatives', () => {
  const wb = coolingBar();
  const ev = evaluateWorkbook(wb);
  const id = wb.sheets[0].id;
  const v = ev.values[id];
  const notes = [...(ev.notes ?? new Map()).entries()];
  const errors = Object.entries(v).filter(([, x]) => x && typeof x === 'object' && 'error' in x);
  if (errors.length) throw new Error(JSON.stringify({ errors: errors.slice(0, 5), notes }));
  expect(v.C9).toBeCloseTo(0.4, 12);
  const check = BAR.r0 + BAR.steps + 2;
  const sheet = v[toKey(check, 2)] as number, exact = v[toKey(check + 1, 2)] as number;
  expect(Math.abs(sheet - exact) / exact).toBeLessThan(0.01);
  // Heat leaves through the ends.
  expect(v[toKey(check + 3, 2)] as number).toBeLessThan(v[toKey(check + 2, 2)] as number);
  // ∂T/∂t ≈ α·∂²T/∂x² (FTCS is first order in t: a small gap, largest at the start).
  const gap = Object.keys(v).length && (v[toKey(check + 6 + 2 * BAR.steps + 5, 2)] as number);
  expect(gap).toBeGreaterThan(0);
  expect(gap).toBeLessThan(1);
  // The raw sensor derivative gets a noise note; the smoothed one doesn't.
  const sc = BAR.c0 + BAR.nodes + 1;
  expect(ev.notes?.get(`${id}!${toKey(BAR.r0, sc + 2)}`)).toMatch(/ruido/);
  expect(ev.notes?.get(`${id}!${toKey(BAR.r0, sc + 4)}`)).toBeUndefined();
});

it('a larger Δt is flagged as unstable', () => {
  const wb = coolingBar();
  wb.sheets[0].cells.C7 = { ...wb.sheets[0].cells.C7, raw: '3' };
  const ev = evaluateWorkbook(wb);
  expect(ev.notes?.get(`${wb.sheets[0].id}!C9`)).toMatch(/Inestable/);
});

it('with r > ½ a cold dip grows into an oscillation', () => {
  const wb = coolingBar();
  wb.sheets[0].cells.C7 = { ...wb.sheets[0].cells.C7, raw: '3' };
  wb.sheets[0].cells.H12 = { ...wb.sheets[0].cells.H12, raw: '0' };
  const v = evaluateWorkbook(wb).values[wb.sheets[0].id];
  const last = Array.from({ length: BAR.nodes }, (_, i) => v[toKey(BAR.r0 + BAR.steps, BAR.c0 + i)] as number);
  expect(Math.max(...last.map(Math.abs))).toBeGreaterThan(200);
});

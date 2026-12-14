import { describe, expect, it } from 'vitest';
import { newWorkbook, type Workbook } from '../model/types';
import { applyEdit } from '../state/workbook';
import { labelOf, labelsOf } from './labels';
import { defaultDist, distProblem, draw, rng, runChunk, summarize } from './montecarlo';
import { compareScenarios, nextName } from './scenarios';
import type { WhatIf } from './model';
import { tornado } from './tornado';

function model(): Workbook {
  let wb = newWorkbook('Modelo');
  const id = wb.sheets[0].id;
  const set = (key: string, raw: string) => (wb = applyEdit(wb, { type: 'setCell', sheetId: id, key, raw }));
  set('A1', 'Precio'); set('B1', '10');
  set('A2', 'Cantidad'); set('B2', '100');
  set('A3', 'Costo fijo'); set('B3', '600');
  set('A4', 'Ganancia'); set('B4', '=B1*B2-B3');
  return wb;
}

describe('what-if', () => {
  it('names a datum by the text at its left', () => {
    const wb = model();
    expect(labelOf(wb.sheets[0], {}, 'B3')).toBe('Costo fijo');
    expect(labelOf(wb.sheets[0], {}, 'D9')).toBe('D9');
    let two = applyEdit(wb, { type: 'setCell', sheetId: wb.sheets[0].id, key: 'C2', raw: '5' });
    two = applyEdit(two, { type: 'setCell', sheetId: wb.sheets[0].id, key: 'C1', raw: 'Sillas' });
    expect(labelsOf(two.sheets[0], {}, ['B2', 'C2', 'B3'])).toEqual(['Cantidad (B2)', 'Cantidad: Sillas', 'Costo fijo']);
  });

  it('compares scenarios with the current values', () => {
    const wb = model();
    const setup: WhatIf = { sheetId: wb.sheets[0].id, inputs: ['B1', 'B2'], outputs: ['B4'], scenarios: [{ name: 'Pesimista', values: { B1: '8', B2: '90' } }, { name: 'Sin cantidad', values: { B1: '12' } }] };
    const rows = compareScenarios(wb, setup);
    expect(rows.map((r) => r.name)).toEqual(['Actual', 'Pesimista', 'Sin cantidad']);
    expect(rows.map((r) => r.outputs[0])).toEqual([400, 120, 600]);
    expect(nextName(setup.scenarios)).toBe('Escenario 3');
  });

  it('sorts the tornado by how much each datum moves the result', () => {
    const wb = model();
    const t = tornado(wb, wb.sheets[0].id, ['B1', 'B2', 'B3', 'A1'], 'B4');
    expect(t.base).toBe(400);
    expect(t.bars.map((b) => b.key)).toEqual(['B1', 'B2', 'B3']);
    expect(t.bars[0].atLow).toBeCloseTo(300);
    expect(t.bars[0].atHigh).toBeCloseTo(500);
    expect(t.bars[2].swing).toBeCloseTo(120);
    expect(t.skipped).toEqual(['A1']);
  });

  it('draws from each distribution within its bounds, the same with the same seed', () => {
    const next = rng(7);
    for (let i = 0; i < 500; i++) {
      const x = draw({ kind: 'triangular', min: 1, mode: 2, max: 5 }, next);
      expect(x).toBeGreaterThanOrEqual(1);
      expect(x).toBeLessThanOrEqual(5);
    }
    expect(draw({ kind: 'uniform', min: 0, max: 1 }, rng(3))).toBe(draw({ kind: 'uniform', min: 0, max: 1 }, rng(3)));
    const n = rng(1);
    const xs = Array.from({ length: 4000 }, () => draw({ kind: 'normal', mean: 10, sd: 2 }, n));
    expect(xs.reduce((s, x) => s + x, 0) / xs.length).toBeCloseTo(10, 0);
    expect(distProblem({ kind: 'triangular', min: 1, mode: 9, max: 5 })).toMatch(/entre/);
    expect(defaultDist(-100)).toEqual({ kind: 'triangular', min: -120, mode: -100, max: -80 });
  });

  it('simulates a result and sums it up', () => {
    const wb = model();
    const out = runChunk(wb, wb.sheets[0].id, { B1: { kind: 'uniform', min: 5, max: 15 } }, 'B4', 400, rng(42));
    const s = summarize(out, 0)!;
    expect(s.n).toBe(400);
    expect(s.mean).toBeGreaterThan(300);
    expect(s.mean).toBeLessThan(500);
    expect(s.min).toBeGreaterThanOrEqual(-100);
    expect(s.below).toBeGreaterThan(0);
    expect(s.below).toBeLessThan(0.2);
    expect(s.bins.reduce((n, b) => n + b.count, 0)).toBe(400);
  });
});

it('a Latin hypercube covers a uniform datum evenly', async () => {
  const { drawAt } = await import('./montecarlo');
  const { latinHypercube, rng: gen } = await import('../stats/random');
  const n = 50;
  const xs = latinHypercube(n, 1, gen(4)).map((r) => drawAt({ kind: 'uniform', min: 0, max: 10 }, r[0]));
  expect(xs.map((x) => Math.floor(x / (10 / n))).sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i));
  expect(drawAt({ kind: 'normal', mean: 5, sd: 2 }, 0.5)).toBeCloseTo(5, 9);
});

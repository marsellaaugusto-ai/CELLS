import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook } from '../model/types';
import { continuousBeam } from '../examples/beam';
import { elementSources, matrixAt, matrixValues, sheetMatrices } from './matrixModel';

describe('matrices of the continuous beam', () => {
  const wb = continuousBeam();
  const sheet = wb.sheets[0];
  const ev = evaluateWorkbook(wb);
  const ms = sheetMatrices(wb, ev.values, ev.spills, sheet);
  const byRange = (r: string) => ms.find((m) => m.range === r)!;

  it('finds the assembled, named and formula matrices', () => {
    expect(byRange('E20:J25')).toMatchObject({ kind: 'assembled', rows: 6, cols: 6 });
    expect(byRange('E13:H16').symbol).toContain('k');
    expect(byRange('K29:K31')).toMatchObject({ kind: 'formula', anchor: 'K29', rows: 3, cols: 1 });
    expect(matrixAt(ms, 'G22')?.range).toBe('E20:J25');
  });

  it('an entry of K comes from the entries of k₁ and k₂ that add up to it', () => {
    const v = elementSources(sheet, ms, 'G22')!; // K₃,₃ = k₁₃,₃ + k₂₁,₁
    expect([v.i, v.j]).toEqual([3, 3]);
    const from = Object.fromEntries(v.sources.map((s) => [s.matrix?.range ?? '-', s.cells]));
    expect(from['E13:H16']).toEqual(['G15']);
    expect(from['J13:M16']).toEqual(['J13']);
  });

  it('an entry of θ = K_ff⁻¹·F_f depends on the whole of K_ff and F_f', () => {
    const v = elementSources(sheet, ms, 'K30')!;
    expect(v.sources.every((s) => s.how === 'toda')).toBe(true);
    expect(v.sources.map((s) => s.matrix?.range)).toEqual(['E29:G31', 'I29:I31']);
    expect(matrixValues(ev.values, v.matrix)[1][0]).toBeCloseTo(ev.values[sheet.id].K30 as number);
  });
});

describe('MMULT: an entry comes from a row and a column', () => {
  it('row i of A and column j of B', () => {
    const wb = newWorkbook('M');
    const s = wb.sheets[0];
    const cells: Record<string, string> = { A1: '2', B1: '1', A2: '1', B2: '3', D1: '1', E1: '0', D2: '0', E2: '1', G1: '=MMULT(A1:B2;D1:E2)' };
    s.cells = Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }]));
    const ev = evaluateWorkbook(wb);
    const ms = sheetMatrices(wb, ev.values, ev.spills, s);
    const v = elementSources(s, ms, 'H2')!; // entry (2, 2)
    expect(v.sources).toEqual([
      expect.objectContaining({ how: 'fila', cells: ['A2', 'B2'] }),
      expect.objectContaining({ how: 'columna', cells: ['E1', 'E2'] }),
    ]);
  });
});

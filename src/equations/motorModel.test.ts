import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook } from '../model/types';
import { buildDag } from './dag';
import { motorModel, sampleGrid, shapeOf } from './motorModel';

function book(raw: Record<string, string>) {
  const wb = newWorkbook('Prueba');
  wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
  return wb;
}

describe('motorModel', () => {
  it('a pill for each number, a card for each formula, inputs in the order they are read', () => {
    const wb = book({ A1: '2', A2: '3', B1: '=A1*A2', B2: '=B1+A1' });
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: wb.sheets[0].id, key: 'B2' }, { depth: 3, maxFormulas: 20 })!;
    const m = motorModel(dag);
    expect(m.datos.map((d) => d.cell.key).sort()).toEqual(['A1', 'A2']);
    const b1 = m.cards.find((c) => c.code === 'B1')!, b2 = m.cards.find((c) => c.code === 'B2')!;
    expect(b2.inputs[0]).toBe(b1.id);
    expect(b1.inputs).toHaveLength(2);
    // Whatever goes along a cable has a color, and the two inputs of B1 differ.
    expect(m.colors.get(b1.inputs[0])).not.toBe(m.colors.get(b1.inputs[1]));
  });

  it('unfolds a calculus function into its own card, just before the formula that calls it', () => {
    const wb = book({ A1: '3', B1: '=DERIVAR("A1*x^3"; 2)' });
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: wb.sheets[0].id, key: 'B1' }, { depth: 3, maxFormulas: 20 })!;
    const m = motorModel(dag);
    const [fn, call] = m.cards;
    expect(fn).toMatchObject({ kind: 'function', title: 'La función que deriva B1', symbol: 'f(x)', v: 'x' });
    expect(fn.inputs).toEqual([m.datos.find((d) => d.cell.key === 'A1')!.id]);
    expect(call.inputs).toContain(fn.id);
    expect(call.body).toBe(`\\use{${fn.id}}'\\left(2\\right)`);
  });

  it('keeps the input that closes a loop and marks it as a return cable', () => {
    const wb = book({ A1: '=B1/2+1', B1: '=A1/2+1', C1: '=A1+B1' });
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: wb.sheets[0].id, key: 'C1' }, { depth: 5, maxFormulas: 20 })!;
    const m = motorModel(dag);
    const a = m.cards.find((c) => c.code === 'A1')!, b = m.cards.find((c) => c.code === 'B1')!;
    expect(a.inputs.includes(b.id) && b.inputs.includes(a.id)).toBe(true);
    expect(m.loops).toHaveLength(1);
    expect([[a.id, b.id], [b.id, a.id]]).toContainEqual(m.loops[0]);
  });

  it('a big range read whole is a vector or matrix object, shared by the formulas that read it', () => {
    const raw: Record<string, string> = { D1: '=SUMA(A1:A12)', D2: '=PROMEDIO(A1:A12)+SUMA(B1:C12)', D3: '=D1+D2' };
    for (let i = 1; i <= 12; i++) Object.assign(raw, { [`A${i}`]: String(i), [`B${i}`]: '1', [`C${i}`]: '2' });
    const wb = book(raw);
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: wb.sheets[0].id, key: 'D3' }, { depth: 5, maxFormulas: 20 })!;
    const m = motorModel(dag);
    expect(m.objects.map((o) => [o.ref, o.kind, o.dim])).toEqual([['A1:A12', 'vector', 'n = 12'], ['B1:C12', 'matriz', '[12×2]']]);
    const d1 = m.cards.find((c) => c.code === 'D1')!, d2 = m.cards.find((c) => c.code === 'D2')!;
    expect(d1.inputs).toContain(m.objects[0].id);
    expect(d2.inputs).toEqual(expect.arrayContaining([m.objects[0].id, m.objects[1].id]));
    expect(m.colors.has(m.objects[0].id)).toBe(true);
  });

  it('a check (VERDADERO or FALSO) is reported by recompute', () => {
    const wb = book({ A1: '3', B1: '=A1<=5' });
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: wb.sheets[0].id, key: 'B1' }, { depth: 3, maxFormulas: 20 })!;
    const b1 = Object.keys(dag.formulaCell)[0];
    const p = Object.keys(dag.paramCell)[0];
    expect(dag.recompute({ [p]: 3 }).verdicts[b1]).toBe(true);
    expect(dag.recompute({ [p]: 9 }).verdicts[b1]).toBe(false);
  });

  it('the shape of a range and a sample of a big grid', () => {
    expect(shapeOf(['B2', 'B3', 'B4'])).toEqual({ rows: 3, cols: 1, kind: 'vector', dim: 'n = 3' });
    expect(shapeOf(['A1', 'B1', 'A2', 'B2'])).toEqual({ rows: 2, cols: 2, kind: 'matriz', dim: '[2×2]' });
    const g = Array.from({ length: 50 }, (_, i) => Array.from({ length: 30 }, (_, j) => i * 100 + j));
    const s = sampleGrid(g, 10);
    expect(s).toHaveLength(10);
    expect(s[0]).toHaveLength(10);
    expect(s[9][9]).toBe(4929);
    expect(sampleGrid([[1, 2]], 10)).toEqual([[1, 2]]);
  });
});

import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook } from '../model/types';
import { buildDag } from './dag';
import { motorModel } from './motorModel';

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

  it('leaves out the input that closes a loop, so the cards can be laid out', () => {
    const wb = book({ A1: '=B1/2+1', B1: '=A1/2+1', C1: '=A1+B1' });
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: wb.sheets[0].id, key: 'C1' }, { depth: 5, maxFormulas: 20 })!;
    const m = motorModel(dag);
    const a = m.cards.find((c) => c.code === 'A1')!, b = m.cards.find((c) => c.code === 'B1')!;
    expect(a.inputs.includes(b.id) && b.inputs.includes(a.id)).toBe(false);
    expect(a.inputs.includes(b.id) || b.inputs.includes(a.id)).toBe(true);
  });
});

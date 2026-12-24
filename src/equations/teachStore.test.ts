import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook } from '../model/types';
import { buildDag } from './dag';
import { motorModel } from './motorModel';
import { fromStored, readLayout, saveLayout, stableId, toStored } from './diagramLayout';
import { rangeProblem, readNumber, readRanges, saveRange } from './paramRanges';

// A small localStorage for the tests (they run without a page).
beforeEach(() => {
  const m = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  };
});
afterEach(() => delete (globalThis as { localStorage?: unknown }).localStorage);

describe('acomodos guardados', () => {
  const wb = newWorkbook('Prueba');
  wb.sheets[0].cells = { A1: { raw: '2' }, B1: { raw: '=A1*3' }, C1: { raw: '=B1+A1' } };
  const s = wb.sheets[0].id;
  const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: s, key: 'C1' }, { depth: 3, maxFormulas: 20 })!;
  const model = motorModel(dag);
  const b1 = Object.keys(dag.formulaCell).find((k) => dag.formulaCell[k].key === 'B1')!;
  const a1 = Object.keys(dag.paramCell)[0];

  it('keeps positions by cell, not by the diagram’s own names', () => {
    expect(stableId(dag, model, b1)).toBe(`${s}!B1`);
    const stored = toStored(dag, model, { pos: { [b1]: { x: 10.4, y: 20 }, [a1]: { x: 0, y: 5 } }, folded: [] });
    expect(stored.pos).toEqual({ [`${s}!B1`]: { x: 10, y: 20 }, [`${s}!A1`]: { x: 0, y: 5 } });
    expect(fromStored(dag, model, stored).pos[b1]).toEqual({ x: 10, y: 20 });
  });

  it('saves, reads and forgets a diagram’s layout', () => {
    saveLayout('raiz', { pos: { x: { x: 1, y: 2 } }, folded: [] });
    expect(readLayout('raiz')?.pos).toEqual({ x: { x: 1, y: 2 } });
    saveLayout('raiz', { pos: {}, folded: [] });
    expect(readLayout('raiz')).toBeNull();
  });
});

describe('rangos de los datos', () => {
  it('reads numbers as they are typed here', () => {
    expect(readNumber('1.234,5')).toBe(1234.5);
    expect(readNumber('2.5')).toBe(2.5);
    expect(readNumber('-3')).toBe(-3);
    expect(readNumber('abc')).toBeNull();
    expect(readNumber('')).toBeNull();
  });
  it('says what is wrong with a range', () => {
    expect(rangeProblem(0, 10, 1)).toBeNull();
    expect(rangeProblem(10, 0, 1)).toMatch(/mayor que el mínimo/);
    expect(rangeProblem(0, 10, 0)).toMatch(/paso/);
    expect(rangeProblem(null, 10, 1)).toMatch(/tres números/);
  });
  it('keeps a range by cell and forgets it', () => {
    saveRange('h!A1', { min: 0, max: 5, step: 0.5 });
    expect(readRanges()['h!A1']).toEqual({ min: 0, max: 5, step: 0.5 });
    saveRange('h!A1', null);
    expect(readRanges()['h!A1']).toBeUndefined();
  });
});

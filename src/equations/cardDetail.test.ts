import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook } from '../model/types';
import { buildDag } from './dag';
import { motorModel } from './motorModel';
import { cardDetail, glossaryRows, usersOf, valueTexts, withNumbers } from './cardDetail';

function book(raw: Record<string, string>) {
  const wb = newWorkbook('Prueba');
  wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
  return wb;
}

describe('detalle de la cuenta', () => {
  const wb = book({ A1: '2,5', A2: '-3', B1: '=A1*A2', B2: '=B1<=0', C9: '=B1+1', D1: '=SUMA(B1:B3)' });
  const sheet = wb.sheets[0].id;
  const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: sheet, key: 'B1' }, { depth: 3, maxFormulas: 20 })!;
  const model = motorModel(dag);
  const shown = valueTexts(dag, model);
  const root = Object.keys(dag.formulaCell).find((k) => dag.formulaCell[k].key === 'B1')!;

  it('says what reads a cell in the book, also through a range', () => {
    expect(usersOf(wb, { sheetId: sheet, key: 'B1' }).map((c) => c.key)).toEqual(['D1', 'B2', 'C9']);
  });

  it('writes the equation with the numbers, a negative one in parentheses', () => {
    const d = cardDetail(wb, dag, model, root, shown)!;
    expect(d.cell).toBe('B1');
    expect(d.value).toBe('-7,5');
    expect(d.texNumbers).toContain('{2{,}5}');
    expect(d.texNumbers).toContain('\\left(-3\\right)');
    expect(d.inputs.map((x) => x.cell)).toEqual(['A1', 'A2']);
    expect(d.usedBy.map((u) => u.name)).toEqual(['D1', 'B2', 'C9']);
    expect(d.holds).toBeNull();
  });

  it('a check says whether it holds', () => {
    const dag2 = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: sheet, key: 'B2' }, { depth: 3, maxFormulas: 20 })!;
    const m2 = motorModel(dag2);
    const id = Object.keys(dag2.formulaCell).find((k) => dag2.formulaCell[k].key === 'B2')!;
    expect(cardDetail(wb, dag2, m2, id, valueTexts(dag2, m2))!.holds).toBe(true);
  });

  it('text in place of a number stays text', () => {
    expect(withNumbers('\\use{a}+1', () => '#DIV/0!')).toBe('\\text{#DIV/0!}+1');
  });

  it('a function, which has no number, keeps its symbol', () => {
    expect(withNumbers("\\use{f}'(\\use{a})", (id) => (id === 'a' ? '2' : '—'))).toBe("\\use{f}'({2})");
  });

  it('the glossary lists numbers, then results', () => {
    const rows = glossaryRows(wb, model, shown, sheet);
    expect(rows.map((r) => [r.kind, r.cell])).toEqual([['dato', 'A1'], ['dato', 'A2'], ['resultado', 'B1']]);
  });
});

describe('títulos', () => {
  it('drops the cell a title already ends with', async () => {
    const { titleOnly } = await import('./cardDetail');
    expect(titleOnly('Celda B1 · B1', 'B1')).toBe('Celda B1');
    expect(titleOnly('Carga media', 'B1')).toBe('Carga media');
  });
});

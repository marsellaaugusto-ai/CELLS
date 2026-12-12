import { describe, expect, it } from 'vitest';
import { newWorkbook } from '../model/types';
import { applyEdit } from '../state/workbook';
import { breaksRule, excelRule, numberRule, ruleText } from './rules';

describe('validation rules', () => {
  const between = { list: null, rule: { kind: 'decimal' as const, op: 'between' as const, a: 0, b: 250 } };

  it('says when a number is out of its range', () => {
    expect(breaksRule(between, 120)).toBeNull();
    expect(breaksRule(between, 300)).toMatch(/Vale 300 y tiene que ser un número entre 0 y 250/);
    expect(breaksRule(between, 'abc')).toMatch(/«abc»/);
    expect(breaksRule(between, null)).toBeNull();
  });

  it('checks whole numbers and one-sided limits', () => {
    const whole = { list: null, rule: { kind: 'whole' as const, op: 'greaterThanOrEqual' as const, a: 1 } };
    expect(breaksRule(whole, 2.5)).toMatch(/entero/);
    expect(breaksRule(whole, 0)).toMatch(/mayor o igual que 1/);
    expect(breaksRule(whole, 3)).toBeNull();
  });

  it('checks lists without minding case or spaces', () => {
    const list = { list: ['Sí', 'No'] };
    expect(breaksRule(list, ' sí ')).toBeNull();
    expect(breaksRule(list, 'Tal vez')).toMatch(/no está en la lista/);
  });

  it('reads Excel rules and writes them back', () => {
    const r = numberRule({ list: null, excel: { type: 'whole', operator: 'lessThan', formulae: ['10'] } });
    expect(r).toEqual({ kind: 'whole', op: 'lessThan', a: 10, b: undefined });
    expect(numberRule({ list: null, excel: { type: 'decimal', formulae: ['$A$1'] } })).toBeNull();
    expect(excelRule(between.rule)).toMatchObject({ type: 'decimal', operator: 'between', formulae: [0, 250], errorStyle: 'warning' });
    expect(ruleText(between.rule)).toBe('un número entre 0 y 250');
  });

  it('is set and removed on a range, and the audit lists what breaks it', async () => {
    const { evaluateWorkbook } = await import('../engine/evaluate');
    const { auditData } = await import('./auditData');
    let wb = newWorkbook();
    const id = wb.sheets[0].id;
    wb.sheets[0].cells = { A1: { raw: '10' }, A2: { raw: '400' } };
    wb = applyEdit(wb, { type: 'validation', sheetId: id, rect: { r0: 0, c0: 0, r1: 2, c1: 0 }, validation: between });
    expect(wb.sheets[0].cells.A3?.validation?.rule).toEqual(between.rule);
    const f = auditData(wb, evaluateWorkbook(wb)).find((x) => x.kind === 'rule');
    expect(f?.key).toBe('A2');
    expect(f?.title).toMatch(/1 celda no cumple/);
    wb = applyEdit(wb, { type: 'validation', sheetId: id, rect: { r0: 0, c0: 0, r1: 2, c1: 0 }, validation: null });
    expect(wb.sheets[0].cells.A3).toBeUndefined();
    expect(wb.sheets[0].cells.A1.validation).toBeUndefined();
  });
});

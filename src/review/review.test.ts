import { describe, expect, it } from 'vitest';
import { newWorkbook } from '../model/types';
import { applyEdit } from '../state/workbook';
import { parseUnit } from '../units/units';
import { contextAt, heatColor } from './context';
import { analyzeLine, numberAsText, type Item } from './lineStats';

const line = (vals: Item['value'][], units: (string | null)[] = []): Item[] =>
  vals.map((value, i) => ({ key: `A${i + 1}`, value, unit: units[i] ? parseUnit(units[i]!) ?? undefined : undefined }));

describe('a line of data', () => {
  it('ranks the numbers on the heat scale and skips the title', () => {
    const { marks, summary } = analyzeLine(line(['Carga', 10, 30, 20]));
    expect(marks.get('A1')).toBeUndefined();
    expect(marks.get('A2')?.heat).toBe(0);
    expect(marks.get('A3')?.heat).toBe(1);
    expect(marks.get('A4')?.heat).toBe(0.5);
    expect(summary).toMatchObject({ count: 3, min: 10, median: 20, max: 30 });
  });

  it('finds a value far from the rest, and a power of ten away', () => {
    const far = analyzeLine(line([12, 11, 13, 12, 95, 12.5, 11.5]));
    expect(far.marks.get('A5')?.flag).toBe('outlier');
    expect(far.summary.flags).toHaveLength(1);
    const scale = analyzeLine(line([2.1, 2.3, 2.2, 2300, 2.4]));
    expect(scale.marks.get('A4')?.why).toMatch(/1000 veces más grande/);
  });

  it('marks gaps, text among numbers and numbers kept as text', () => {
    const { marks } = analyzeLine(line(['Peso', 5, null, 7, '6,5', 'ver nota', 8]));
    expect(marks.get('A3')?.flag).toBe('empty');
    expect(marks.get('A5')?.why).toMatch(/número guardado como texto/);
    expect(marks.get('A6')?.flag).toBe('text');
    expect(numberAsText('1.200,50')).toBe(true);
    expect(numberAsText('hola')).toBe(false);
  });

  it('marks a missing unit, another quantity and another scale', () => {
    const { marks } = analyzeLine(line([10, 12, 11, 9, 13, 14], ['kN', 'kN', null, 'kN·m', 'N', 'kN']));
    expect(marks.get('A3')?.flag).toBe('unit-missing');
    expect(marks.get('A4')?.flag).toBe('unit-other');
    expect(marks.get('A5')?.flag).toBe('unit-scale');
  });
});

describe('context of a cell', () => {
  it('reads the row and the column inside the block of data', () => {
    let wb = newWorkbook('Datos');
    const id = wb.sheets[0].id;
    const rows = [['Mes', 'Ventas', 'Costos'], ['Ene', '100', '60'], ['Feb', '110', '65'], ['Mar', '9000', '62'], ['Abr', '105', '']];
    rows.forEach((row, r) => row.forEach((raw, c) => (wb = applyEdit(wb, { type: 'setCell', sheetId: id, key: `${'ABC'[c]}${r + 1}`, raw }))));
    wb = applyEdit(wb, { type: 'setCell', sheetId: id, key: 'E9', raw: '5' }); // far away: not part of the block
    const values = Object.fromEntries(Object.entries(wb.sheets[0].cells).map(([k, c]) => [k, Number.isNaN(Number(c.raw)) || c.raw === '' ? c.raw || null : Number(c.raw)]));
    const ctx = contextAt(wb.sheets[0], values, undefined, 3, 1); // B4
    expect(ctx.column.title).toBe('Ventas');
    expect(ctx.column.summary.count).toBe(4);
    expect(ctx.marks.get('B4')?.flag).toBe('outlier');
    expect(ctx.marks.has('E9')).toBe(false);
    expect(ctx.row.label).toBe('Fila 4');
    expect(ctx.row.record).toBeUndefined(); // Ventas and Costos are alike: 100s
  });

  it('leaves alone a row that mixes quantities (a record)', () => {
    let wb = newWorkbook('Ensayos');
    const id = wb.sheets[0].id;
    const rows = [['Ensayo', 'Carga', 'Largo'], ['E1', '12 kN', '2 m'], ['E2', '11 kN', '2,1 m'], ['E3', '13 kN', '1,9 m']];
    rows.forEach((row, r) => row.forEach((raw, c) => (wb = applyEdit(wb, { type: 'setCell', sheetId: id, key: `${'ABC'[c]}${r + 1}`, raw }))));
    const units = Object.fromEntries(['B2', 'B3', 'B4'].map((k) => [k, parseUnit('kN')!]).concat(['C2', 'C3', 'C4'].map((k) => [k, parseUnit('m')!])));
    const values = { A1: 'Ensayo', B1: 'Carga', C1: 'Largo', A2: 'E1', B2: 12, C2: 2, A3: 'E2', B3: 11, C3: 2.1, A4: 'E3', B4: 13, C4: 1.9 };
    const ctx = contextAt(wb.sheets[0], values, units, 2, 1);
    expect(ctx.row.record).toBe(true);
    expect(ctx.marks.has('C3')).toBe(false);
    expect(ctx.column.record).toBeUndefined();
    expect(heatColor(0, 1)).toBe('rgba(44, 123, 182, 1)');
  });
});

describe('the data side of the audit', () => {
  it('reports values far from their column, numbers kept as text and unit mix-ups', async () => {
    const { evaluateWorkbook } = await import('../engine/evaluate');
    const { inferUnits } = await import('../units/infer');
    const { auditData } = await import('./auditData');
    const wb = newWorkbook();
    const raw: Record<string, string> = {
      A1: 'Carga', A2: '12', A3: '11', A4: '13', A5: '1200', A6: '12', A7: "'14",
      C1: 'Fuerza', C2: '5', C3: '6', C4: '4', C5: '7', C6: '=C2+D2', D2: '3',
    };
    const unit: Record<string, string> = { C2: 'kN', C3: 'kN', C4: 'kN', D2: 'kN*m' };
    wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, unit[k] ? { raw: v, fmt: { unit: unit[k] } } : { raw: v }]));
    const findings = auditData(wb, evaluateWorkbook(wb), inferUnits(wb));
    const kinds = findings.map((f) => `${f.kind}:${f.key}`);
    expect(kinds).toContain('outlier:A5');
    expect(kinds).toContain('as-text:A7');
    expect(kinds).toContain('units:C5');
    expect(findings.find((f) => f.key === 'C6')?.detail).toMatch(/no son la misma magnitud/);
  });
});

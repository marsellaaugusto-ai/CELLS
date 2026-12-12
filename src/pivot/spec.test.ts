import { describe, expect, it } from 'vitest';
import { toKey } from '../model/address';
import type { Value } from '../model/types';
import { fieldsOf, pivotFormula, pivotPreview, readPivot, suggest, type PivotSpec } from './spec';

const TABLE = [
  ['Zona', 'Producto', 'Mes', 'Ventas'],
  ['Norte', 'Tornillo', 'ene', 10],
  ['Sur', 'Tuerca', 'ene', 4],
  ['Norte', 'Tuerca', 'feb', 6],
];
const values: Record<string, Value> = {};
TABLE.forEach((r, i) => r.forEach((v, j) => (values[toKey(i, j)] = v)));
const source = { r0: 0, c0: 0, r1: 3, c1: 3 };

describe('pivot spec', () => {
  it('finds the fields and proposes a first table', () => {
    const fields = fieldsOf(values, source);
    expect(fields.map((f) => `${f.name}${f.numeric ? '#' : ''}`)).toEqual(['Zona', 'Producto', 'Mes', 'Ventas#']);
    expect(suggest('Datos', source, fields)).toMatchObject({ rows: [0], values: [3], fn: 'SUM' });
  });

  it('writes the formula and reads it back', () => {
    const spec: PivotSpec = { sheet: 'Datos', source, rows: [0, 2], cols: [], values: [3], fn: 'AVERAGE', totals: 2, sort: 'values-desc' };
    const f = pivotFormula(spec, 'Resumen');
    expect(f).toBe('=AGRUPARPOR(ELEGIRCOLS(Datos!A1:C4; 1; 3); Datos!D1:D4; PROMEDIO; 3; 2; -3)');
    expect(readPivot(f, 'Resumen')).toEqual({ ...spec, source: { r0: 0, r1: 3, c0: 0, c1: 3 } });
    const across: PivotSpec = { ...spec, rows: [1], cols: [2], fn: 'SUM', totals: 1, sort: 'fields' };
    const g = pivotFormula(across, 'Datos');
    expect(g).toBe('=PIVOTARPOR(B1:B4; C1:C4; D1:D4; SUMA; 3; 1; 1; 1; 1)');
    expect(readPivot(g, 'Datos')).toMatchObject({ rows: [1], cols: [2], values: [3], fn: 'SUM', sheet: 'Datos' });
    expect(readPivot('=SUMA(A1:A3)', 'Datos')).toBeNull();
  });

  it('previews what the formula will show', () => {
    const spec: PivotSpec = { sheet: 'Datos', source, rows: [0], cols: [], values: [3], fn: 'SUM', totals: 1, sort: 'fields' };
    expect(pivotPreview(spec, values)).toEqual([['Zona', 'Ventas'], ['Norte', 16], ['Sur', 4], ['Total', 20]]);
  });
});

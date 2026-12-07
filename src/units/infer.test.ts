import { describe, expect, it } from 'vitest';
import { newWorkbook, type Workbook } from '../model/types';
import { hasUnits, inferUnits } from './infer';

/** A sheet from { key: [raw, unit?] }. */
function book(cells: Record<string, [string, string?]>): { wb: Workbook; id: string } {
  const wb = newWorkbook();
  const s = wb.sheets[0];
  s.cells = Object.fromEntries(Object.entries(cells).map(([k, [raw, unit]]) => [k, { raw, ...(unit ? { fmt: { unit } } : {}) }]));
  return { wb, id: s.id };
}

describe('units of formulas', () => {
  it('works them out from the cells: kN·m, kN·m/m³ is kPa, m/s', () => {
    const { wb, id } = book({
      A1: ['12', 'kN'], A2: ['2,5', 'm'], A3: ['=A1*A2'],
      B1: ['100', 'm'], B2: ['9,58', 's'], B3: ['=B1/B2'],
      C1: ['=A3/A2^3'], C2: ['=RAIZ(A2*A2)'], C3: ['=SUMA(B1;B1)*2'],
    });
    const r = inferUnits(wb);
    expect(r.units[id].A3.label).toBe('kN·m');
    expect(r.units[id].B3.label).toBe('m/s');
    expect(r.units[id].C1.label).toBe('kN·m/m³');
    expect(r.units[id].C2.dim).toEqual(r.units[id].A2.dim);
    expect(r.units[id].C3.label).toBe('m');
    expect(r.issues[id]).toBeUndefined();
  });

  it('finds adding different quantities, and the same quantity in different scales', () => {
    const { wb, id } = book({
      A1: ['3', 'm'], A2: ['4', 's'], A3: ['=A1+A2'],
      B1: ['1', 'm'], B2: ['20', 'cm'], B3: ['=B1+B2'],
      C1: ['=CONVERTIR(B2;"cm";"m")+B1'],
      D1: ['=SENO(A1)'], D2: ['=SI(A1>0;A1;A2)'],
    });
    const r = inferUnits(wb);
    expect(r.issues[id].A3).toContain('no son la misma magnitud');
    expect(r.issues[id].B3).toContain('distinta escala');
    expect(r.issues[id].C1).toBeUndefined();
    expect(r.units[id].C1.label).toBe('m');
    expect(r.issues[id].D1).toContain('sin unidad');
    expect(r.issues[id].D2).toContain('SI');
  });

  it('checks a formula against the unit its cell says', () => {
    const { wb, id } = book({ A1: ['12', 'kN'], A2: ['2', 'm'], A3: ['=A1*A2', 'kN·m'], A4: ['=A1*A2', 'N·m'], A5: ['=A1*A2', 'kN'] });
    const r = inferUnits(wb);
    expect(r.issues[id].A3).toBeUndefined();
    expect(r.issues[id].A4).toContain('escala');
    expect(r.issues[id].A5).toContain('la celda dice kN');
  });

  it('leaves books and cells without units alone', () => {
    const { wb, id } = book({ A1: ['3'], A2: ['=A1*2+1'], B1: ['5', 'kg'], B2: ['=B1*2+1'] });
    expect(hasUnits(wb)).toBe(true);
    const r = inferUnits(wb);
    expect(r.units[id].A2).toBeUndefined();
    expect(r.units[id].B2.label).toBe('kg');
    expect(r.issues[id]).toBeUndefined();
    expect(hasUnits(book({ A1: ['1'] }).wb)).toBe(false);
  });
});

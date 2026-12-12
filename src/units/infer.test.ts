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

describe('units from headers', () => {
  it('reads the unit a header names', async () => {
    const { unitInHeader } = await import('./headers');
    expect(unitInHeader('Carga [kN]')?.label).toBe('kN');
    expect(unitInHeader('Luz (m)')?.label).toBe('m');
    expect(unitInHeader('Tensión en MPa')?.label).toBe('MPa');
    expect(unitInHeader('Alumno(s)')).toBeNull();
    expect(unitInHeader('Notas (opcional)')).toBeNull();
    expect(unitInHeader('Cargas en total')).toBeNull();
  });

  it('checks formulas over columns whose units are only in the header', async () => {
    const { newWorkbook } = await import('../model/types');
    const { hasUnits, inferUnits } = await import('./infer');
    const wb = newWorkbook();
    wb.sheets[0].cells = {
      A1: { raw: 'Carga [kN]' }, A2: { raw: '10' }, A3: { raw: '12' },
      B1: { raw: 'Luz (m)' }, B2: { raw: '4' }, B3: { raw: '5' },
      C1: { raw: 'Suma' }, C2: { raw: '=A2+B2' },
      D1: { raw: 'Momento [kN*m]' }, D2: { raw: '=A2*B2' }, D3: { raw: '=A3+B3' },
    };
    expect(hasUnits(wb)).toBe(true);
    const u = inferUnits(wb);
    const id = wb.sheets[0].id;
    expect(u.issues[id].C2).toMatch(/no son la misma magnitud/);
    expect(u.issues[id].D2).toBeUndefined();
    expect(u.issues[id].D3).toBeTruthy();
  });
});

describe('kinds, logarithmic units and constants in formulas', () => {
  const run = async (cells: Record<string, [string, string?]>) => {
    const { newWorkbook } = await import('../model/types');
    const { inferUnits } = await import('./infer');
    const wb = newWorkbook();
    wb.sheets[0].cells = Object.fromEntries(Object.entries(cells).map(([k, [raw, unit]]) => [k, unit ? { raw, fmt: { unit } } : { raw }]));
    const u = inferUnits(wb);
    return { issues: u.issues[wb.sheets[0].id] ?? {}, units: u.units[wb.sheets[0].id] ?? {} };
  };

  it('catches a moment added to an energy, and rad/s added to Hz', async () => {
    const r = await run({ A1: ['5', 'kN*m'], A2: ['3', 'kJ'], A3: ['=A1+A2'], B1: ['2', 'rad/s'], B2: ['1', 'Hz'], B3: ['=B1+B2'] });
    expect(r.issues.A3).toMatch(/momento \(kN·m\) con energía \(kJ\)/);
    expect(r.issues.B3).toMatch(/2π/);
  });

  it('warns when levels in dB or pH are added or averaged as numbers', async () => {
    const r = await run({ A1: ['60', 'dBA'], A2: ['60', 'dBA'], A3: ['=A1+A2'], A4: ['=PROMEDIO(A1:A2)'], B1: ['3', 'dB'], B2: ['=B1+B1'], C1: ['7', 'pH'], C2: ['=SUMA(C1:C1)'] });
    expect(r.issues.A3).toMatch(/63/);
    expect(r.issues.A4).toMatch(/10·LOG10\(PROMEDIO/);
    expect(r.issues.B2).toBeUndefined();
    expect(r.issues.C2).toMatch(/pH/);
  });

  it('knows the units of physical constants', async () => {
    const r = await run({ A1: ['70', 'kg'], A2: ['=A1*CONSTANTE("g")', 'kN'], A3: ['=A1+CONSTANTE("g")'] });
    expect(r.issues.A2).toMatch(/escala/);
    expect(r.issues.A3).toMatch(/no son la misma magnitud/);
  });
});

describe('CONSTANTE', () => {
  it('gives the value of a constant, minding case', async () => {
    const { newWorkbook } = await import('../model/types');
    const { evaluateWorkbook } = await import('../engine/evaluate');
    const wb = newWorkbook();
    wb.sheets[0].cells = { A1: { raw: '=CONSTANTE("g")' }, A2: { raw: '=CONSTANTE("G")' }, A3: { raw: '=CONSTANTE("nada")' } };
    const v = evaluateWorkbook(wb).values[wb.sheets[0].id];
    expect(v.A1).toBe(9.80665);
    expect(v.A2).toBe(6.6743e-11);
    expect(v.A3).toEqual({ error: '#N/A' });
  });
});

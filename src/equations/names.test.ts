import { describe, expect, it } from 'vitest';
import { newWorkbook } from '../model/types';
import { evaluateWorkbook } from '../engine/evaluate';
import { applyEdit } from '../state/workbook';
import { colVarId, nameOf, symbolFromHeader, symbolToTex } from './names';

describe('variable names', () => {
  it('reads symbols from typical headers', () => {
    expect(symbolFromHeader('J=b*h3/12(m4)')).toBe('J');
    expect(symbolFromHeader('X=(h+d)/2 (m)')).toBe('X');
    expect(symbolFromHeader('b (m)')).toBe('b');
    expect(symbolFromHeader('bm (m)')).toBe('bm');
    expect(symbolFromHeader('x₀')).toBe('x_0');
    expect(symbolFromHeader("f'(x), con símbolos")).toBe("f'");
    expect(symbolFromHeader('a (la primitiva empieza acá)')).toBe('a');
    expect(symbolFromHeader('∫ de a a x₀')).toBeNull();
    expect(symbolFromHeader('Altura del alma h')).toBe('h');
    expect(symbolFromHeader('Altura del alma h')).toBe('h');
    expect(symbolFromHeader('PIEZAS SUPERFICIE EN PLANTA')).toBeNull();
  });
  it('writes symbols as LaTeX', () => {
    expect(symbolToTex('J_alma')).toBe('J_{alma}');
    expect(symbolToTex('Kzt')).toBe('K_{zt}');
    expect(symbolToTex('alfa')).toBe('\\alpha');
    expect(symbolToTex("x'")).toBe("x'");
  });
  it('prefers the dictionary, then the column, then the header', () => {
    let wb = newWorkbook();
    const s = wb.sheets[0];
    s.cells = { B2: { raw: 'ANCHO DEL ALMA' }, B3: { raw: 'b (m)' }, B4: { raw: '0,2' }, C3: { raw: 'Total' }, C4: { raw: '=B4*2' } };
    const values = { B2: 'ANCHO DEL ALMA', B3: 'b (m)', B4: 0.2, C3: 'Total', C4: 0.4 };
    expect(nameOf(wb, s, values, 'B4')).toEqual({ symbol: 'b', label: 'ANCHO DEL ALMA · b (m)', source: 'header' });
    expect(nameOf(wb, s, values, 'C4').source).toBe('address');
    wb = applyEdit(wb, { type: 'setVar', id: colVarId(s.id, 'C4'), def: { symbol: 'T_total', label: 'Total (kN)' } });
    expect(nameOf(wb, wb.sheets[0], values, 'C4')).toEqual({ symbol: 'T_{total}', label: 'Total (kN)', source: 'column' });
  });

  it('a function typed above is not a header: the row label names the cell', () => {
    const wb = newWorkbook('Derivadas');
    const raw: Record<string, string> = { A4: 'f(x)', B4: 'x sen(x)', A5: 'a (la primitiva empieza acá)', B5: '0', A6: 'x₀', B6: '2' };
    const sheet = wb.sheets[0];
    sheet.cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
    const values = evaluateWorkbook(wb).values[sheet.id];
    expect(nameOf(wb, sheet, values, 'B5').symbol).toBe('a');
    expect(nameOf(wb, sheet, values, 'B6').symbol).toBe('x_{0}');
  });
});

describe('headers that are only a unit', () => {
  it('are not names: the header above them is', async () => {
    const { isUnitHeader } = await import('./names');
    for (const u of ['ton/m2', 'N/m2', 'kN·m', '(kN)', 'm/seg', 'MPa', '°C', 'kg/m³']) expect(isUnitHeader(u)).toBe(true);
    for (const n of ['m', 'J', 'V', 'Kd', 'Wi', 'p conj', 'Total', 'alfa', 'qz']) expect(isUnitHeader(n)).toBe(false);
    const wb = newWorkbook('Viento');
    const sheet = wb.sheets[0];
    sheet.cells = { S3: { raw: 'p conj' }, S4: { raw: 'ton/m2' }, S5: { raw: '0,15' } };
    const values = evaluateWorkbook(wb).values[sheet.id];
    expect(nameOf(wb, sheet, values, 'S5').symbol).not.toMatch(/on/);
  });
});

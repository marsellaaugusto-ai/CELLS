import { describe, expect, it } from 'vitest';
import type { Workbook } from '../model/types';
import { evaluateWorkbook } from './evaluate';

function calc(cells: Record<string, string>) {
  const wb: Workbook = { id: 'b', name: 'b', updatedAt: '', sheets: [{ id: 's', name: 'Hoja 1', rows: 100, cols: 26, cells: Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }])) }] };
  const ev = evaluateWorkbook(wb);
  return { v: ev.values.s, note: (k: string) => ev.notes?.get(`s!${k}`) };
}

describe('DERIVAR, DERIVADA, INTEGRAR, EVALUAR in the sheet', () => {
  it('values', () => {
    const { v } = calc({
      A1: '=DERIVAR("x^3"; 2)',
      A2: '=DERIVADA("x^2 sen(x)")',
      A3: '=INTEGRAR("e^(-x^2)"; "-inf"; "inf")',
      A4: '=EVALUAR(DERIVADA("x^4"; 2); 2)',
      A5: '=DERIVAR("t^2"; 3)',
      A6: '=INTEGRAR("sen(x)"; 0; PI())',
      A7: '=DERIVAR("x^3"; 2; 2)',
    });
    expect(v.A1 as number).toBeCloseTo(12, 9);
    expect(v.A2).toBe('2x·sen(x) + x²·cos(x)');
    expect(v.A3 as number).toBeCloseTo(Math.sqrt(Math.PI), 9);
    expect(v.A4 as number).toBeCloseTo(48, 9);
    expect(v.A5 as number).toBeCloseTo(6, 9);
    expect(v.A6 as number).toBeCloseTo(2, 12);
    expect(v.A7 as number).toBeCloseTo(12, 6);
  });

  it('reads cells named in the function, after they are calculated', () => {
    const { v } = calc({ B1: '=2+1', A1: '=DERIVAR("B1·x^2"; 1)', A2: '=INTEGRAR("x"; 0; B1)', A3: '=DERIVADA("B1·x^2")' });
    expect(v.A1 as number).toBeCloseTo(6, 9);
    expect(v.A2 as number).toBeCloseTo(4.5, 12);
    expect(v.A3).toBe('2B1·x');
  });

  it('notes on the cell', () => {
    const r = calc({ A1: '=DERIVAR("abs(x)"; 0)', A2: '=INTEGRAR("1/x"; 0; 1)', A3: '=DERIVAR("1/x"; 0)', A4: '=DERIVAR("x^"; 1)', A5: '=INTEGRAR("1/raiz(x)"; 0; 1)' });
    expect(r.v.A1).toEqual({ error: '#NUM!' });
    expect(r.note('A1')).toMatch(/pico/);
    expect(r.v.A2).toEqual({ error: '#NUM!' });
    expect(r.note('A2')).toMatch(/diverge/);
    expect(r.v.A3).toEqual({ error: '#DIV/0!' });
    expect(r.note('A3')).toMatch(/asíntota/);
    expect(r.v.A4).toEqual({ error: '#VALUE!' });
    expect(r.note('A4')).toBeTruthy();
    expect(r.v.A5 as number).toBeCloseTo(2, 7);
  });

  it('the variable may come before the number, and wrong numbers say why', () => {
    const { v, note } = calc({
      A1: '=EVALUAR("x^2"; "x"; 3)',
      A2: '=DERIVADA("t^3"; "t"; 2)',
      A3: '=INTEGRAR("x"; "a"; 1)',
      A4: '=INTEGRAR("sen(x)/x"; 0; "inf")',
    });
    expect(v.A1).toBe(9);
    expect(v.A2).toBe('6t');
    expect(note('A3')).toMatch(/«a» no es un número/);
    expect(note('A4')).toMatch(/si oscila/);
  });
});


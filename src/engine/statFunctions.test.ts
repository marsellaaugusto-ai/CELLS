import { expect, it } from 'vitest';
import type { Workbook } from '../model/types';
import { evaluateWorkbook } from './evaluate';

const book = (cells: Record<string, string>): Workbook => ({
  id: 'b', name: 'b', updatedAt: '',
  sheets: [{ id: 's', name: 'H', rows: 200, cols: 26, cells: Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }])) }],
});

it('statistics in the sheet: seeded draws, tests, bootstrap and fitted distributions', () => {
  const cells: Record<string, string> = {
    A1: '=ALEATORIO.SEMILLA(40; 7; "normal"; 10; 2)',
    B1: '=SHAPIRO.WILK(A1:A40)',
    B2: '=PROMEDIO(A1:A40)',
    C1: '=ALEATORIO.SEMILLA(40; 7; "normal"; 10; 2)',
    D1: '=BOOTSTRAP.IC(A1:A40; "media")',
    D3: '=AJUSTAR.DISTRIBUCION(A1:A40)',
    R1: '=HIPERCUBO.LATINO(4; 2; 1)',
    K1: '1', K2: '2', K3: '3', L1: '2', L2: '4', L3: '9',
    M1: '=SPEARMAN(K1:K3; L1:L3)',
    M2: '=ANOVA.UN.FACTOR(K1:L3)',
    N1: '20', O1: '15', N2: '10', O2: '25',
    M3: '=PRUEBA.CHI.INDEPENDENCIA(N1:O2)',
    P1: '2', Q1: '1', P2: '1', Q2: '3',
    M4: '=PRUEBA.CHI.INDEPENDENCIA(P1:Q2)',
    M5: '=ALEATORIO.SEMILLA(3; 1; "binomial")',
  };
  const ev = evaluateWorkbook(book(cells));
  const v = ev.values.s;
  expect(v.A1).toBe(v.C1);
  expect(v.A40).toBe(v.C40);
  expect(v.B1 as number).toBeGreaterThan(0.05);
  expect(Math.abs((v.B2 as number) - 10)).toBeLessThan(1);
  expect(v.D1 as number).toBeLessThan(v.B2 as number);
  expect(v.E1 as number).toBeGreaterThan(v.B2 as number);
  expect(v.D3).toBe('Distribución');
  expect(typeof v.D4).toBe('string');
  expect(v.F4).toBe(0);
  expect(v.M1).toBeCloseTo(1, 12);
  expect(v.M2 as number).toBeGreaterThan(0);
  expect(v.M3 as number).toBeCloseTo(0.0157253, 6);
  expect(ev.notes?.get('s!M4')).toMatch(/menos de 5/);
  expect(v.M5).toHaveProperty('error');
  expect(ev.notes?.get('s!M5')).toMatch(/binomial/);
  for (const k of ['R1', 'S1', 'R4', 'S4']) expect(v[k], JSON.stringify([k, v[k], ev.notes?.get('s!B3')])).toBeTypeOf('number');
});

import { expect, it } from 'vitest';
import type { Workbook } from '../model/types';
import { evaluateWorkbook } from './evaluate';

function calc(cells: Record<string, string>) {
  const wb: Workbook = { id: 'b', name: 'b', updatedAt: '', sheets: [{ id: 's', name: 'Hoja 1', rows: 100, cols: 26, cells: Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }])) }] };
  const ev = evaluateWorkbook(wb);
  return { v: ev.values.s, note: (k: string) => ev.notes?.get(`s!${k}`) };
}

it('derivatives of data spill in the shape of the data', () => {
  const cells: Record<string, string> = {};
  for (let i = 1; i <= 6; i++) {
    cells[`A${i}`] = String(i * 0.5);
    cells[`B${i}`] = `=A${i}^2`;
  }
  cells.C1 = '=DERIVADA.DATOS(B1:B6; A1:A6)';
  cells.D1 = '=INTEGRAR.DATOS(B1:B6; A1:A6)';
  cells.E1 = '=DERIVADA.PARCIAL(A1:B6; "y"; 1; 1; 0,5)';
  cells.G1 = '=ESTABILIDAD.CALOR(1; 0,006; 0,1)';
  cells.G2 = '=DERIVADA.DATOS(A1:B6)';
  const { v, note } = calc(cells);
  for (let i = 1; i <= 6; i++) expect(v[`C${i}`] as number).toBeCloseTo(i, 9);
  // Trapezoids: ∫ x² from 0,5 to 3 is 8,958; trapezoids with h = 0,5 overshoot by h²/12·∫f'' = 0,104.
  expect(v.D1 as number).toBeCloseTo(9.0625, 12);
  expect(v.E3 as number).toBeCloseTo(1, 9);
  expect(v.F3 as number).toBeCloseTo(3, 9);
  expect(v.G1 as number).toBeCloseTo(0.6, 12);
  expect(note('G1')).toMatch(/Inestable/);
  expect(v.G2).toEqual({ error: '#VALUE!' });
  expect(note('G2')).toMatch(/una sola fila o una sola columna/);
});

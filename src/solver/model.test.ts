import { describe, expect, it } from 'vitest';
import { newWorkbook, type Workbook } from '../model/types';
import { applyEdit } from '../state/workbook';
import { buildProblem, emptySpec, keysOf, type SolverSpec } from './model';
import { solveNow } from './solve';

/** Two products: 3 and 5 of profit; hours of three machines (4, 12, 18 available). */
function factory(): Workbook {
  let wb = newWorkbook('Fábrica');
  const id = wb.sheets[0].id;
  const set = (key: string, raw: string) => (wb = applyEdit(wb, { type: 'setCell', sheetId: id, key, raw }));
  set('B1', '0'); set('C1', '0'); // cantidades
  set('B2', '3'); set('C2', '5'); // ganancia por unidad
  set('D2', '=SUMAPRODUCTO(B1:C1;B2:C2)');
  set('B4', '1'); set('C4', '0'); set('D4', '=SUMAPRODUCTO($B$1:$C$1;B4:C4)'); set('E4', '4');
  set('B5', '0'); set('C5', '2'); set('D5', '=SUMAPRODUCTO($B$1:$C$1;B5:C5)'); set('E5', '12');
  set('B6', '3'); set('C6', '2'); set('D6', '=SUMAPRODUCTO($B$1:$C$1;B6:C6)'); set('E6', '18');
  return wb;
}

const spec = (wb: Workbook, p: Partial<SolverSpec>): SolverSpec => ({ ...emptySpec(wb.sheets[0].id, 'D2'), vars: 'B1:C1', ...p });

describe('solver model', () => {
  it('reads ranges separated by ; or ,', () => {
    expect(keysOf('B1:C1; E2,b3')).toEqual(['B1', 'C1', 'E2', 'B3']);
    expect(keysOf('nada')).toBeNull();
  });

  it('solves a production mix written on the sheet', () => {
    const wb = factory();
    const built = buildProblem(wb, spec(wb, { constraints: [{ left: 'D4:D6', op: '<=', right: 'E4:E6' }] }));
    if (typeof built === 'string') throw new Error(built);
    expect(built.conditions).toHaveLength(3);
    const r = solveNow(built.problem);
    expect(r.method).toBe('linear');
    expect(r.x).toEqual([2, 6]);
    expect(r.obj).toBe(36);
  });

  it('applies whole-number conditions and a number on the right', () => {
    const wb = factory();
    const built = buildProblem(wb, spec(wb, { constraints: [{ left: 'D6', op: '<=', right: '17' }, { left: 'D5', op: '<=', right: '11' }, { left: 'B1:C1', op: 'int', right: '' }] }));
    if (typeof built === 'string') throw new Error(built);
    const r = solveNow(built.problem);
    expect(r.x.every(Number.isInteger)).toBe(true);
    expect(3 * r.x[0] + 2 * r.x[1]).toBeLessThanOrEqual(17);
    expect(r.obj).toBe(3 * r.x[0] + 5 * r.x[1]);
    expect(r.x).toEqual([2, 5]); // the LP optimum (2⅓, 5½) isn't whole
  });

  it('says what is wrong with the setup', () => {
    const wb = factory();
    expect(buildProblem(wb, spec(wb, { objective: 'B2' }))).toMatch(/no tiene una fórmula/);
    expect(buildProblem(wb, spec(wb, { vars: 'D4' }))).toMatch(/tiene una fórmula/);
    expect(buildProblem(wb, spec(wb, { constraints: [{ left: 'E4', op: 'int', right: '' }] }))).toMatch(/no es una de las celdas/);
    expect(buildProblem(wb, spec(wb, { constraints: [{ left: 'D4:D6', op: '<=', right: 'E4:E5' }] }))).toMatch(/misma cantidad/);
  });
});

describe('the Optimización example', () => {
  it('comes with a setup the solver answers exactly', async () => {
    const { optimization } = await import('../examples/optimize');
    const wb = optimization();
    const built = buildProblem(wb, wb.solver!);
    if (typeof built === 'string') throw new Error(built);
    const r = solveNow(built.problem);
    expect(r.status).toBe('optimal');
    expect(r.x).toEqual([3, 7, 37]);
    expect(r.obj).toBe(4090);
  });

  it('finds the can whose height is its diameter', async () => {
    const { optimization } = await import('../examples/optimize');
    const wb = optimization();
    const built = buildProblem(wb, { ...emptySpec(wb.sheets[1].id, 'B8'), sense: 'min', vars: 'B5' });
    if (typeof built === 'string') throw new Error(built);
    const r = solveNow(built.problem);
    expect(r.method).toBe('nonlinear');
    expect(r.x[0]).toBeCloseTo(Math.cbrt(1000 / (2 * Math.PI)), 3);
  });
});

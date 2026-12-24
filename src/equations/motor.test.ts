import { describe, expect, it } from 'vitest';
import { escenaDesdeCells } from '../vendor/motor-esquemas';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook, type Workbook } from '../model/types';
import { spacetime } from '../examples/physics';
import { diagramCells } from './motor';
import { buildDag, type DagCell } from './dag';
import type { Finding } from './audit';

const motorCells = (wb: Workbook, values: ReturnType<typeof evaluateWorkbook>['values'], roots: DagCell[], o: { depth: number; maxFormulas: number; findings?: Finding[] }) => {
  const dag = buildDag(wb, values, roots, { depth: o.depth, maxFormulas: o.maxFormulas })!;
  return Object.assign(diagramCells(wb, values, dag, { findings: o.findings }), { cut: dag.cut });
};

/** The moment of inertia block from the tower workbook (the same one dag.test.ts uses). */
function tabique(): Workbook {
  const wb = newWorkbook('Torre');
  const raw: Record<string, string> = {
    B3: 'b (m)', C3: 'h (m)', D3: 'J=b*h3/12(m4)', E3: 'bm (m)', F3: 'd (m)', G3: 'X=(h+d)/2 (m)', H3: 'J=b*d3/12+b*d*x2',
    B4: '0.2', C4: '3', D4: '=B4*POWER(C4,3)/12', E4: '1', F4: '0.2', G4: '=(C4+F4)/2', H4: '=E4*POWER(F4,3)/12+E4*F4*POWER(G4,2)',
    I4: '=D4+H4',
  };
  wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
  return wb;
}

describe('cells for the schematic engine', () => {
  it('takes the chosen cell, the formulas that feed it and the data they read', () => {
    const wb = spacetime();
    const sheetId = wb.sheets[0].id;
    const s = motorCells(wb, evaluateWorkbook(wb).values, [{ sheetId, key: 'B12' }], { depth: 3, maxFormulas: 30 });
    const keys = s.celdas.map((c) => c.clave).sort();
    expect(keys).toEqual(['B12', 'B5', 'B6', 'B7', 'B8']);
    const rs = s.celdas.find((c) => c.clave === 'B7')!;
    expect(rs.simbolo).toBe('r_s'); // as typed in the dictionary, not LaTeX
    expect(rs.formula).toBeDefined();
    expect(rs.valor).toBe(2);
  });

  it('the engine draws them: one card per formula, one datum per number', () => {
    const wb = spacetime();
    const sheetId = wb.sheets[0].id;
    const e = escenaDesdeCells(motorCells(wb, evaluateWorkbook(wb).values, [{ sheetId, key: 'B12' }], { depth: 3, maxFormulas: 30 }));
    expect(e.tarjetas.map((t) => t.celda?.ref).sort()).toEqual(['B12', 'B7', 'B8']);
    expect(e.datos).toHaveLength(2);
  });

  it('names from headers, and two cells with the same name told apart by their column', () => {
    const wb = tabique();
    const sheetId = wb.sheets[0].id;
    const s = motorCells(wb, evaluateWorkbook(wb).values, [{ sheetId, key: 'I4' }], { depth: 3, maxFormulas: 20 });
    const sym = (k: string) => s.celdas.find((c) => c.clave === k)?.simbolo;
    expect(sym('D4')).toBe('J_D');
    expect(sym('H4')).toBe('J_H');
    expect(sym('G4')).toBe('X');
    expect(sym('I4')).toBeUndefined(); // no name: the engine writes its address
  });

  it('stops at the depth and counts what was left out', () => {
    const wb = tabique();
    const sheetId = wb.sheets[0].id;
    const s = motorCells(wb, evaluateWorkbook(wb).values, [{ sheetId, key: 'I4' }], { depth: 0, maxFormulas: 20 });
    expect(s.celdas.filter((c) => c.formula).map((c) => c.clave)).toEqual(['I4']);
    expect(s.cut).toBe(2);
  });

  it('marks the audit findings on their cells', () => {
    const wb = spacetime();
    const sheetId = wb.sheets[0].id;
    const s = motorCells(wb, evaluateWorkbook(wb).values, [{ sheetId, key: 'B7' }], {
      depth: 3, maxFormulas: 30,
      findings: [{ kind: 'constant', severity: 'warn', sheetId, key: 'B7', title: 'Un número escrito dentro de la fórmula', detail: '' }],
    });
    expect(s.celdas.find((c) => c.clave === 'B7')?.hallazgos).toEqual([{ severidad: 'aviso', texto: 'Un número escrito dentro de la fórmula' }]);
  });
});

describe('formulas that read each other', () => {
  it('the reference that closes the loop goes by its name, and the engine draws it', () => {
    const wb = newWorkbook('Ciclo');
    wb.calc = { on: true, maxIterations: 100, maxChange: 0.001 };
    const raw: Record<string, string> = { A1: '=A2/2+1', A2: '=A1/2+1', A3: '=A1+A2' };
    wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
    const sheetId = wb.sheets[0].id;
    const s = motorCells(wb, evaluateWorkbook(wb).values, [{ sheetId, key: 'A3' }], { depth: 3, maxFormulas: 20 });
    expect(JSON.stringify(s.celdas.map((c) => c.formula))).toContain('"t":"ext"');
    expect(() => escenaDesdeCells(s)).not.toThrow();
  });
});

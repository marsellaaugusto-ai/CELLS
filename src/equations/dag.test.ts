import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook, type Workbook } from '../model/types';
import { buildDag } from './dag';

/** The moment of inertia block from the tower workbook ("J Tabiques paralelos", columns B to H). */
function tabique(): Workbook {
  const wb = newWorkbook('Torre');
  const raw: Record<string, string> = {
    B3: 'b (m)', C3: 'h (m)', D3: 'J=b*h3/12(m4)', E3: 'bm (m)', F3: 'd (m)', G3: 'X=(h+d)/2 (m)', H3: 'J=b*d3/12+b*d*x2',
    B4: '0.2', C4: '3', D4: '=B4*POWER(C4,3)/12', E4: '1', F4: '0.2', G4: '=(C4+F4)/2', H4: '=E4*POWER(F4,3)/12+E4*F4*POWER(G4,2)',
    I4: '=D4+H4', J4: '=I4/(C4-C4)',
  };
  wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
  return wb;
}

describe('buildDag', () => {
  it('draws a cell and the formulas that feed it, named from the headers', () => {
    const wb = tabique();
    const sheetId = wb.sheets[0].id;
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId, key: 'I4' }, { depth: 3, maxFormulas: 20 })!;
    const fs = dag.state.formulas as { name: string; lhs: string; tex: string }[];
    expect(fs.map((f) => f.lhs)).toEqual(['\\mathrm{I4}', 'J_{\\mathrm{D}}', 'J_{\\mathrm{H}}', 'X']);
    const byCell = Object.fromEntries(Object.entries(dag.formulaCell).map(([n, c]) => [c.key, fs.find((f) => f.name === n)!]));
    expect(byCell.D4.tex).toBe('\\frac{\\tangle{p0} \\cdot {\\tangle{p1}}^{3}}{12}');
    expect(byCell.H4.tex).toContain(`\\use{${byCell.G4.name}}`);
    expect(byCell.I4.tex).toBe(`\\use{${byCell.D4.name}} + \\use{${byCell.H4.name}}`);
    expect((dag.state.layers as string[][]).at(-1)).toEqual([byCell.I4.name]); // the root sits at the bottom
  });

  it('recalculates with Cells’ engine when a value is dragged', () => {
    const wb = tabique();
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: wb.sheets[0].id, key: 'I4' }, { depth: 3, maxFormulas: 20 })!;
    const root = Object.keys(dag.formulaCell).find((n) => dag.formulaCell[n].key === 'I4')!;
    const b = Object.keys(dag.paramCell).find((p) => dag.paramCell[p].key === 'B4')!;
    const before = (dag.state.outputs as Record<string, number>)[root];
    expect(before).toBeCloseTo((0.2 * 27) / 12 + 0.2 ** 3 / 12 + 0.2 * 1.6 ** 2);
    const after = dag.recompute({ ...(dag.state.values as Record<string, number>), [b]: 0.4 }).outputs[root]!;
    expect(after - before).toBeCloseTo((0.2 * 27) / 12);
  });

  it('stops at the depth limit and reports errors', () => {
    const wb = tabique();
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: wb.sheets[0].id, key: 'J4' }, { depth: 1, maxFormulas: 20 })!;
    expect(Object.keys(dag.formulaCell)).toHaveLength(2); // J4 and I4; D4 and H4 are beyond
    expect(dag.cut).toBe(2);
    expect(Object.values(dag.state.output_errors as Record<string, string>)).toContain('#DIV/0!');
  });
});

describe('ranges in the diagram', () => {
  it('lists the big ranges a formula reads, to chart their data', () => {
    const wb = newWorkbook('Suma');
    const cells: Record<string, string> = { E10: '=SUMA(E2:E8)+MAX(F2:F3)' };
    for (let r = 2; r <= 8; r++) cells[`E${r}`] = String(r);
    wb.sheets[0].cells = Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, { raw: v }]));
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: wb.sheets[0].id, key: 'E10' }, { depth: 3, maxFormulas: 20 })!;
    expect(dag.ranges.c0).toEqual([{ sheetId: wb.sheets[0].id, ref: 'E2:E8', keys: ['E2', 'E3', 'E4', 'E5', 'E6', 'E7', 'E8'] }]);
  });
});

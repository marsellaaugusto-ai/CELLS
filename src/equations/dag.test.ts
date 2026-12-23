import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook, type Workbook } from '../model/types';
import { buildDag } from './dag';
import { coffeeCooling } from '../examples/cooling';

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

describe('copied blocks in the diagram', () => {
  const sheetOf = (cells: Record<string, string>) => {
    const wb = newWorkbook('Bloques');
    wb.sheets[0].cells = Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, { raw: v }]));
    return wb;
  };

  it('draws a column copied down as one card with an index', () => {
    const cells: Record<string, string> = { B1: 'Cantidad', C1: 'Precio', D1: 'Total', D7: '=SUMA(D2:D5)' };
    for (let r = 2; r <= 5; r++) Object.assign(cells, { [`B${r}`]: String(r), [`C${r}`]: '10', [`D${r}`]: `=B${r}*C${r}` });
    const wb = sheetOf(cells);
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: wb.sheets[0].id, key: 'D3' }, { depth: 3, maxFormulas: 20 })!;
    const fs = dag.state.formulas as { name: string; lhs: string }[];
    expect(fs).toHaveLength(1);
    expect(fs[0].lhs).toBe('{\\mathrm{Total}}_{i}');
    expect(dag.cardCells[fs[0].name].map((c) => c.key)).toEqual(['D2', 'D3', 'D4', 'D5']);
  });

  it('draws the wall of a chimney as one card, not one per cell', () => {
    const cells: Record<string, string> = {};
    for (let c = 0; c < 5; c++) for (let r = 1; r <= 5; r++) cells[`${'ABCDE'[c]}${r}`] = r === 1 ? '100' : '20';
    for (let r = 2; r <= 4; r++)
      for (let c = 1; c <= 3; c++) {
        const col = 'ABCDE'[c], L = 'ABCDE'[c - 1], R = 'ABCDE'[c + 1];
        cells[`${col}${r}`] = `=(${L}${r}+${R}${r}+${col}${r - 1}+${col}${r + 1})/4`;
      }
    const wb = sheetOf(cells);
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: wb.sheets[0].id, key: 'C3' }, { depth: 3, maxFormulas: 20 })!;
    const names = Object.keys(dag.formulaCell);
    expect(names).toHaveLength(1);
    expect(dag.cardCells[names[0]]).toHaveLength(9);
  });
});

describe('a diagram of a selected range', () => {
  it('draws every formula of the range, linked where one feeds another', () => {
    const wb = newWorkbook('Rango');
    const raw: Record<string, string> = { A1: '2', A2: '3', B1: '=A1*2', B2: '=A2*2', C1: '=B1+B2', D1: '=C1^2' };
    wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
    const s = wb.sheets[0].id;
    const roots = ['A1', 'B1', 'B2', 'C1', 'D1'].map((key) => ({ sheetId: s, key }));
    const dag = buildDag(wb, evaluateWorkbook(wb).values, roots, { depth: 3, maxFormulas: 20 })!;
    const fs = dag.state.formulas as { name: string; tex: string }[];
    // B1 and B2 are one copied block: one card. A1 is a number, not a root.
    expect(fs).toHaveLength(3);
    const byCell = Object.fromEntries(Object.entries(dag.formulaCell).map(([n, c]) => [c.key, fs.find((f) => f.name === n)!]));
    expect(byCell.C1.tex).toContain(`\\use{${byCell.B1.name}}`);
    expect(byCell.D1.tex).toContain(`\\use{${byCell.C1.name}}`);
  });

  it('draws a whole selected field as one card that never points at itself', () => {
    const wb = newWorkbook('Campo');
    const cells: Record<string, string> = {};
    for (let c = 0; c < 5; c++) for (let r = 1; r <= 5; r++) cells[`${'ABCDE'[c]}${r}`] = r === 1 ? '100' : '20';
    for (let r = 2; r <= 4; r++)
      for (let c = 1; c <= 3; c++) {
        const col = 'ABCDE'[c], L = 'ABCDE'[c - 1], R = 'ABCDE'[c + 1];
        cells[`${col}${r}`] = `=(${L}${r}+${R}${r}+${col}${r - 1}+${col}${r + 1})/4`;
      }
    wb.sheets[0].cells = Object.fromEntries(Object.entries(cells).map(([k, v]) => [k, { raw: v }]));
    const s = wb.sheets[0].id;
    const roots = ['B2', 'C2', 'D2', 'B3', 'C3', 'D3', 'B4', 'C4', 'D4'].map((key) => ({ sheetId: s, key }));
    const dag = buildDag(wb, evaluateWorkbook(wb).values, roots, { depth: 3, maxFormulas: 20 })!;
    const fs = dag.state.formulas as { name: string; tex: string }[];
    expect(fs).toHaveLength(1);
    expect(fs[0].tex).not.toContain('\\use');
    expect(fs[0].tex).toContain('_{i');
  });

  it('keeps the offset when a card reads the previous row of another block (t_i − t_{i-1})', () => {
    const wb = coffeeCooling();
    const s = wb.sheets[0].id;
    const roots = ['B13', 'C13', 'D13', 'E13', 'F13'].map((key) => ({ sheetId: s, key }));
    const dag = buildDag(wb, evaluateWorkbook(wb).values, roots, { depth: 3, maxFormulas: 40 })!;
    const fs = dag.state.formulas as { name: string; tex: string }[];
    const rate = fs.find((f) => dag.formulaCell[f.name].key === 'E13')!;
    expect(rate.tex).toContain('{t}_{i-1}');
    expect(rate.tex).toContain('{T}_{i-1}');
    // Columns named in the example: the error compares two different temperatures.
    const err = fs.find((f) => dag.formulaCell[f.name].key === 'D13')!;
    const used = [...err.tex.matchAll(/\\use\{(\w+)\}/g)].map((m) => m[1]);
    expect(new Set(used).size).toBe(2);
  });

  it('draws matrices as one card each, linked where one is read by another', () => {
    const wb = newWorkbook('Matrices');
    const raw: Record<string, string> = { A1: '2', B1: '1', A2: '1', B2: '3', D1: '5', D2: '7', F1: '=MINVERSA(A1:B2)', I1: '=MMULT(F1:G2;D1:D2)', K1: '=I2*2' };
    const s = wb.sheets[0].id;
    wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
    wb.vars = { [`${s}!blk:A1:B2`]: { symbol: 'A' }, [`${s}!col:D`]: { symbol: 'b' }, [`${s}!blk:I1:I2`]: { symbol: 'x' } };
    const ev = evaluateWorkbook(wb);
    const dag = buildDag(wb, ev.values, { sheetId: s, key: 'K1' }, { depth: 3, maxFormulas: 20, spills: ev.spills })!;
    const fs = dag.state.formulas as { name: string; tex: string; lhs: string }[];
    const byCell = Object.fromEntries(Object.entries(dag.formulaCell).map(([n, c]) => [c.key, fs.find((f) => f.name === n)!]));
    expect(Object.keys(byCell).sort()).toEqual(['F1', 'I1', 'K1']);
    expect(byCell.F1.tex).toBe('{\\boldsymbol{A}}^{-1}');
    expect(byCell.I1.lhs).toBe('\\boldsymbol{x}');
    expect(byCell.I1.tex).toBe(`\\use{${byCell.F1.name}}\\,\\boldsymbol{b}`);
    expect(byCell.K1.tex).toContain('\\boldsymbol{x}_{2,1}');
    expect(dag.recompute({}).errors).toEqual({});
    expect(dag.recompute({}).outputs[byCell.K1.name]).toBeCloseTo(((-1 * 5 + 2 * 7) / 5) * 2);
  });
});

describe('a diagram of formulas in a loop', () => {
  it('the lid cavity (ψ and ω feed each other): every arrow drawn goes down', async () => {
    const { lidCavity } = await import('../examples/flow');
    const wb = lidCavity();
    const values = evaluateWorkbook(wb).values;
    const dag = buildDag(wb, values, { sheetId: wb.sheets[0].id, key: 'H15' }, { depth: 4, maxFormulas: 60 })!;
    expect(dag).toBeTruthy();
    const layers = dag.state.layers as string[][], routes = dag.state.routes as string[][];
    const rowOf = new Map<string, number>();
    layers.forEach((layer, i) => layer.forEach((n) => rowOf.set(n, i)));
    expect(routes.length).toBeGreaterThan(0);
    for (const route of routes) expect(rowOf.get(route[route.length - 1])!).toBeGreaterThan(rowOf.get(route[0])!);
  });

  it('unfolds a calculus function into a node fed by the cells its text names', () => {
    const wb = newWorkbook('Cálculo');
    const raw: Record<string, string> = { A1: '3', A2: '2', B1: '=INTEGRAR("A1*x^2"; 0; A2)', B2: '=B1+1' };
    wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: wb.sheets[0].id, key: 'B2' }, { depth: 3, maxFormulas: 20 })!;
    const fs = dag.state.formulas as { name: string; tex: string }[];
    const b1 = fs.find((f) => dag.formulaCell[f.name].key === 'B1')!;
    const a1 = Object.keys(dag.paramCell).find((p) => dag.paramCell[p].key === 'A1')!;
    expect(dag.analytic).toEqual([{ id: `${b1.name}f1`, of: b1.name, kind: 'INTEGRATE', symbol: 'f', v: 'x', tex: `\\tangle{${a1}} \\cdot x^{2}`, source: null }]);
    expect(b1.tex).toBe(`\\int_{0}^{\\tangle{p1}} \\use{${b1.name}f1}(x)\\,dx`);
    // A1 is only named inside the text, and still a number that can be dragged.
    const r = dag.recompute({ ...(dag.state.values as Record<string, number>), [a1]: 6 }).outputs[b1.name]!;
    expect(r).toBeCloseTo(16);
  });

  it('unfolds a function typed in a cell, and chains one formula’s derivative into another', () => {
    const wb = newWorkbook('Derivadas');
    const raw: Record<string, string> = { B4: 'x sen(x)', B6: '2', B7: '=DERIVADA(B4)', B10: '=EVALUAR(B7; B6)' };
    wb.sheets[0].cells = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, { raw: v }]));
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: wb.sheets[0].id, key: 'B10' }, { depth: 3, maxFormulas: 20 })!;
    const fs = dag.state.formulas as { name: string; tex: string }[];
    const b7 = fs.find((f) => dag.formulaCell[f.name].key === 'B7')!, b10 = fs.find((f) => dag.formulaCell[f.name].key === 'B10')!;
    expect(dag.analytic).toHaveLength(1);
    expect(dag.analytic[0]).toMatchObject({ of: b7.name, kind: 'DERIVATIVE', source: 'B4', tex: 'x \\cdot \\operatorname{sen}\\left(x\\right)' });
    expect(b7.tex).toBe(`\\frac{d\\use{${b7.name}f1}}{dx}`);
    // EVALUAR of B7's result: B7's card is the function.
    expect(b10.tex).toMatch(new RegExp(`^\\\\use\\{${b7.name}\\}\\\\left\\(`));
  });
});

describe('a value copied down a column', () => {
  it('is one datum with its origin, not a chain of cards', () => {
    const wb = newWorkbook('C');
    const s = wb.sheets[0];
    s.cells = { O5: { raw: '0,18' }, O6: { raw: '=O5' }, O7: { raw: '=O6' }, O8: { raw: '=O7' }, P8: { raw: '=O8*2' } };
    const dag = buildDag(wb, evaluateWorkbook(wb).values, { sheetId: s.id, key: 'P8' }, { depth: 3, maxFormulas: 20 })!;
    expect(Object.values(dag.formulaCell).map((c) => c.key)).toEqual(['P8']);
    const [p] = Object.entries(dag.paramCell).find(([, c]) => c.key === 'O8')!;
    const params = (dag.state as { parameters: Record<string, { label: string; value: number }> }).parameters;
    expect(params[p]).toMatchObject({ value: 0.18 });
    expect(params[p].label).toContain('copia de O5: el mismo valor en 4 celdas');
  });
});

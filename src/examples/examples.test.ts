import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { isError } from '../model/types';
import { notationOf } from '../notation/notation';
import { EXAMPLES } from './index';
import { trussBridge } from './truss';
import { heatPlate } from './heat';
import { lidCavity } from './flow';
import { finance } from './finance';

describe('examples', () => {
  for (const ex of EXAMPLES)
    it(`${ex.title} calculates without errors${ex.id === 'cavidad' ? '' : ''}`, async () => {
      const wb = await ex.build();
      let ev = evaluateWorkbook(wb);
      // Loops may need a few recalculations to settle, as pressing F9 in Excel.
      for (let i = 0; i < 5 && ev.iteration && !ev.iteration.converged; i++) ev = evaluateWorkbook(wb, ev.values);
      if (ev.iteration) expect(ev.iteration.converged).toBe(true);
      // An error that comes with its explanation (DERIVAR where there's no derivative) is on purpose.
      const sid = wb.sheets[0].id;
      const errors = Object.entries(ev.values[sid]).filter(([k, v]) => isError(v) && !ev.notes?.has(`${sid}!${k}`));
      expect(errors).toEqual([]);
    });

  it('no example has merged blocks that overlap (Excel can\'t save them)', async () => {
    for (const ex of EXAMPLES) {
      const wb = await ex.build();
      for (const sheet of wb.sheets) {
        const m = sheet.layout?.merges ?? [];
        const clash = m.flatMap((a, i) => m.slice(i + 1).filter((b) => a.r0 <= b.r1 && b.r0 <= a.r1 && a.c0 <= b.c1 && b.c0 <= a.c1).map(() => `${ex.id}/${sheet.name}`));
        expect(clash).toEqual([]);
      }
    }
  });

  it('finance: the project\'s NPV and IRR agree, the loan pays off and the bond prices at its yield', () => {
    const wb = finance();
    const ev = evaluateWorkbook(wb);
    const [p, l, b] = wb.sheets.map((s) => ev.values[s.id]);
    expect(p.G11 as number).toBeCloseTo(p.D17 as number, 6);
    expect(p.G12 as number).toBeGreaterThan(0.12);
    expect(l.E21 as number).toBeCloseTo(0, 4);
    expect(b.C12 as number).toBeCloseTo(0.065, 8);
  });

  it('the truss: pulled bottom chord, squashed top chord, ±141 kN diagonals', () => {
    const wb = trussBridge();
    const v = evaluateWorkbook(wb).values[wb.sheets[0].id];
    const N = [17, 18, 19, 20, 21, 22, 23].map((r) => v[`R${r}`] as number);
    // Bars 1-2, 2-3, 4-5, 1-4, 4-2, 2-5, 5-3 with P = 200 kN at node 2.
    [100, 100, -200, -141.42, 141.42, 141.42, -141.42].forEach((want, i) => expect(N[i]).toBeCloseTo(want, 1));
    expect(v.S19).toBe('Compresión');
    expect(v.S17).toBe('Tracción');
  });

  it('the truss: its sliders move the load along the nodes and change P', () => {
    const wb = trussBridge();
    const s = wb.sheets[0];
    expect(s.cells.C6.slider?.max).toBe(400);
    expect(s.cells.C7.slider?.max).toBe(5);
    s.cells.C7 = { ...s.cells.C7, raw: '4' };
    s.cells.C6 = { ...s.cells.C6, raw: '100' };
    const v = evaluateWorkbook(wb).values[s.id];
    expect([v.E10, v.E12]).toEqual([0, -100]);
    for (const r of [17, 18, 19, 20, 21, 22, 23]) expect(Number.isFinite(v[`R${r}`] as number)).toBe(true);
  });

  it('the plate reads as Laplace in the Matemática level', () => {
    const wb = heatPlate();
    const ev = evaluateWorkbook(wb);
    const n = notationOf(wb, ev.values, wb.sheets[0], 'J15', 'math', { vars: 'names' })!;
    expect(n.interpretation?.kind).toBe('laplace-2d');
    expect(n.tex).toContain('T');
  });

  it('the cavity turns: ψ has a minimum inside (the eddy)', () => {
    const wb = lidCavity();
    let ev = evaluateWorkbook(wb);
    for (let i = 0; i < 5 && !ev.iteration?.converged; i++) ev = evaluateWorkbook(wb, ev.values);
    const min = ev.values[wb.sheets[0].id].F27 as number;
    expect(min).toBeLessThan(-0.05);
    expect(min).toBeGreaterThan(-0.15);
  });
});

describe('fixed ranges in copied formulas', () => {
  it('a column of =$G17*SUMAPRODUCTO(H17:Q17;$H$38:$Q$38) is one copied block', async () => {
    const { copiedBlock } = await import('../notation/blocks');
    const s = trussBridge().sheets[0];
    expect(copiedBlock(s, 'R23')?.rect).toEqual({ r0: 16, r1: 22, c0: 17, c1: 17 });
  });
});

describe('the linear algebra example', () => {
  it('A has 2 three times, two Jordan blocks, and m(λ) of degree 2', async () => {
    const { linearAlgebra } = await import('./linear');
    const wb = linearAlgebra();
    const v = evaluateWorkbook(wb).values[wb.sheets[0].id];
    expect([v.G6, v.G7, v.G8]).toEqual([2, 2, 2]);
    expect([v.I6, v.J6, v.K6, v.I7, v.J7, v.K7, v.I8, v.J8, v.K8]).toEqual([2, 1, 0, 0, 2, 0, 0, 0, 2]);
    expect(v.B20).toBe('λ² - 4λ + 4');
    expect(v.B18).toBe(false);
    expect([v.B31, v.C31, v.D31]).toEqual([3, 0, 0]);
  });
});

describe('the function canvas example', () => {
  it('reads the conic and the system from the sheet, and every canvas layer is drawable', async () => {
    const { functionCanvas } = await import('./canvas');
    const { prepare } = await import('../canvas/layers');
    const wb = functionCanvas();
    const ev = evaluateWorkbook(wb);
    const sheet = wb.sheets[0];
    const v = ev.values[sheet.id];
    expect(v.G14).toBe('Elipse');
    expect([v.B36, v.B37]).toEqual([2, 1]);
    expect(v.B35).toMatch(/^Compatible determinado/);
    const ctx = { wb, sheetId: sheet.id, values: v, computed: ev.values, spills: ev.spills };
    for (const c of sheet.layout!.canvases!) for (const l of c.layers) expect(prepare(ctx, l).kind).not.toBe('error');
    // Parabolic coordinates read back: each point's (σ, τ) maps to it again.
    const par = prepare(ctx, sheet.layout!.canvases!.at(-1)!.layers[0]);
    expect(par.kind).toBe('map');
    if (par.kind === 'map') {
      expect(par.points).toHaveLength(3);
      for (const p of par.points) {
        const back = par.F(...p.src!);
        expect(back[0]).toBeCloseTo(p.img![0]);
        expect(back[1]).toBeCloseTo(p.img![1]);
      }
    }
  });
});

describe('the complex numbers example', () => {
  it('computes the operations, CCR and the roots, and draws them', async () => {
    const { complexNumbers } = await import('./complex');
    const { prepare } = await import('../canvas/layers');
    const wb = complexNumbers();
    const ev = evaluateWorkbook(wb);
    const sheet = wb.sheets[0];
    const v = ev.values[sheet.id];
    expect([v.B9, v.B10, v.B11, v.B12]).toEqual(['4+i', '5-i', '0.5+2.5i', '3-2i']);
    expect([v.B19, v.B20]).toEqual([5, 0]);
    expect(v.B30).toBeTruthy(); // five roots spill down from B26
    expect(v.B31).toBeUndefined();
    const ctx = { wb, sheetId: sheet.id, values: v, computed: ev.values, spills: ev.spills };
    const ready = sheet.layout!.canvases!.flatMap((c) => c.layers.map((l) => prepare(ctx, l)));
    expect(ready.map((r) => r.kind)).toEqual(['complex', 'complex', 'complex', 'map']);
    const roots = ready[2];
    expect(roots.kind === 'complex' && roots.points.length === 5 && roots.polygon).toBe(true);
    // z ↦ z² carries the Gauss integers to the legs of Pythagorean triangles: (2+i)² = 3+4i.
    expect([v.F6, v.G6]).toEqual(['3+4i', 5]);
    const square = ready[3];
    expect(square.kind === 'map' && square.points.map((p) => p.img)).toEqual([[3, 4], [5, 12], [15, 8], [21, 20]]);
  });
});

describe('the calculus example', () => {
  it('agrees with its canvases', async () => {
    const { calculus } = await import('./calculus');
    const { prepare } = await import('../canvas/layers');
    const wb = calculus();
    const ev = evaluateWorkbook(wb);
    const sheet = wb.sheets[0];
    const v = ev.values[sheet.id] as Record<string, number>;
    const ctx = { wb, sheetId: sheet.id, values: v, computed: ev.values, spills: ev.spills };
    const ready = sheet.layout!.canvases!.flatMap((c) => c.layers.map((l) => prepare(ctx, l)));
    expect(ready.map((r) => r.kind)).toEqual(['calc', 'calc', 'calc', 'calc', 'calc']);
    const fact = (i: number, start: string) => {
      const r = ready[i];
      return r.kind === 'calc' ? r.facts.find((f) => f.label.startsWith(start))?.value ?? '' : '';
    };
    const num = (s: string) => Number(s.split(/[=≈] /).pop()!.replace(',', '.'));
    // Secant and tangent slopes, as the sheet computes them.
    expect(num(fact(0, 'Pendiente de la secante'))).toBeCloseTo(v.B7, 4);
    expect(num(fact(0, 'Pendiente de la tangente'))).toBeCloseTo(v.B8, 4);
    // The midpoint sum's closed form and the exact integral.
    expect(num(fact(1, 'Suma con n = 6'))).toBeCloseTo(v.B17, 3);
    expect(num(fact(1, 'Integral'))).toBeCloseTo(v.B16, 3);
    // Taylor term by term: P₃(1) = 1 − 1/6.
    expect(v.B26).toBeCloseTo(5 / 6, 12);
    // Euler's table reaches x = 3 in 10 steps of 0.5; RK4 agrees with the exact solution.
    expect(v.I32).toBe(3);
    expect(num(fact(3, 'Euler'))).toBeCloseTo(v.J32, 3);
    expect(num(fact(3, 'Solución'))).toBeCloseTo(v.B34, 3);
    // The polar area from 0 to β.
    expect(num(fact(4, 'Área'))).toBeCloseTo(v.B38, 3);
  });
});

describe('the linear algebra II example', () => {
  it('calculates every sheet without errors, and its canvases agree with the sheet', async () => {
    const { linearAlgebra2 } = await import('./linear2');
    const { prepare } = await import('../canvas/layers');
    const wb = linearAlgebra2();
    const ev = evaluateWorkbook(wb);
    const byName = Object.fromEntries(wb.sheets.map((s) => [s.name, ev.values[s.id] as Record<string, number | string>]));
    for (const s of wb.sheets) expect([s.name, Object.entries(ev.values[s.id]).filter(([, v]) => isError(v))]).toEqual([s.name, []]);

    const g = byName.Gauss;
    expect([g.B21, g.B22, g.B23]).toEqual([2, 3, -1]);
    expect(g.B11).toBe('F₃ ← F₃ + F₁');
    expect(g.H5).toBe('Matriz inicial');
    const d = byName.Descomposiciones;
    // L·U = P·A = A (no swaps), Qᵀ·Q = I, L·Lᵀ = S.
    const near = (xs: unknown[], ys: number[]) => xs.forEach((x, i) => expect(x as number).toBeCloseTo(ys[i], 12));
    near([d.R5, d.S6, d.T7], [2, -6, 2]);
    near([d.N11, d.O12, d.P13, d.O11], [1, 1, 1, 0]);
    near([d.J17, d.K18, d.L19], [4, 5, 6]);
    expect(d.E30).toBeCloseTo(Math.sqrt(45));
    const l = byName['Mínimos cuadrados'];
    expect(l.J9 as number).toBeCloseTo(0, 9);
    expect(l.M5 as number).toBeCloseTo(l.F5 as number, 9);
    const m = byName.Dinámica;
    expect(m.A13).toBe(0);
    expect(m.H6 as number).toBeCloseTo((m.B25 as number), 2);

    for (const sheet of wb.sheets)
      for (const c of sheet.layout?.canvases ?? []) {
        const ctx = { wb, sheetId: sheet.id, values: ev.values[sheet.id], computed: ev.values, spills: ev.spills };
        for (const layer of c.layers) {
          const r = prepare(ctx, layer);
          expect([c.title, r.kind === 'error' ? r.message : r.kind]).toEqual([c.title, 'calc']);
        }
      }
  });
});

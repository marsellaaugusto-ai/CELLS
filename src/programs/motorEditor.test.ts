import { describe, expect, it } from 'vitest';
import { aEscena } from '../vendor/motor-esquemas';
import { EXTRA_FUNCTIONS } from '../engine/functions';
import { cellsCalc, fromCells, toCells } from './motorCalc';
import { fromEngine, limits, toEngine, type EngineProgram } from './motorEditor';
import { runProgram } from './run';
import { analyze } from './structure';
import { sampleValues } from './sample';
import { PROGRAM_TEMPLATES, programFrom } from './templates';
import type { Program, ProgramNode } from './types';

const calc = cellsCalc(EXTRA_FUNCTIONS);
const template = (name: string) => programFrom(PROGRAM_TEMPLATES.find((t) => t.name === name)!, []);
const outputs = (p: Program) => runProgram(p, sampleValues(analyze(p).inputs.map((n) => n.sample), EXTRA_FUNCTIONS), { functions: EXTRA_FUNCTIONS }).outputs;
/** The program in the engine's editor, calculated there. */
const drawn = (p: EngineProgram) => aEscena(calc.withSamples(p), {}, undefined, calc);
const edited = (p: EngineProgram, id: string, patch: object): EngineProgram => ({ ...p, nodos: p.nodos.map((n) => (n.id === id ? { ...n, ...patch } : n)) });
const node = (p: Program, ok: (n: ProgramNode) => boolean) => p.nodes.find(ok)!;

describe('programs in the engine’s editor', () => {
  it('every template goes and comes back the same, or says why it can’t go', () => {
    for (const t of PROGRAM_TEMPLATES) {
      const p = programFrom(t, []);
      if (t.id === 'collatz-table') expect(limits(p)).toEqual(['tiene un marco adentro de otro']);
      else {
        expect(limits(p), t.name).toEqual([]);
        expect(fromEngine(toEngine(p).program), t.name).toEqual(p);
      }
    }
  });

  it('it calculates there what Cells calculates', () => {
    const heron = drawn(toEngine(template('RAIZ.HERON')).program);
    expect(heron.problemas).toEqual([]);
    const it0 = heron.escena.marcos![0];
    expect(it0.estados[0].valorFinal).toBeCloseTo(Math.SQRT2, 7);
    const collatz = drawn(toEngine(template('COLLATZ')).program);
    expect(collatz.problemas).toEqual([]);
    expect(collatz.escena.marcos![0].resultado).toMatchObject({ vueltas: 16 }); // 7: sixteen rounds, as in Cells
    // two states at once, one taking the other's value, and a condition on the round
    const fib = drawn(toEngine(template('FIBONACCI')).program);
    expect(fib.problemas).toEqual([]);
    expect(fib.escena.marcos![0].resultado).toMatchObject({ vueltas: 10 });
    expect(fib.escena.marcos![0].estados.find((s) => s.id === 'a')!.valorFinal).toBe(55);
  });

  it('what the editor doesn’t show stays in the program', () => {
    const p = template('COLLATZ');
    const { program, hidden } = toEngine(p);
    expect(hidden).toEqual(['historial', 'pasos', 'motivo']);
    const step = node(p, (n) => n.kind === 'cases');
    const back = fromEngine(edited(program, step.id, { tramos: { casos: [{ valor: 'n/b', condicion: 'condición' }], siNo: 'a*n+c+0' } }));
    expect(outputs(back)).toEqual(outputs(p));
    expect(node(back, (n) => n.id === step.id)).toMatchObject({ kind: 'cases', otherwise: 'a*n+c+0', label: 'paso' });
  });

  it('a change of formula, a new node, an output and a frame', () => {
    const p = template('MI.PROGRAMA');
    const { program } = toEngine(p);
    const f = node(p, (n) => n.kind === 'formula');
    let ep = edited(program, f.id, { texto: `${program.nodos[0].texto.split('=')[0]}= x^2+c` });
    ep = { ...ep, nodos: [...ep.nodos, { id: 'nc', texto: 'c = 5' }, { id: 'nd', texto: 'doble = c*2' }], salidas: [...ep.salidas!, { nombre: 'dos', variable: 'doble' }] };
    const back = fromEngine(ep);
    expect(outputs(back)).toEqual([{ name: 'resultado', value: 14 }, { name: 'dos', value: 10 }]);
    expect(node(back, (n) => n.id === 'nc')).toMatchObject({ kind: 'value', formula: '5', label: 'c' });
    // and it can go back to the editor
    expect(fromEngine(toEngine(back).program)).toEqual(back);

    // an equation that gives a name from outside again, in a frame: a state
    const loop = fromEngine({ ...program, nodos: [...program.nodos, { id: 'r0', texto: 'r = 1' }, { id: 'r1', texto: 'r = (r + x/r)/2' }], marcos: [{ id: 'm', nodos: ['r1'], tolerancia: 1e-12, maximo: 50 }], salidas: [{ nombre: 'raíz', variable: 'r' }] });
    const frame = node(loop, (n) => n.kind === 'iterate');
    expect(frame).toMatchObject({ states: ['r'], tol: 1e-12, max: 50 });
    const inner = node(loop, (n) => n.id === 'r1');
    expect(inner.parent).toBe('m');
    if (frame.kind === 'iterate') expect(inner.x > frame.x && inner.y > frame.y && inner.x < frame.x + frame.w).toBe(true);
    expect(outputs(loop)[0].value).toBeCloseTo(Math.sqrt(3), 10);
  });

  it('fractions, the compared values and where nodes are aren’t lost; a node moved takes what is inside', () => {
    const p0 = template('RAIZ.HERON');
    const p: Program = { ...p0, compare: ['5'], nodes: p0.nodes.map((n) => (n.kind === 'iterate' ? { ...n, exact: true } : n)) };
    const { program } = toEngine(p);
    const frame = node(p, (n) => n.kind === 'iterate'), inner = node(p, (n) => n.parent === frame.id);
    const at = program.posiciones![frame.id];
    const back = fromEngine({ ...program, posiciones: { ...program.posiciones, [frame.id]: { x: at.x + 100, y: at.y + 20 } } });
    expect(back.compare).toEqual(['5']);
    expect(node(back, (n) => n.id === frame.id)).toMatchObject({ exact: true, x: frame.x + 100, y: frame.y + 20 });
    expect(node(back, (n) => n.id === inner.id)).toMatchObject({ x: inner.x + 100, y: inner.y + 20 });
  });
});

describe('cellsCalc', () => {
  it('reads with the sheet’s functions, by name, and says what is wrong', () => {
    expect(calc.leer('y = RESIDUO(n;2)=0')).toMatchObject({ nombre: 'y', variables: ['n'], constante: null });
    expect(calc.leer('z = 3+4i')).toMatchObject({ complejo: { re: 3, im: 4 } });
    expect(calc.leer('N = {6;7;27}')).toMatchObject({ lista: [6, 7, 27] });
    expect(() => calc.leer('y = A1+2')).toThrow(/celda/);
    expect(() => calc.leer('x1 = 2')).toThrow(/x_1/);
  });
  it('calculates complex numbers, lists, truth values and cases; an error is null', () => {
    const f = (texto: string, v: Parameters<typeof toCells>[0]) => calc.calcular({ id: 'a', texto }, { n: v });
    expect(f('y = IM.POT(n;2)', { re: 0, im: 2 })).toBe(-4);
    expect(f('y = SUMA(n)', [1, 2, 3])).toBe(6);
    expect(f('y = ES.PAR(n)', 4)).toBe(true);
    expect(f('y = tramos(n/2; ES.PAR(n); 3*n+1)', 7)).toBe(22);
    expect(f('y = 1/n', 0)).toBeNull();
    expect(f('y = n+1', NaN)).toBeNull();
  });
  it('values come back as they went', () => {
    for (const v of [3, { re: 1, im: -2 }, [1, 2, 3], [[1, 2], [3, 4]], [[1, 2, 3]], true, 'hola']) expect(fromCells(toCells(v))).toEqual(v);
  });
});

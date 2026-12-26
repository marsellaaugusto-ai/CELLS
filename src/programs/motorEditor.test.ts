import { describe, expect, it } from 'vitest';
import { aEscena, renombrarEntrada } from '../vendor/motor-esquemas';
import { EXTRA_FUNCTIONS } from '../engine/functions';
import { cellsCalc, fromCells, toCells } from './motorCalc';
import { sampleOf } from './motorNames';
import { exactIds, fromEngine, limits, toEngine, type EngineProgram } from './motorEditor';
import { runProgram } from './run';
import { analyze } from './structure';
import { sampleValues } from './sample';
import { PROGRAM_TEMPLATES, programFrom } from './templates';
import type { Program, ProgramNode } from './types';

let editing: EngineProgram | null = null;
const calc = cellsCalc(EXTRA_FUNCTIONS, () => (editing ? exactIds(editing) : new Set()));
const template = (name: string) => programFrom(PROGRAM_TEMPLATES.find((t) => t.name === name)!, []);
const outputs = (p: Program) => runProgram(p, sampleValues(analyze(p).inputs.map((n) => n.sample), EXTRA_FUNCTIONS), { functions: EXTRA_FUNCTIONS }).outputs;
/** The program in the engine's editor, calculated there. */
const drawn = (p: EngineProgram) => {
  editing = p;
  return aEscena(calc.withSamples(p), {}, undefined, calc);
};
const edited = (p: EngineProgram, id: string, patch: object): EngineProgram => ({ ...p, nodos: p.nodos.map((n) => (n.id === id ? { ...n, ...patch } : n)) });
/** The outputs in the engine and in the sheet, in the engine's shapes (why it stopped is said by each in its words). */
const there = (p: EngineProgram) => {
  const r = drawn(p);
  expect(r.problemas).toEqual([]);
  return Object.fromEntries(r.escena.salidas!.map((s) => [s.id.replace('salida:', ''), r.resultados[s.de]]).filter(([name]) => name !== 'motivo'));
};
/** (texts like 1/2 are fractions only when the program calculates with them) */
const here = (p: Program) => {
  const exact = p.nodes.some((n) => n.kind === 'iterate' && n.exact);
  return Object.fromEntries(outputs(p).filter((o) => o.name !== 'motivo').map((o) => [o.name, fromCells(o.value, exact)]));
};
/** A program written short: nodes, and wires as «from:port > to:port». */
const program = (nodes: (Partial<ProgramNode> & { id: string; kind: string })[], wires: string[]): Program => ({
  id: 'p', name: 'P',
  nodes: nodes.map((n, i) => ({ x: 40 + 200 * i, y: 40, ...(isFrameKind(n.kind) ? { w: 500, h: 300 } : {}), ...(n.kind === 'iterate' ? { stop: '', tol: null, max: 100 } : n.kind === 'each' ? { item: 'x', index: 'i' } : {}), ...n }) as ProgramNode),
  wires: wires.map((w, i) => {
    const [from, to] = w.split(' > ').map((r) => ({ node: r.slice(0, r.indexOf(':')), port: r.slice(r.indexOf(':') + 1) }));
    return { id: `w${i}`, from, to };
  }),
});
const isFrameKind = (k: string) => k === 'iterate' || k === 'each';
/** Goes, comes back the same, and calculates the same in both. */
const agrees = (p: Program) => {
  expect(limits(p)).toEqual([]);
  const { program: ep, hidden } = toEngine(p);
  expect(hidden).toEqual([]);
  expect(fromEngine(ep)).toEqual(p);
  expect(there(ep)).toEqual(here(p));
  return ep;
};
const node = (p: Program, ok: (n: ProgramNode) => boolean) => p.nodes.find(ok)!;

describe('programs in the engine’s editor', () => {
  it('every template goes and comes back the same, and calculates the same', () => {
    for (const t of PROGRAM_TEMPLATES) {
      const p = programFrom(t, []);
      expect(limits(p), t.name).toEqual([]);
      const { program, hidden } = toEngine(p);
      expect(hidden, t.name).toEqual([]);
      expect(fromEngine(program), t.name).toEqual(p);
      // and it gives there what it gives in the sheet
      expect(there(program), t.name).toEqual(here(p));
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

  it('the history, the rounds and the reason go by their names; a formula changed keeps them', () => {
    const p = template('COLLATZ');
    const { program } = toEngine(p);
    expect(program.marcos[0].salidas).toEqual({ historial: { n: 'historial' }, vueltas: 'pasos', motivo: 'motivo' });
    expect(program.marcos[0].iniciales).toEqual({ n: 'n0' }); // without a card for it
    expect(program.nodos.some((n) => n.id.startsWith('~'))).toBe(false);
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

const step = (parent: string, formula: string, id = 's'): Partial<ProgramNode> & { id: string; kind: string } => ({ id, kind: 'formula', formula, parent });

describe('frames in the engine’s editor, as Cells has them', () => {
  it('a frame inside another: the outer state goes in and comes back from the inner one', () => {
    // a counter outside; inside, the state x starts in the outer x and gives it its next value
    const p = program(
      [
        { id: 'a', kind: 'input', name: 'a', sample: '3' },
        { id: 'o', kind: 'iterate', states: ['x'], stop: 'k>=2' },
        { id: 'in', kind: 'iterate', states: ['x'], stop: 'k>=3', parent: 'o' },
        step('in', 'x+1'),
        { id: 'r', kind: 'output', name: 'r' },
      ],
      ['a:out > o:in:x', 'o:cur:x > in:in:x', 'in:cur:x > s:x', 's:out > in:next:x', 'in:out:x > o:next:x', 'o:out:x > r:in'],
    );
    const ep = agrees(p);
    expect(outputs(p)).toEqual([{ name: 'r', value: 9 }]);
    expect(ep.marcos.find((m) => m.id === 'o')).toMatchObject({ nodos: ['in'], iniciales: { x: 'a' } });
    expect(ep.nodos.map((n) => n.id)).toEqual(['s']); // no node of the engine's own
  });

  it('two states called the same that could be mixed up: one gets another name there, and its own back', () => {
    // the inner n isn't the outer n: it counts from 0 while the outer one adds what it gives
    const p = program(
      [
        { id: 'z', kind: 'value', formula: '0' },
        { id: 'one', kind: 'value', formula: '1' },
        { id: 'o', kind: 'iterate', states: ['n'], stop: 'k>=3' },
        { id: 'in', kind: 'iterate', states: ['n'], stop: 'n>=4', parent: 'o' },
        step('in', 'n+1'),
        step('o', 'n+m+k', 't'),
        { id: 'r', kind: 'output', name: 'r' },
      ],
      ['one:out > o:in:n', 'z:out > in:in:n', 'in:cur:n > s:n', 's:out > in:next:n', 'o:cur:n > t:n', 'in:out:n > t:m', 'o:cur:k > t:k', 't:out > o:next:n', 'o:out:n > r:in'],
    );
    const ep = agrees(p);
    expect(outputs(p)[0].value).toBe(16);
    expect(ep.marcos.find((m) => m.id === 'in')!.condicion).toBe('n_2>=4');
    // a change of the inner formula, written with the name it has there
    const back = fromEngine(edited(ep, 's', { texto: 'n_2 = n_2 + 2' }));
    expect(outputs(back)[0].value).toBe(outputs({ ...p, nodes: p.nodes.map((n) => (n.id === 's' ? { ...n, formula: 'n+2' } as ProgramNode : n)) })[0].value);
    expect(node(back, (n) => n.id === 'in')).toMatchObject({ states: ['n'], stop: 'n>=4' });
  });

  it('two frames with a state of the same name, told apart by the names of their final values', () => {
    const p = program(
      [
        { id: 'a', kind: 'input', name: 'n', sample: '5' },
        { id: 'f', kind: 'iterate', states: ['n'], stop: 'n>=20' }, step('f', '2*n', 's1'),
        { id: 'g', kind: 'iterate', states: ['n'], stop: 'n>=20' }, step('g', 'n+4', 's2'),
        { id: 'd', kind: 'formula', formula: 'u-v' }, { id: 'c', kind: 'formula', formula: 'n+1' },
        { id: 'r', kind: 'output', name: 'r' }, { id: 'q', kind: 'output', name: 'q' }, { id: 't', kind: 'output', name: 't' },
      ],
      ['a:out > f:in:n', 'a:out > g:in:n', 'f:cur:n > s1:n', 's1:out > f:next:n', 'g:cur:n > s2:n', 's2:out > g:next:n', 'f:out:n > d:u', 'g:out:n > d:v', 'a:out > c:n', 'c:out > q:in', 'd:out > r:in', 'g:out:n > t:in'],
    );
    const ep = agrees(p);
    expect(outputs(p).map((o) => o.value)).toEqual([-1, 6, 21]); // 20 − 21
    expect(ep.marcos.map((m) => m.salidas?.final)).toEqual([{ n: 'u' }, { n: 'v' }]);
    expect(ep.nodos.find((n) => n.id === 'c')).toMatchObject({ vinculos: { n: 'entrada:n' } });
  });

  it('a program saved before (v4.40) opens and comes back as it was', () => {
    const saved = JSON.parse(`{"id":"p1","name":"SUMA.HASTA","about":"1+2+…","nodes":[
      {"id":"n","kind":"input","name":"tope","sample":"4","x":30,"y":40},
      {"id":"it","kind":"iterate","states":["s","j"],"stop":"j>tope","tol":null,"max":1000,"x":250,"y":30,"w":560,"h":360,"label":"Suma"},
      {"id":"c0","kind":"value","formula":"0","x":30,"y":150},{"id":"c1","kind":"value","formula":"1","label":"uno","x":30,"y":270},
      {"id":"a","kind":"formula","parent":"it","formula":"s+j","x":420,"y":150},{"id":"b","kind":"formula","parent":"it","formula":"j+1","label":"siguiente","x":420,"y":250},
      {"id":"o","kind":"output","name":"suma","x":900,"y":40},{"id":"p1~vueltas","kind":"output","name":"vueltas","x":900,"y":140}],
      "wires":[{"id":"1","from":{"node":"c0","port":"out"},"to":{"node":"it","port":"in:s"}},{"id":"2","from":{"node":"c1","port":"out"},"to":{"node":"it","port":"in:j"}},
      {"id":"3","from":{"node":"it","port":"cur:s"},"to":{"node":"a","port":"s"}},{"id":"4","from":{"node":"a","port":"out"},"to":{"node":"it","port":"next:s"}},
      {"id":"5","from":{"node":"b","port":"out"},"to":{"node":"it","port":"next:j"}},{"id":"6","from":{"node":"it","port":"out:s"},"to":{"node":"o","port":"in"}},{"id":"7","from":{"node":"it","port":"pasos"},"to":{"node":"p1~vueltas","port":"in"}}],
      "compare":["10"]}`) as Program;
    agrees(saved); // (two of its variables have no wire: their names are enough)
    expect(outputs(saved)).toEqual([{ name: 'suma', value: 10 }, { name: 'vueltas', value: 4 }]);
  });

  it('states that are a matrix or a text', () => {
    const m = program(
      [
        { id: 'a', kind: 'value', formula: '{1,1;1,0}' },
        { id: 'f', kind: 'iterate', states: ['M'], stop: 'k>=5' }, step('f', 'MMULT(M;A)'),
        { id: 'r', kind: 'output', name: 'r' },
      ],
      ['a:out > f:in:M', 'f:cur:M > s:M', 'a:out > s:A', 's:out > f:next:M', 'f:out:M > r:in'],
    );
    agrees(m);
    expect(outputs(m)[0].value).toEqual([[13, 8], [8, 5]]);
    const t = program(
      [
        { id: 'a', kind: 'value', formula: '"a"' },
        { id: 'f', kind: 'iterate', states: ['t'], stop: 'LARGO(t)>=5' }, step('f', 'CONCATENAR(t;"b")'),
        { id: 'r', kind: 'output', name: 'r' },
      ],
      ['a:out > f:in:t', 'f:cur:t > s:t', 's:out > f:next:t', 'f:out:t > r:in'],
    );
    agrees(t);
    expect(outputs(t)[0].value).toBe('abbbb');
  });

  it('conditions without a relation, with the round, and with something that isn’t of the frame', () => {
    const p = program(
      [
        { id: 'a', kind: 'input', name: 'a', sample: '12' }, { id: 'c', kind: 'value', formula: '2', label: 'c' },
        { id: 'f', kind: 'iterate', states: ['n'], stop: 'ES.IMPAR(n)' }, step('f', 'n/c'),
        { id: 'r', kind: 'output', name: 'r' },
      ],
      ['a:out > f:in:n', 'f:cur:n > s:n', 'c:out > s:c', 's:out > f:next:n', 'f:out:n > r:in'],
    );
    const ep = agrees(p);
    expect(outputs(p)[0].value).toBe(3);
    const until = (condicion: string) => fromEngine({ ...ep, marcos: ep.marcos.map((m) => ({ ...m, condicion })) });
    expect(node(until('k ≥ 1'), (n) => n.id === 'f')).toMatchObject({ stop: 'k >= 1' });
    expect(outputs(until('k ≥ 1'))[0].value).toBe(6);
    expect(outputs(until('O(ES.IMPAR(n); k>=1)'))[0].value).toBe(6);
    // c is a node: Cells reads it by a wire, in an Alto, and it goes back to the frame's menu
    const alto = until('n < 3*c + 1');
    expect(node(alto, (n) => n.kind === 'stop')).toMatchObject({ parent: 'f', formula: 'n < 3*c + 1' });
    expect(outputs(alto)[0].value).toBe(6);
    expect(agrees(alto).marcos[0].condicion).toBe('n < 3*c + 1');
  });

  it('a list and a first value written as formulas in the frame', () => {
    const p = program(
      [
        { id: 'l', kind: 'input', name: 'N', sample: '{1;2;3}' },
        { id: 'e', kind: 'each' }, step('e', 'x^2'),
        { id: 'r', kind: 'output', name: 'r' },
      ],
      ['l:out > e:in:lista', 'e:cur:item > s:x', 's:out > e:next:resultado', 'e:out:resultado > r:in'],
    );
    const ep = agrees(p);
    const over = (lista: string) => fromEngine({ ...ep, marcos: ep.marcos.map((m) => ({ ...m, lista })) });
    expect(outputs(over('2·N'))[0].value).toEqual([[4], [16], [36]]);
    expect(agrees(over('2·N')).marcos[0].lista).toBe('2*N');
    expect(outputs(over('[4; 5]'))[0].value).toEqual([[16], [25]]);

    const h = toEngine(template('RAIZ.HERON')).program;
    const half = fromEngine({ ...h, marcos: h.marcos.map((m) => ({ ...m, iniciales: { x: 'a/2' } })) });
    expect(outputs(half)[0].value).toBeCloseTo(Math.SQRT2, 12);
    expect(agrees(half).marcos[0].iniciales).toEqual({ x: 'a/2' });
  });

  it('the round of an outer frame, and what isn’t in a Para cada gathered by it', () => {
    const p = program(
      [
        { id: 'z', kind: 'value', formula: '0' },
        { id: 'o', kind: 'iterate', states: ['t'], stop: 'k>=4' },
        { id: 'in', kind: 'iterate', states: ['u'], stop: 'k>=2', parent: 'o' },
        step('in', 'u+j+1'),
        { id: 'r', kind: 'output', name: 'r' }, { id: 'h', kind: 'output', name: 'h' },
      ],
      ['z:out > o:in:t', 'o:cur:t > in:in:u', 'in:cur:u > s:u', 'o:cur:k > s:j', 's:out > in:next:u', 'in:out:u > o:next:t', 'o:out:t > r:in', 'o:hist:t > h:in'],
    );
    agrees(p);
    expect(outputs(p)[0].value).toBe(20);
    const e = program(
      [{ id: 'l', kind: 'input', name: 'N', sample: '{1;2}' }, { id: 'c', kind: 'input', name: 'x', sample: '7' }, { id: 'e', kind: 'each' }, { id: 'r', kind: 'output', name: 'r' }],
      ['l:out > e:in:lista', 'c:out > e:next:resultado', 'e:out:resultado > r:in'],
    );
    expect(agrees(e).marcos[0].elemento).toBe('x_2'); // «x» is an input
  });

  it('fractions go whole from one node to the next', () => {
    const p = program(
      [
        { id: 'a', kind: 'input', name: 'a', sample: '1' },
        { id: 'f', kind: 'iterate', states: ['x'], stop: 'k>=3', exact: true }, step('f', 'x/3+1/7'),
        { id: 'r', kind: 'output', name: 'r' },
      ],
      ['a:out > f:in:x', 'f:cur:x > s:x', 's:out > f:next:x', 'f:out:x > r:in'],
    );
    const ep = agrees(p);
    expect(there(ep).r).toEqual({ num: '46', den: '189' });
    expect(outputs(p)[0].value).toBe('46/189');
    expect(fromEngine({ ...ep, marcos: ep.marcos.map((m) => ({ ...m, exacto: undefined })) }).nodes.find((n) => n.id === 'f')).not.toHaveProperty('exact');
  });

  it('what the menus of the engine change is kept: inputs, units, cycles, names', () => {
    const p = template('COLLATZ');
    const { program: first } = toEngine(p);
    const ep = calc.withSamples(first);
    const [n0] = ep.entradas;
    const back = fromEngine({
      ...ep,
      entradas: [{ nombre: 'b0', prueba: [1.5, 2] }, { ...n0, prueba: 27, unidad: 'm', descripcion: 'el primero' }],
      nodos: ep.nodos.map((n) => (n.texto.startsWith('n') && n.tramos ? { ...n, unidad: 'kN' } : n)),
      marcos: ep.marcos.map((m) => ({ ...m, ciclo: undefined, salidas: { ...m.salidas, vueltas: 'vueltas' } })),
      salidas: ep.salidas!.map((s) => (s.nombre === 'pasos' ? { ...s, variable: 'vueltas' } : s)),
    });
    const inputs = analyze(back).inputs;
    expect(inputs).toMatchObject([{ name: 'b0', sample: '{1.5;2}' }, { id: n0.id, name: 'n0', sample: '27', unit: 'm', about: 'el primero' }]);
    expect(node(back, (n) => n.kind === 'cases')).toMatchObject({ unit: 'kN' });
    expect(node(back, (n) => n.kind === 'iterate')).toMatchObject({ cycle: false, names: { pasos: 'vueltas' } });
    const again = toEngine(back).program;
    expect(again.marcos[0]).not.toHaveProperty('ciclo');
    expect(again.marcos[0].salidas).toMatchObject({ vueltas: 'vueltas' });
    expect(fromEngine(again)).toEqual(back);
    // not touched, a sample stays as it was written
    expect(fromEngine(ep)).toEqual(p);
  });

  it('a frame put inside another in the editor, and taken out again', () => {
    const p = template('RAIZ.HERON');
    const { program: ep } = toEngine(p);
    const f = ep.marcos[0];
    const nested = fromEngine({ ...ep, marcos: [f, { id: 'fuera', nodos: [f.id], tipo: 'iterar', maximo: 1 }] });
    const outer = node(nested, (n) => n.id === 'fuera'), inner = node(nested, (n) => n.id === f.id);
    expect(inner.parent).toBe('fuera');
    if (outer.kind === 'iterate' && inner.kind === 'iterate') {
      expect(inner.x > outer.x && inner.y > outer.y && inner.x + inner.w < outer.x + outer.w).toBe(true);
    }
    // moved: with everything inside, at any depth
    const at = toEngine(nested).program;
    const spot = at.posiciones!.fuera;
    const moved = fromEngine({ ...at, posiciones: { ...at.posiciones, fuera: { ...spot, x: spot.x + 50 } } });
    for (const n of moved.nodes) expect(n.x, n.id).toBe(node(nested, (m) => m.id === n.id).x + (['fuera', f.id].includes(n.id) || n.parent ? 50 : 0));
  });
});

describe('programs that couldn’t be opened before v4.43', () => {
  const out = (p: Program) => outputs(p).map((o) => o.value);
  const goes = (p: Program) => {
    expect(limits(p)).toEqual([]);
    const { program: ep } = toEngine(p);
    expect(fromEngine(ep)).toEqual(p);
    return ep;
  };

  it('an Alto outside the frames says if it is met', () => {
    const ep = goes(program([{ id: 'a', kind: 'input', name: 'g', sample: '3' }, { id: 's', kind: 'stop', formula: 'g<5' }, { id: 'r', kind: 'output', name: 'r' }], ['a:out > s:g', 'a:out > r:in']));
    expect(ep.nodos).toEqual([{ id: 's', texto: 'g<5', alto: true }]);
    expect(drawn(ep).resultados.s).toBe(true);
  });

  it('an empty frame opens with what it lacks; written there, it runs in the sheet', () => {
    const p = program([{ id: 'a', kind: 'input', name: 'a', sample: '9' }, { id: 'f', kind: 'iterate', states: ['x'] }, { id: 'e', kind: 'each' }, { id: 'r', kind: 'output', name: 'r' }], ['a:out > r:in']);
    const ep = goes(p);
    expect(drawn(ep).incompletos).toEqual({ f: [{ estado: 'x', falta: ['inicial', 'siguiente'] }] });
    const back = fromEngine({
      ...ep, nodos: [{ id: 's', texto: 'x = (x+a/x)/2' }], salidas: [{ nombre: 'r', variable: 'x' }],
      marcos: ep.marcos.map((m) => (m.id === 'f' ? { ...m, nodos: ['s'], iniciales: { x: 'a' }, tolerancia: 1e-12 } : m)),
    });
    expect(out(back)[0]).toBeCloseTo(3, 10);
    // half made: only the first value
    const half = fromEngine({ ...ep, marcos: ep.marcos.map((m) => (m.id === 'f' ? { ...m, iniciales: { x: 'a' } } : m)) });
    expect(drawn(goes(half)).incompletos).toEqual({ f: [{ estado: 'x', falta: ['siguiente'] }] });
  });

  it('inputs called k and i, also with a frame inside another', () => {
    const p = program(
      [
        { id: 'k', kind: 'input', name: 'k', sample: '3' }, { id: 'i', kind: 'input', name: 'i', sample: '10' }, { id: 'l', kind: 'input', name: 'N', sample: '{1;2;5}' },
        { id: 'e', kind: 'each' },
        { id: 'f', kind: 'iterate', states: ['s'], stop: 'k>=4', parent: 'e' },
        step('f', 's+r+q+p', 't'),
        step('e', 'z+j', 'u'),
        { id: 'r', kind: 'output', name: 'r' },
      ],
      ['l:out > e:in:lista', 'e:cur:item > f:in:s', 'f:cur:s > t:s', 'f:cur:k > t:r', 'k:out > t:q', 'e:cur:index > t:p', 't:out > f:next:s', 'f:out:s > u:z', 'i:out > u:j', 'u:out > e:next:resultado', 'e:out:resultado > r:in'],
    );
    const ep = agrees(p);
    expect(ep.marcos.find((m) => m.id === 'f')).toMatchObject({ vuelta: 'k_2', condicion: 'k_2>=4' });
    expect(ep.marcos.find((m) => m.id === 'e')).toMatchObject({ posicion: 'i_2' });
    expect(out(p)[0]).toEqual([[33], [38], [45]]); // x + (0+1+2+3) + 4·3 + 4·i + 10
    // the condition changed there, with the round's name and with the input
    const until = (condicion: string) => fromEngine({ ...ep, marcos: ep.marcos.map((m) => (m.id === 'f' ? { ...m, condicion } : m)) });
    expect(node(until('k_2 >= 1'), (n) => n.id === 'f')).toMatchObject({ stop: 'k >= 1' });
    expect(out(until('k_2 >= k'))[0]).toEqual(out(until('k_2 >= 3'))[0]);
  });

  it('the position by the name it has in Cells, and the one given in the menu', () => {
    const p = program([{ id: 'l', kind: 'input', name: 'N', sample: '{4;6}' }, { id: 'e', kind: 'each', index: 'pos' }, step('e', 'x*pos'), { id: 'r', kind: 'output', name: 'r' }], ['l:out > e:in:lista', 'e:cur:item > s:x', 'e:cur:index > s:pos', 's:out > e:next:resultado', 'e:out:resultado > r:in']);
    const ep = agrees(p);
    expect(ep.marcos[0].posicion).toBe('pos');
    const back = fromEngine({ ...ep, nodos: [{ id: 's', texto: 'y = x*j' }], marcos: ep.marcos.map((m) => ({ ...m, posicion: 'j' })) });
    expect(node(back, (n) => n.id === 'e')).toMatchObject({ index: 'j' });
    expect(out(back)[0]).toEqual([[4], [12]]);
  });

  const overMatrix = (formula: string, by?: 'rows', sample = '{1,2;3,4;5,6}') =>
    program([{ id: 'l', kind: 'input', name: 'A', sample }, { id: 'e', kind: 'each', ...(by ? { by } : {}) }, step('e', formula), { id: 'r', kind: 'output', name: 'r' }], ['l:out > e:in:lista', 'e:cur:item > s:x', 's:out > e:next:resultado', 'e:out:resultado > r:in']);
  it('a Para cada over a matrix: by elements and by rows', () => {
    expect(agrees(overMatrix('x^2')).marcos[0].recorre).toBe('elementos');
    expect(out(overMatrix('x^2'))[0]).toEqual([[1, 4], [9, 16], [25, 36]]);
    expect(agrees(overMatrix('SUMA(x)', 'rows')).marcos[0].recorre).toBe('filas');
    expect(out(overMatrix('SUMA(x)', 'rows'))[0]).toEqual([[3], [7], [11]]);
    agrees(overMatrix('2*x', 'rows'));
    expect(out(overMatrix('2*x', 'rows'))[0]).toEqual([[2, 4], [6, 8], [10, 12]]);
    // over a list, each round may give one
    agrees(overMatrix('SECUENCIA(2)*x', undefined, '{1;2}'));
    expect(out(overMatrix('SECUENCIA(2)*x', undefined, '{1;2}'))[0]).toEqual([[1, 2], [2, 4]]);
    // a list has no rows: the same both ways
    for (const list of ['{1;2;3}', '{1,2,3}']) agrees(overMatrix('2*x', 'rows', list));
  });
  it('a Para cada made in the engine’s editor goes by rows, there and in the sheet', () => {
    const { program: ep } = toEngine(program([{ id: 'l', kind: 'input', name: 'A', sample: '{1,2;3,4}' }], []));
    const made = fromEngine({ ...ep, nodos: [{ id: 's', texto: 'y = SUMA(x)' }], marcos: [{ id: 'e', tipo: 'paraCada', nodos: ['s'], lista: 'A', resultado: 's' }], salidas: [{ nombre: 'r', variable: 'Y' }] });
    expect(node(made, (n) => n.id === 'e')).toMatchObject({ by: 'rows' });
    expect(out(made)[0]).toEqual([[3], [7]]);
  });
  it('a Para cada that gives texts, and mixed ones', () => {
    agrees(overMatrix('CONCATENAR("n";x)', undefined, '{1;2}'));
    expect(out(overMatrix('CONCATENAR("n";x)', undefined, '{1;2}'))[0]).toEqual([['n1'], ['n2']]);
    agrees(overMatrix('SI(x>2;COMPLEJO(x;1);x)', undefined, '{1;2;3}'));
  });

  it('what comes out of a frame, made an output from its menu', () => {
    const p = template('RAIZ.HERON'), { program: ep } = toEngine(p), f = ep.marcos[0].id;
    const back = fromEngine({ ...ep, salidas: [...ep.salidas!, { nombre: 'vueltas', variable: 'vueltas', de: `${f}:salida:vueltas` }] });
    expect(back.wires.at(-1)!.from).toEqual({ node: f, port: 'pasos' });
    agrees(back);
  });

  it('an input renamed there keeps what uses it, and no helper becomes a node', () => {
    // the state's next value is the input itself: a node of the engine's own passes it
    const p = program([{ id: 'a', kind: 'input', name: 'a', sample: '5' }, { id: 'z', kind: 'value', formula: '0' }, { id: 'f', kind: 'iterate', states: ['x'], stop: 'k>=2' }, { id: 'r', kind: 'output', name: 'r' }], ['z:out > f:in:x', 'a:out > f:next:x', 'f:out:x > r:in']);
    const back = fromEngine(renombrarEntrada(agrees(p), 'a', 'b', calc) as EngineProgram);
    expect(back).toEqual({ ...p, nodes: p.nodes.map((n) => (n.id === 'a' ? { ...n, name: 'b' } : n)) });
  });
});

describe('cellsCalc', () => {
  it('10 000 rounds of a frame take a moment', () => {
    const p = { nodos: [{ id: 'n0', texto: 'n = 1' }, { id: 'a', texto: 'a = 3' }, { id: 'p', texto: 'n', tramos: { casos: [{ valor: 'n/2+7', condicion: 'ES.PAR(n)' }], siNo: 'a*n/3+1' } }], marcos: [{ id: 'm', nodos: ['p'], condicion: 'n < 0', maximo: 10_000 }] };
    const t = performance.now();
    const r = aEscena(p, {}, undefined, calc);
    expect(r.escena.marcos![0].resultado).toMatchObject({ vueltas: 10_000 });
    expect(performance.now() - t).toBeLessThan(2000);
  });
  it('what is written in a frame comes without a name: «n=1» there is a condition, not a datum', () => {
    expect(calc.calcular({ id: 'condición:m', texto: 'ES.PAR(n)' }, { n: 4 })).toBe(true);
    expect(calc.calcular({ id: 'condición:m', texto: 'n=1' }, { n: 4 })).toBe(false);
    expect(calc.calcular({ id: 'inicial:m:x', texto: 'a/2' }, { a: 3 })).toBe(1.5);
    expect(calc.calcular({ id: 'lista:m', texto: '2·N' }, { N: [1, 2] })).toEqual([2, 4]);
  });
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
    for (const v of [3, { re: 1, im: -2 }, [1, 2, 3], [[1, 2], [3, 4]], [[1, 2, 3]], true, 'hola', ['a', 2, { re: 1, im: 2 }], [['a', 'b'], [1, 2]]]) expect(fromCells(toCells(v))).toEqual(v);
    expect(toCells([{ num: 1, den: 3 }, 2])).toEqual([['1/3'], [2]]);
    expect(fromCells([['1/3'], [2]], true)).toEqual([{ num: '1', den: '3' }, 2]);
    expect(fromCells([[true], [1]])).toEqual(['VERDADERO', 1]);
    expect(fromCells([[1], [{ error: '#N/A' }]])).toBeNull();
    expect(sampleOf(['a', 2, { re: 1, im: 2 }])).toBe('{"a";2;"1+2i"}');
  });
});

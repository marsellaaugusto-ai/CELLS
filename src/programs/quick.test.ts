import { describe, expect, it } from 'vitest';
import '../engine/evaluate';
import { EXTRA_FUNCTIONS } from '../engine/functions';
import { runProgram } from './run';
import { programFunctions } from './functions';
import { PROGRAM_TEMPLATES, programFrom } from './templates';
import { formulaFor, isLiteral, kindOfWord, quickNode, quickStep } from './quick';
import type { Program, PValue } from './types';

const make = (id: string) => programFrom(PROGRAM_TEMPLATES.find((t) => t.id === id)!, []);
const run = (p: Program, args: PValue[]) => runProgram(p, args, { functions: { ...EXTRA_FUNCTIONS, ...programFunctions([p], EXTRA_FUNCTIONS) } });
const out = (r: ReturnType<typeof run>, name: string) => r.outputs.find((o) => o.name === name)!.value;

describe('crear nodos escribiendo', () => {
  it('lee lo escrito: tipo de nodo, número o fórmula', () => {
    expect(kindOfWord('Alto')).toBe('stop');
    expect(kindOfWord('por tramos')).toBe('cases');
    expect(kindOfWord('fórmula')).toBe('formula');
    expect(kindOfWord('n+1')).toBeNull();
    for (const t of ['2', '-1,5', '3+4i', 'i', '-2i', '{1;2;3}']) expect(isLiteral(t), t).toBe(true);
    for (const t of ['n', 'n+1', 'SENO(x)']) expect(isLiteral(t), t).toBe(false);
  });

  it('una función sola se aplica a lo que llega', () => {
    expect(formulaFor('IM.CONJUGADA', 'n0')).toBe('IM.CONJUGADA(n0)');
    expect(formulaFor('redondear', 'x')).toBe('REDONDEAR(x)');
    expect(formulaFor('=n0*2', 'n0')).toBe('n0*2');
    expect(formulaFor('', 'z')).toBe('z');
    // A letter is a variable, even if a function has that name (N).
    expect(formulaFor('n', 'x')).toBe('n');
    expect(formulaFor('COLLATZ', 'n', ['COLLATZ'])).toBe('COLLATZ(n)');
  });

  it('soltar un cable en el vacío hace el nodo ya conectado', () => {
    const p = make('blank');
    const x = p.nodes.find((n) => n.kind === 'input')!;
    const r = quickNode(p, 'x*10', { x: 300, y: 400 }, { node: x.id, port: 'out', dir: 'out' })!;
    const made = r.program.nodes.find((n) => n.id === r.id)!;
    expect(made.kind).toBe('formula');
    expect(r.program.wires.some((w) => w.from.node === x.id && w.to.node === r.id && w.to.port === 'x')).toBe(true);
    // From an input port: the new node's result goes there.
    const o = p.nodes.find((n) => n.kind === 'output')!;
    const r2 = quickNode(p, '42', { x: 500, y: 300 }, { node: o.id, port: 'in', dir: 'in' })!;
    expect(r2.program.nodes.find((n) => n.id === r2.id)!.kind).toBe('value');
    expect(out(run(r2.program, [3]), 'resultado')).toBe(42);
  });

  it('una transformación en la entrada: un paso en el cable de n0', () => {
    const p = make('collatz-gauss');
    const n0 = p.nodes.find((n) => n.kind === 'input')!;
    const wire = p.wires.find((w) => w.from.node === n0.id)!;
    const r = quickStep(p, wire.id, 'IM.CONJUGADA')!;
    expect(r.program.nodes.find((n) => n.id === r.id)).toMatchObject({ formula: 'IM.CONJUGADA(n)' });
    const h = out(run(r.program, ['7+4i']), 'historial') as PValue[][];
    expect(h[0][0]).toBe('7-4i');
  });
});

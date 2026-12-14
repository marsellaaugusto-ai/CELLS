import { describe, expect, it } from 'vitest';
import '../engine/evaluate';
import { EXTRA_FUNCTIONS } from '../engine/functions';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook, type Workbook } from '../model/types';
import { runProgram } from './run';
import { programFunctions } from './functions';
import { PROGRAM_TEMPLATES, programFrom } from './templates';
import { analyze } from './structure';
import type { Program, PValue } from './types';

const make = (id: string, others: Program[] = []) => programFrom(PROGRAM_TEMPLATES.find((t) => t.id === id)!, others);
const run = (p: Program, args: PValue[], programs: Program[] = [p]) =>
  runProgram(p, args, { functions: { ...EXTRA_FUNCTIONS, ...programFunctions(programs, EXTRA_FUNCTIONS) }, trace: true });
const out = (r: ReturnType<typeof run>, name: string) => r.outputs.find((o) => o.name === name)!.value;
const col = (v: PValue) => (v as unknown[][]).map((r) => r[0]);

describe('programas', () => {
  it('Collatz desde 7: 16 pasos, historial completo, condición cumplida', () => {
    const p = make('collatz');
    const r = run(p, [7]);
    expect(r.problems).toEqual([]);
    expect(col(out(r, 'historial'))).toEqual([7, 22, 11, 34, 17, 52, 26, 13, 40, 20, 10, 5, 16, 8, 4, 2, 1]);
    expect(out(r, 'pasos')).toBe(16);
    expect(out(r, 'motivo')).toBe('condición cumplida');
    const frame = [...r.frames.values()][0];
    expect(frame.rounds.length).toBe(16);
    // The first round: n = 7 is odd, so «si no» (−1) was chosen.
    expect([...frame.chosen[0].values()][0]).toBe(-1);
    expect([...frame.chosen[1].values()][0]).toBe(0);
  });

  it('Collatz desde 27: 111 pasos, máximo 9232', () => {
    const r = run(make('collatz'), [27]);
    expect(out(r, 'pasos')).toBe(111);
    expect(Math.max(...(col(out(r, 'historial')) as number[]))).toBe(9232);
  });

  it('Collatz desde 1: 0 pasos', () => {
    expect(out(run(make('collatz'), [1]), 'pasos')).toBe(0);
  });

  it('Herón converge a √2', () => {
    const r = run(make('heron'), [2, 1]);
    expect(out(r, 'raíz') as number).toBeCloseTo(Math.SQRT2, 12);
    expect(out(r, 'pasos') as number).toBeLessThanOrEqual(7);
    expect([...r.frames.values()][0].reason).toBe('converged');
  });

  it('z²+c con complejos: c = i entra en un ciclo, c = 1 escapa', () => {
    const p = make('z2c');
    const ri = run(p, ['i']);
    expect(String(out(ri, 'motivo'))).toMatch(/^ciclo: .*\(largo 2\)/);
    expect(col(out(ri, 'órbita')).slice(0, 4)).toEqual([0, 'i', '-1+i', '-i']);
    const r1 = run(p, [1]);
    expect(out(r1, 'motivo')).toBe('condición cumplida');
    expect(col(out(r1, 'órbita'))).toEqual([0, 1, 2, 5]);
  });

  it('Fibonacci con dos estados', () => {
    const r = run(make('fibonacci'), [10]);
    expect(col(out(r, 'sucesión'))).toEqual([0, 1, 1, 2, 3, 5, 8, 13, 21, 34, 55]);
    expect(out(r, 'último')).toBe(55);
  });

  it('Para cada con un Iterar adentro', () => {
    const r = run(make('collatz-table'), [[[1], [2], [3], [6], [7], [9], [27]]]);
    expect(col(out(r, 'pasos'))).toEqual([0, 1, 7, 8, 16, 19, 111]);
  });

  it('ciclo detectado: el ejemplo B (x>10 → x/2, si no x+3) desde 0', () => {
    const p = make('collatz');
    const it = p.nodes.find((n) => n.kind === 'iterate')!;
    const c = p.nodes.find((n) => n.kind === 'cases')!;
    const q: Program = {
      ...p,
      nodes: p.nodes.map((n) => (n === it ? { ...it, stop: '' } : n === c ? { ...c, cases: [{ when: 'n>10', then: 'n/2' }], otherwise: 'n+3' } : n)),
    };
    const r = run(q, [0]);
    expect(String(out(r, 'motivo'))).toMatch(/^ciclo: vuelve al estado de la vuelta 2 \(largo 3\)/);
    expect(col(out(r, 'historial'))).toEqual([0, 3, 6, 9, 12, 6]);
  });

  it('máximo de vueltas y error se distinguen de condición', () => {
    const p = make('collatz');
    const it = p.nodes.find((n) => n.kind === 'iterate')!;
    const r = run({ ...p, nodes: p.nodes.map((n) => (n === it ? { ...it, max: 5 } : n)) }, [27]);
    expect(out(r, 'motivo')).toBe('máximo de vueltas');
    expect(out(r, 'pasos')).toBe(5);
    const h = make('heron');
    const r2 = run(h, [2, 0]);
    expect(out(r2, 'raíz')).toEqual({ error: '#DIV/0!' });
    expect(out(r2, 'pasos')).toBe(1);
  });

  it('Collatz por divisibilidad: el divisor es un nodo', () => {
    const p = make('collatz');
    const set = (label: string, formula: string) => (q: Program): Program => ({ ...q, nodes: q.nodes.map((n) => (n.kind === 'value' && n.label === label ? { ...n, formula } : n)) });
    // n/3 si es múltiplo de 3; si no, 2n+1 … no siempre llega: Iterar dice por qué paró.
    const q = set('sumando', '-1')(set('multiplicador', '2')(set('divisor', '3')(p)));
    const r = run(q, [9]);
    expect(col(out(r, 'historial')).slice(0, 4)).toEqual([9, 3, 1]);
    expect(out(r, 'motivo')).toBe('condición cumplida');
    const r2 = run(q, [5]);
    expect(col(out(r2, 'historial')).slice(0, 5)).toEqual([5, 9, 3, 1]);
  });

  it('Collatz con complejos: a + b par divide por 1+i, si no n + 1', () => {
    const r = run(make('collatz-gauss'), ['7+4i']);
    expect(out(r, 'motivo')).toBe('condición cumplida');
    const h = col(out(r, 'historial'));
    expect(h[0]).toBe('7+4i');
    expect(h[1]).toBe('8+4i');
    expect(h[2]).toBe('6-2i');
  });

  it('el Alto corta antes de la vuelta: desde 1, 0 pasos', () => {
    const r = run(make('collatz'), [1]);
    expect(out(r, 'pasos')).toBe(0);
    expect(out(r, 'motivo')).toBe('condición cumplida');
  });

  it('un Alto fuera de un Iterar es un problema', () => {
    const p = make('collatz');
    const q: Program = { ...p, nodes: p.nodes.map((n) => (n.kind === 'stop' ? { ...n, parent: undefined } : n)) };
    expect(analyze(q).problems.map((x) => x.message).join()).toMatch(/Alto va dentro de un marco Iterar/);
  });

  it('el Alto que da error para con el motivo', () => {
    const p = make('collatz');
    const q: Program = { ...p, nodes: p.nodes.map((n) => (n.kind === 'stop' ? { ...n, formula: '1/0=1' } : n)) };
    expect(String(out(run(q, [7]), 'motivo'))).toMatch(/Alto/);
  });

  it('Collatz 3z+1: a + b hace el Collatz de siempre y para cuando a + b = 1', () => {
    const r = run(make('collatz-3z'), ['3+4i']);
    expect(out(r, 'motivo')).toBe('condición cumplida');
    const h = col(out(r, 'historial'));
    // a + b = 7 → 22 → 11 → 34 → 17: el Collatz de 7.
    expect(h.slice(0, 5)).toEqual(['3+4i', '10+12i', '5+6i', '16+18i', '8+9i']);
    expect(h[5]).toBe('25+27i');
    expect(h[6]).toBe('12.5+13.5i');
    // Para cuando a + b = 1, como el Collatz de 7: 16 pasos.
    expect(out(r, 'pasos')).toBe(16);
    expect(h[16]).toBe('0.525390625+0.474609375i');
  });

  it('enteros enormes: avisa en vez de seguir con números falsos', () => {
    const r = run(make('collatz'), [2 ** 53 - 1]);
    expect(out(r, 'motivo')).toMatch(/demasiado grandes/);
  });

  it('una vuelta de cables fuera de un marco es un problema', () => {
    const p = make('blank');
    const f = p.nodes.find((n) => n.kind === 'formula')!;
    const q: Program = { ...p, nodes: p.nodes.map((n) => (n === f ? { ...f, formula: 'x+y' } : n)), wires: [...p.wires, { id: 'w', from: { node: f.id, port: 'out' }, to: { node: f.id, port: 'y' } }] };
    expect(analyze(q).problems.map((x) => x.message).join()).toMatch(/sí mismo/);
  });

  it('complejos comparados con < explican qué hacer', () => {
    const p = make('blank');
    const f = p.nodes.find((n) => n.kind === 'formula')!;
    const q: Program = { ...p, nodes: p.nodes.map((n) => (n === f ? { ...f, formula: 'SI(x<1;1;0)' } : n)) };
    const r = run(q, ['1+2i']);
    expect(r.problems.map((x) => x.message).join()).toMatch(/complejos no se ordenan/);
  });
});

describe('programas en la hoja', () => {
  const book = (cells: Record<string, string>, programs: Program[]): Workbook => {
    const wb = newWorkbook();
    wb.sheets[0].cells = Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }]));
    return { ...wb, programs };
  };

  it('=COLLATZ(A1) desborda, elige salida por nombre y recalcula con A1', () => {
    const c = make('collatz');
    const wb = book({ A1: '7', B1: '=COLLATZ(A1)', C1: '=collatz(A1;"pasos")', D1: '=PROGRAMA("COLLATZ";A2;"pasos")', A2: '=A1*3+6', E1: '=MAX(B1:B17)' }, [c]);
    const ev = evaluateWorkbook(wb);
    const v = ev.values[wb.sheets[0].id];
    expect(v.B1).toBe(7);
    expect(v.B17).toBe(1);
    expect(v.C1).toBe(16);
    expect(v.D1).toBe(111);
    expect(v.E1).toBe(52);
  });

  it('un programa usa otro', () => {
    const c = make('collatz');
    const b = make('blank', [c]);
    const f = b.nodes.find((n) => n.kind === 'formula')!;
    const q: Program = { ...b, nodes: b.nodes.map((n) => (n === f ? { ...f, formula: 'COLLATZ(x;"pasos")*10' } : n)) };
    const wb = book({ A1: `=${q.name}(27)` }, [c, q]);
    expect(evaluateWorkbook(wb).values[wb.sheets[0].id].A1).toBe(1110);
  });

  it('un nombre desconocido da #NAME?', () => {
    const wb = book({ A1: '=PROGRAMA("NADA";1)' }, [make('collatz')]);
    expect(evaluateWorkbook(wb).values[wb.sheets[0].id].A1).toEqual({ error: '#NAME?' });
  });
});

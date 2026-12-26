import { describe, expect, it } from 'vitest';
import { EXTRA_FUNCTIONS } from '../engine/functions';
import { estadoActual, historial, salidaMarco } from '../vendor/motor-esquemas';
import { motorValue, programScene } from './motorScene';
import { runProgram } from './run';
import { sampleValues } from './sample';
import { PROGRAM_TEMPLATES, programFrom } from './templates';
import type { Program } from './types';

const template = (name: string) => programFrom(PROGRAM_TEMPLATES.find((x) => x.name === name)!, []);
/** A node's id, by its label, its name or its kind. */
const idOf = (p: Program, what: string) => p.nodes.find((n) => ('label' in n && n.label === what) || ('name' in n && n.name === what) || n.kind === what)!.id;

describe('programScene', () => {
  it('turns COLLATZ into data, cards, an Iterar frame with its state and condition, and outputs', () => {
    const p = template('COLLATZ');
    const run = runProgram(p, sampleValues(['7'], EXTRA_FUNCTIONS), { functions: EXTRA_FUNCTIONS, trace: true });
    const s = programScene(p, run);
    const [n0, a, b, c, q, paso, it] = ['n0', 'multiplicador', 'divisor', 'sumando', 'condición', 'paso', 'iterate'].map((x) => idOf(p, x));
    expect(s.datos.map((d) => d.id).sort()).toEqual([n0, a, b, c].sort());
    expect(s.datos.find((d) => d.id === b)?.valor).toBe(2);
    const m = s.marcos![0];
    expect(m.tarjetas).toEqual(expect.arrayContaining([paso, q]));
    expect(m.tipo).toBe('iterar');
    // its trace, to go through it round by round
    expect(m.traza?.estados[0]).toEqual({ n: 7 });
    expect(m.estados).toMatchObject([{ id: 'n', inicial: n0, nuevo: paso, valorFinal: 1 }]);
    // the Alto n = 1: a card of the frame with the «alto» facet
    expect(m.tarjetas).toContain(idOf(p, 'alto'));
    expect(s.tarjetas.find((t) => t.id === idOf(p, 'alto'))?.alto).toEqual({});
    expect(m.resultado).toEqual({ vueltas: 16, motivo: expect.stringContaining('condición') });
    const card = s.tarjetas.find((t) => t.id === paso)!;
    expect(card.entradas.map((e) => e.de)).toEqual(expect.arrayContaining([q, estadoActual(it, 'n'), a, b, c]));
    expect(JSON.stringify(card.ecuacion)).toContain('"casos"');
    // the outputs are the program's results, at the end of the frame's own ports
    expect(s.salidas?.find((o) => o.id === idOf(p, 'historial'))?.de).toBe(historial(it, 'n'));
    expect(s.salidas?.find((o) => o.id === idOf(p, 'pasos'))).toMatchObject({ de: salidaMarco(it, 'vueltas'), valor: 16 });
    expect(m.salidas).toMatchObject({ vueltas: true });
    // where each outer node is on the canvas
    expect(s.posiciones?.[it]).toMatchObject({ ancho: expect.any(Number) });
  });

  it('writes every template without failing', () => {
    for (const t of PROGRAM_TEMPLATES) {
      const p = programFrom(t, []);
      expect(() => programScene(p, null), t.name).not.toThrow();
    }
  });

  it('gives values as the engine writes them', () => {
    expect(motorValue(2.5)).toBe(2.5);
    expect(motorValue(true)).toBe('VERDADERO');
    expect(motorValue([[1, 2, 3]])).toEqual([1, 2, 3]);
    expect(motorValue([[1, 2], [3, 4]])).toEqual([[1, 2], [3, 4]]);
    expect(motorValue({ error: '#DIV/0!' })).toBe('#DIV/0!');
  });

  it('fractions go whole, with their history; units and descriptions of the inputs too', () => {
    const p = template('RAIZ.HERON');
    p.nodes = p.nodes.map((n) => (n.kind === 'iterate' ? { ...n, exact: true, max: 3 } : n.kind === 'input' && n.name === 'a' ? { ...n, unit: 'm²', about: 'el área' } : n));
    const s = programScene(p, runProgram(p, sampleValues(['2', '1'], EXTRA_FUNCTIONS), { functions: EXTRA_FUNCTIONS, trace: true }));
    expect(s.marcos![0].estados[0].valorFinal).toEqual({ num: '577', den: '408' });
    expect(s.marcos![0].historiales).toEqual({ x: [1, { num: '3', den: '2' }, { num: '17', den: '12' }, { num: '577', den: '408' }] });
    expect(s.datos.find((d) => d.id === idOf(p, 'a'))).toMatchObject({ unidad: 'm²', ayuda: 'el área' });
  });
});

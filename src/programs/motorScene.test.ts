import { describe, expect, it } from 'vitest';
import { EXTRA_FUNCTIONS } from '../engine/functions';
import { estadoActual, estadoFinal } from '../vendor/motor-esquemas-2/tarjeta/marco';
import { motorValue, programScene } from './motorScene';
import { runProgram } from './run';
import { sampleValues } from './sample';
import { PROGRAM_TEMPLATES, programFrom } from './templates';
import type { Program } from './types';

const template = (name: string) => programFrom(PROGRAM_TEMPLATES.find((x) => x.name === name)!, []);
/** A node's id, by its label, its name or its kind. */
const idOf = (p: Program, what: string) => p.nodes.find((n) => ('label' in n && n.label === what) || ('name' in n && n.name === what) || n.kind === what)!.id;

describe('programScene', () => {
  it('turns COLLATZ into pills, cards and an Iterar frame with its state and condition', () => {
    const p = template('COLLATZ');
    const run = runProgram(p, sampleValues(['7'], EXTRA_FUNCTIONS), { functions: EXTRA_FUNCTIONS, trace: true });
    const s = programScene(p, run);
    const [n0, a, b, c, q, paso, it] = ['n0', 'multiplicador', 'divisor', 'sumando', 'condición', 'paso', 'iterate'].map((x) => idOf(p, x));
    expect(s.datos.map((d) => d.id).sort()).toEqual([n0, a, b, c].sort());
    expect(s.datos.find((d) => d.id === b)?.valor).toBe(2);
    const m = s.marcos![0];
    expect(m.tarjetas.sort()).toEqual([paso, q].sort());
    expect(m.estados).toMatchObject([{ id: 'n', inicial: n0, nuevo: paso, valorFinal: 1 }]);
    expect(m.condicion).toBeTruthy(); // the Alto: n = 1
    expect(m.resultado).toEqual({ vueltas: 16, motivo: expect.stringContaining('condición') });
    const card = s.tarjetas.find((t) => t.id === paso)!;
    expect(card.entradas.map((e) => e.de)).toEqual(expect.arrayContaining([q, estadoActual(it, 'n'), a, b, c]));
    expect(JSON.stringify(card.ecuacion)).toContain('"casos"');
    // the outputs read the frame: the history comes from the state's final value
    expect(s.tarjetas.find((t) => t.id === idOf(p, 'historial'))?.entradas[0].de).toBe(estadoFinal(it, 'n'));
    expect(s.tarjetas.find((t) => t.id === idOf(p, 'pasos'))?.resultado?.valor).toBe(16);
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
});

import { describe, expect, it } from 'vitest';
import { colName } from '../model/address';
import { programFrom, PROGRAM_TEMPLATES } from './templates';
import { historyOutput, trajectoryColumns } from './toSheet';

const collatz = programFrom(PROGRAM_TEMPLATES.find((t) => t.id === 'collatz')!, []);
const frame = collatz.nodes.find((n) => n.kind === 'iterate')!.id;
const path = (xs: number[]) => ({ points: xs.map((re) => ({ re, im: 0 })), complex: false, skipped: 0 });

describe('Gráfico → A la hoja', () => {
  it('finds the output that gives a frame history', () => {
    expect(historyOutput(collatz, frame, 'n')).toBe('historial');
    expect(historyOutput(collatz, frame, 'nada')).toBeNull();
  });
  it('writes live formulas under each starting value when an output gives the history', () => {
    const t = trajectoryColumns(collatz, frame, 'n', ['7', '3+4i'], [path([7, 22]), null], { r: 4, c: 1 }, colName);
    expect(t.live).toBe(true);
    expect(t.rows[0]).toEqual(['7', "'3+4i"]);
    expect(t.rows[1][0]).toMatch(new RegExp(`^=${collatz.name.replace('.', '\\.')}\\(B5`));
    expect(t.rows[1][1]).toContain('(C5');
  });
  it('writes the values once when no output gives it', () => {
    const p = { ...collatz, wires: collatz.wires.filter((w) => w.from.port !== 'hist:n') };
    const t = trajectoryColumns(p, frame, 'n', ['7', '5'], [path([7, 22, 11]), path([5, 16])], { r: 0, c: 0 }, colName);
    expect(t.live).toBe(false);
    expect(t.rows).toEqual([['7', '5'], ['7', '5'], ['22', '16'], ['11', '']]);
  });
});

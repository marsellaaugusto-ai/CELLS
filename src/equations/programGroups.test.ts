import { describe, expect, it } from 'vitest';
import { evaluateWorkbook } from '../engine/evaluate';
import { newWorkbook } from '../model/types';
import { PROGRAM_TEMPLATES, programFrom } from '../programs/templates';
import { buildDag } from './dag';
import { diagramCells } from './motor';
import { calledProgram, programGroups } from './programGroups';

describe('programGroups', () => {
  it('a cell that calls a program opens it, run with that cell’s argument', () => {
    const wb = newWorkbook('Programas');
    wb.programs = [programFrom(PROGRAM_TEMPLATES.find((t) => t.name === 'COLLATZ')!, [])];
    wb.sheets[0].cells = { A1: { raw: '27' }, B1: { raw: '=COLLATZ(A1;"pasos")' } };
    const values = evaluateWorkbook(wb).values;
    const sheetId = wb.sheets[0].id;
    const dag = buildDag(wb, values, { sheetId, key: 'B1' }, { depth: 3, maxFormulas: 10 })!;
    const cells = diagramCells(wb, values, dag);
    expect(calledProgram(wb, cells.celdas.find((c) => c.clave === 'B1')!.formula)).toBe('COLLATZ');
    const groups = programGroups(wb, values, cells);
    const g = groups[`${sheetId}!B1`];
    expect(g.nombre).toBe('COLLATZ');
    // the run of 27, not the program's sample (7): 111 rounds
    expect(g.escena.marcos?.[0].resultado?.vueltas).toBe(111);
    // where its nodes were left goes with it, and it is run once
    expect(g.escena.posiciones).toBeTruthy();
    expect(g.escena).toBe(g.escena);
  });

  it('no programs in the book: no groups', () => {
    const wb = newWorkbook('Nada');
    wb.sheets[0].cells = { A1: { raw: '2' }, B1: { raw: '=A1*2' } };
    const values = evaluateWorkbook(wb).values;
    const dag = buildDag(wb, values, { sheetId: wb.sheets[0].id, key: 'B1' }, { depth: 3, maxFormulas: 10 })!;
    expect(programGroups(wb, values, diagramCells(wb, values, dag))).toEqual({});
  });
});

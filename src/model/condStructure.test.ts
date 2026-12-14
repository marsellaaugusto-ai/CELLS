import { describe, expect, it } from 'vitest';
import { applyStructure } from './structure';
import type { Workbook } from './types';

const book = (conditional: unknown[]): Workbook => ({
  sheets: [
    { id: 's', name: 'Hoja1', rows: 50, cols: 10, cells: {}, layout: { conditional } },
    { id: 't', name: 'Hoja2', rows: 50, cols: 10, cells: {}, layout: { conditional: [{ ref: 'A1:A3', rules: [{ type: 'expression', priority: 1, formulae: ['Hoja1!B5>0'] }] }] } },
  ],
} as unknown as Workbook);

const cf = (wb: Workbook, i = 0) => wb.sheets[i].layout!.conditional as { ref: string; rules: { formulae?: string[]; cellsText?: string }[] }[];

describe('formato condicional al insertar y borrar', () => {
  it('el bloque y sus fórmulas siguen a las celdas', () => {
    const wb = book([{ ref: 'B2:B6', rules: [{ type: 'expression', priority: 1, formulae: ['B2>PROMEDIO($B$2:$B$6)'], cellsText: 'B2>PROMEDIO($B$2:$B$6)' }] }]);
    const ins = applyStructure(wb, { sheetId: 's', axis: 'row', kind: 'insert', at: 0, count: 2 });
    expect(cf(ins)[0].ref).toBe('B4:B8');
    expect(cf(ins)[0].rules[0].formulae![0]).toBe('B4>PROMEDIO($B$4:$B$8)');
    expect(cf(ins)[0].rules[0].cellsText).toBe('B4>PROMEDIO($B$4:$B$8)');
    // The other sheet's rule that reads Hoja1 follows too.
    expect(cf(ins, 1)[0].rules[0].formulae![0]).toBe('Hoja1!B7>0');
    expect(cf(ins, 1)[0].ref).toBe('A1:A3');
    const col = applyStructure(wb, { sheetId: 's', axis: 'col', kind: 'insert', at: 0, count: 1 });
    expect(cf(col)[0].ref).toBe('C2:C6');
    expect(cf(col)[0].rules[0].formulae![0]).toBe('C2>PROMEDIO($C$2:$C$6)');
  });

  it('borrar la primera fila del bloque no deja #REF!; borrarlo entero lo quita', () => {
    const wb = book([{ ref: 'B2:B6', rules: [{ type: 'expression', priority: 1, formulae: ['B2>$B$1+B3'] }] }, { ref: 'D2:D3', rules: [{ type: 'dataBar', priority: 2 }] }]);
    const del = applyStructure(wb, { sheetId: 's', axis: 'row', kind: 'delete', at: 1, count: 1 });
    expect(cf(del)[0].ref).toBe('B2:B5');
    expect(cf(del)[0].rules[0].formulae![0]).toBe('B2>$B$1+B3');
    const gone = applyStructure(wb, { sheetId: 's', axis: 'row', kind: 'delete', at: 1, count: 2 });
    expect(cf(gone).map((b) => b.ref)).toEqual(['B2:B4']);
  });
});

describe('formato condicional al mover un bloque', () => {
  it('las reglas del bloque van con él', async () => {
    const { moveBlock } = await import('./moveBlock');
    const wb = book([
      { ref: 'B2:B6', rules: [{ type: 'expression', priority: 1, formulae: ['B2>$B$2'] }] },
      { ref: 'A1:C9', rules: [{ type: 'expression', priority: 2, formulae: ['B4>0'] }] },
    ]);
    const mv = moveBlock(wb, { sheetId: 's', src: { r0: 1, c0: 1, r1: 5, c1: 1 }, to: { r: 1, c: 4 } });
    expect(cf(mv)[0].ref).toBe('E2:E6');
    expect(cf(mv)[0].rules[0].formulae![0]).toBe('E2>$E$2');
    // A rule wider than the block stays, its reference to a moved cell follows.
    expect(cf(mv)[1].ref).toBe('A1:C9');
    expect(cf(mv)[1].rules[0].formulae![0]).toBe('E4>0');
  });
});

import { describe, expect, it } from 'vitest';
import { adjustReferences, applyStructure, type StructureChange } from './structure';
import type { Workbook } from './types';
import { evaluateWorkbook } from '../engine/evaluate';

const ins = (axis: 'row' | 'col', at: number, count = 1): StructureChange => ({ sheetId: 's1', axis, kind: 'insert', at, count });
const del = (axis: 'row' | 'col', at: number, count = 1): StructureChange => ({ sheetId: 's1', axis, kind: 'delete', at, count });
const adj = (f: string, ch: StructureChange, own = 'Hoja 1') => adjustReferences(f, own, 'Hoja 1', ch);

describe('references after inserting or deleting', () => {
  it('rows inserted above move references down, $ ones too', () => {
    expect(adj('=A1+A5*$B$7', ins('row', 2))).toBe('=A1+A6*$B$8');
    expect(adj('=SUMA(A2:A10)', ins('row', 4, 2))).toBe('=SUMA(A2:A12)'); // inside: the range grows
    expect(adj('=SUMA(A2:A10)', ins('row', 0))).toBe('=SUMA(A3:A11)');
    expect(adj('=SUMA(A2:A10)', ins('row', 10))).toBe('=SUMA(A2:A10)'); // just below: unchanged
  });

  it('deleted rows: the range shrinks, a reference to them is #REF!', () => {
    expect(adj('=A5+A9', del('row', 4))).toBe('=#REF!+A8');
    expect(adj('=SUMA(A2:A10)', del('row', 3, 2))).toBe('=SUMA(A2:A8)');
    expect(adj('=SUMA(A2:A3)', del('row', 1, 2))).toBe('=SUMA(#REF!)');
  });

  it('columns, other sheets, quoted names, text and function names', () => {
    expect(adj('=B1*C1', ins('col', 2))).toBe('=B1*D1');
    expect(adj("='Hoja 1'!C3+Datos!C3", ins('col', 0), 'Datos')).toBe("='Hoja 1'!D3+Datos!C3");
    expect(adj('=Datos!A1+A1', ins('row', 0), 'Datos')).toBe('=Datos!A1+A1');
    expect(adj('=LOG10(A2)&"A2"', ins('row', 0))).toBe('=LOG10(A3)&"A2"');
  });
});

describe('the book after inserting or deleting', () => {
  function book(): Workbook {
    return {
      id: 'b', name: 'b', updatedAt: '',
      sheets: [
        { id: 's1', name: 'Hoja 1', rows: 20, cols: 5, cells: { A1: { raw: '1' }, A2: { raw: '2' }, A3: { raw: '=SUMA(A1:A2)' } }, layout: { rowHeights: { 1: 40 }, merges: [{ r0: 1, c0: 0, r1: 1, c1: 2 }], groups: [{ id: 'g', name: 'G', rect: { r0: 2, c0: 0, r1: 2, c1: 0 } }] } },
        { id: 's2', name: 'Otra', rows: 20, cols: 5, cells: { A1: { raw: "='Hoja 1'!A3*2" } } },
      ],
      names: { Total: "'Hoja 1'!$A$3" },
    };
  }

  it('moves cells, sizes, merges, groups, names and formulas on other sheets — and still calculates', () => {
    const wb = applyStructure(book(), ins('row', 1));
    const [s1, s2] = wb.sheets;
    expect(Object.keys(s1.cells).sort()).toEqual(['A1', 'A3', 'A4']);
    expect(s1.cells.A4.raw).toBe('=SUMA(A1:A3)');
    expect(s1.rows).toBe(21);
    expect(s1.layout?.rowHeights).toEqual({ 2: 40 });
    expect(s1.layout?.merges).toEqual([{ r0: 2, c0: 0, r1: 2, c1: 2 }]);
    expect(s1.layout?.groups?.[0].rect).toEqual({ r0: 3, c0: 0, r1: 3, c1: 0 });
    expect(s2.cells.A1.raw).toBe("='Hoja 1'!A4*2");
    expect(wb.names?.Total).toBe("'Hoja 1'!$A$4");
    expect(evaluateWorkbook(wb).values.s2.A1).toBe(6);
  });

  it('deleting a row the formulas use leaves #REF!', () => {
    const wb = applyStructure(book(), del('row', 2));
    expect(wb.sheets[0].cells.A3).toBeUndefined();
    expect(wb.sheets[1].cells.A1.raw).toBe('=#REF!*2');
    expect(wb.sheets[0].layout?.groups).toEqual([]);
    expect(wb.sheets[0].rows).toBe(19);
  });

  it('variables of a cell, a column, a row and a block follow (a bug the random clicks found)', () => {
    const wb = { ...book(), vars: { 's1!B2': { symbol: 'a' }, 's1!col:C': { symbol: 'c' }, 's1!row:4': { symbol: 'r' }, 's1!blk:B3:D6': { symbol: 'T' } } };
    expect(Object.keys(applyStructure(wb, ins('row', 1)).vars!).sort()).toEqual(['s1!B3', 's1!blk:B4:D7', 's1!col:C', 's1!row:5']);
    expect(Object.keys(applyStructure(wb, ins('col', 0)).vars!).sort()).toEqual(['s1!C2', 's1!blk:C3:E6', 's1!col:D', 's1!row:4']);
    expect(Object.keys(applyStructure(wb, del('col', 1, 3)).vars!)).toEqual(['s1!row:4']);
  });

  it('3D views follow the cells they read', () => {
    const wb = book();
    wb.sheets[0].layout = { views3d: [{ id: 'v', kind: 'bars', range: 'B2:D4' }, { id: 'w', kind: 'surface', expr: '$A$3*sen(x)' }] };
    const out = applyStructure(wb, ins('row', 0)).sheets[0].layout?.views3d;
    expect(out?.[0].range).toBe('B3:D5');
    expect(out?.[1].expr).toBe('$A$4*sen(x)');
    expect(out?.[0].id).toBe('v');
  });
});

import { describe, expect, it } from 'vitest';
import { newWorkbook } from './types';
import { blockedBy, cannotGroup, groupAt, nextGroupName, type CellGroup } from './groups';
import { applyEdit } from '../state/workbook';
import { evaluateWorkbook } from '../engine/evaluate';

const G: CellGroup = { id: 'g1', name: 'Cargas', rect: { r0: 1, c0: 1, r1: 3, c1: 2 } }; // B2:C4

function book() {
  const wb = newWorkbook();
  const sheet = wb.sheets[0];
  sheet.cells = { A1: { raw: '2' }, B2: { raw: '=A1*10' }, D5: { raw: '=B2+1' } };
  sheet.layout = { groups: [G] };
  return { wb, sheetId: sheet.id };
}

describe('groups of cells', () => {
  it('finds the group of a cell', () => {
    expect(groupAt([G], 2, 2)?.name).toBe('Cargas');
    expect(groupAt([G], 0, 0)).toBeUndefined();
  });

  it('holds back every edit that changes a closed group, and lets the open one change', () => {
    const { wb, sheetId } = book();
    expect(blockedBy(wb, { type: 'setCell', sheetId, key: 'C3', raw: '1' }, null)?.name).toBe('Cargas');
    expect(blockedBy(wb, { type: 'setCell', sheetId, key: 'C3', raw: '1' }, 'g1')).toBeNull();
    expect(blockedBy(wb, { type: 'setCell', sheetId, key: 'D3', raw: '1' }, null)).toBeNull();
    // A paste or a fill that reaches into it, a clear or a format over it, sorting it, deleting its sheet.
    expect(blockedBy(wb, { type: 'paste', sheetId, r: 0, c: 0, rows: [['1', '2'], ['3', '4']] }, null)).not.toBeNull();
    expect(blockedBy(wb, { type: 'clear', sheetId, rect: { r0: 0, c0: 0, r1: 9, c1: 9 } }, null)).not.toBeNull();
    expect(blockedBy(wb, { type: 'format', sheetId, rect: { r0: 3, c0: 2, r1: 3, c1: 2 }, patch: { bold: true } }, null)).not.toBeNull();
    expect(blockedBy(wb, { type: 'sortRows', sheetId, rect: { r0: 0, c0: 1, r1: 9, c1: 1 }, byCol: 1, desc: false }, null)).not.toBeNull();
    expect(blockedBy(wb, { type: 'deleteSheet', sheetId }, null)).not.toBeNull();
    // Rows: inserting before it moves it (fine); inside it would split it; deleting across it, no.
    expect(blockedBy(wb, { type: 'structure', sheetId, axis: 'row', kind: 'insert', at: 1, count: 1 }, null)).toBeNull();
    expect(blockedBy(wb, { type: 'structure', sheetId, axis: 'row', kind: 'insert', at: 2, count: 1 }, null)?.name).toBe('Cargas');
    expect(blockedBy(wb, { type: 'structure', sheetId, axis: 'row', kind: 'delete', at: 3, count: 2 }, null)?.name).toBe('Cargas');
    expect(blockedBy(wb, { type: 'structure', sheetId, axis: 'col', kind: 'delete', at: 4, count: 1 }, null)).toBeNull();
    // Changes that don't write its cells go through.
    expect(blockedBy(wb, { type: 'addRows', sheetId, count: 5 }, null)).toBeNull();
  });

  it('keeps calculating: its cells read their data and feed the rest', () => {
    const { wb, sheetId } = book();
    const next = applyEdit(wb, { type: 'setCell', sheetId, key: 'A1', raw: '3' });
    const v = evaluateWorkbook(next).values[sheetId];
    expect([v.B2, v.D5]).toEqual([30, 31]);
  });

  it('names new groups and keeps them apart', () => {
    expect(nextGroupName([G, { ...G, id: 'g2', name: 'Grupo 1' }])).toBe('Grupo 2');
    expect(cannotGroup([G], { r0: 3, c0: 2, r1: 5, c1: 5 })).toContain('Cargas');
    expect(cannotGroup([G], { r0: 5, c0: 0, r1: 6, c1: 0 })).toBeNull();
  });
});

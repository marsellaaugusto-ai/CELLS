import { describe, expect, it } from 'vitest';
import { applyBorders, clearFormats, copyFormats } from './cellFormats';
import { autoSum } from './autoSum';
import { findCells, replaceIn } from './find';
import { specialBlock, valueAsRaw } from '../state/clipboard';
import type { Sheet } from './types';

const R = (r0: number, c0: number, r1: number, c1: number) => ({ r0, c0, r1, c1 });
const sheet = (cells: Sheet['cells']): Sheet => ({ id: 's', name: 'H', rows: 50, cols: 10, cells });

describe('borders', () => {
  it('draws the outline of a block only on its edge', () => {
    const c = applyBorders({}, R(0, 0, 1, 1), 'outer');
    expect(c.A1.fmt?.border).toEqual({ top: { style: 'thin' }, left: { style: 'thin' } });
    expect(c.B2.fmt?.border).toEqual({ right: { style: 'thin' }, bottom: { style: 'thin' } });
  });
  it('inner lines, then none takes everything off and drops empty cells', () => {
    let c = applyBorders({ A1: { raw: '1' } }, R(0, 0, 0, 1), 'inner', { style: 'thick' });
    expect(c.A1.fmt?.border).toEqual({ right: { style: 'thick' } });
    expect(c.B1.fmt?.border).toEqual({ left: { style: 'thick' } });
    c = applyBorders(c, R(0, 0, 0, 1), 'none');
    expect(c.A1).toEqual({ raw: '1' });
    expect(c.B1).toBeUndefined();
  });
});

describe('formats', () => {
  it('clear formats keeps values', () => {
    expect(clearFormats({ A1: { raw: '5', fmt: { bold: true } }, A2: { raw: '', fmt: { bold: true } } }, R(0, 0, 1, 0))).toEqual({ A1: { raw: '5' } });
  });
  it('the painter repeats the source pattern', () => {
    const from = { A1: { raw: '', fmt: { bold: true } }, A2: { raw: 'x', fmt: { italic: true } } };
    const c = copyFormats(from, R(0, 0, 1, 0), { C1: { raw: '9' } }, R(0, 2, 3, 2));
    expect([c.C1.fmt, c.C2.fmt, c.C3.fmt, c.C4.fmt]).toEqual([{ bold: true }, { italic: true }, { bold: true }, { italic: true }]);
    expect(c.C1.raw).toBe('9');
  });
});

describe('autosum', () => {
  it('sums the numbers above, else to the left', () => {
    const v = { A1: 1, A2: 2, A3: 3, C5: 4, D5: 5 };
    expect(autoSum(sheet({}), v, R(3, 0, 3, 0))).toEqual([{ key: 'A4', raw: '=SUM(A1:A3)' }]);
    expect(autoSum(sheet({}), v, R(4, 4, 4, 4))).toEqual([{ key: 'E5', raw: '=SUM(C5:D5)' }]);
  });
  it('a block gets totals under each column', () => {
    const v = { A1: 1, A2: 2, B1: 3, B2: 'x' };
    expect(autoSum(sheet({}), v, R(0, 0, 1, 1))).toEqual([{ key: 'A3', raw: '=SUM(A1:A2)' }, { key: 'B3', raw: '=SUM(B1:B2)' }]);
  });
});

describe('find and replace', () => {
  const s = sheet({ A1: { raw: 'Costo total' }, B2: { raw: '=A9*2' }, C3: { raw: 'costo' } });
  it('finds by what cells show or by formulas', () => {
    expect(findCells(s, { B2: 42 }, 'costo')).toEqual(['A1', 'C3']);
    expect(findCells(s, { B2: 42 }, 'costo', { matchCase: true })).toEqual(['C3']);
    expect(findCells(s, { B2: 42 }, 'costo', { wholeCell: true })).toEqual(['C3']);
    expect(findCells(s, { B2: 42 }, '42')).toEqual(['B2']);
    expect(findCells(s, { B2: 42 }, 'A9', { inFormulas: true })).toEqual(['B2']);
  });
  it('replaces every match, keeping the rest', () => {
    expect(replaceIn('Costo y costo', 'costo', 'precio')).toBe('precio y precio');
    expect(replaceIn('a.b', '.', '+')).toBe('a+b');
  });
});

describe('paste special', () => {
  it('values and transpose', () => {
    const src = sheet({ A1: { raw: '=1+1' }, B1: { raw: '=A1*2' }, A2: { raw: '007' } });
    const clip = { sheetId: 's', rect: R(0, 0, 1, 1), cut: false, text: '' };
    expect(specialBlock(src, { A1: 2, B1: 4, A2: '007' }, clip, R(5, 5, 5, 5), 'values').rows).toEqual([['2', '4'], ["'007", '']]);
    expect(specialBlock(src, {}, clip, R(0, 3, 0, 3), 'transpose').rows).toEqual([['=1+1', '007'], ['=C2*2', '']]);
    expect(valueAsRaw(true)).toBe('TRUE');
  });
});

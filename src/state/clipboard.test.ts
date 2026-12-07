import { describe, expect, it } from 'vitest';
import { fillBlock, makeClip, pasteBlock } from './clipboard';
import type { Sheet } from '../model/types';

const sheet = (cells: Record<string, string>): Sheet => ({
  id: 's', name: 'Hoja 1', rows: 100, cols: 26,
  cells: Object.fromEntries(Object.entries(cells).map(([k, raw]) => [k, { raw }])),
});
const rect = (r0: number, c0: number, r1 = r0, c1 = c0) => ({ r0, c0, r1, c1 });

describe('copy and paste', () => {
  const s = sheet({ A1: '1', B1: '=A1*2', A2: 'dos\tpartes' });

  it('moves the formulas it copied', () => {
    const clip = makeClip(s, rect(0, 0, 0, 1), false);
    expect(pasteBlock(clip.text, rect(4, 2), clip)).toEqual({ r: 4, c: 2, rows: [['1', '=C5*2']] });
  });

  it('keeps cut formulas as they are and pastes outside text as it is', () => {
    const cut = makeClip(s, rect(0, 1), true);
    expect(pasteBlock(cut.text, rect(4, 4), cut)!.rows).toEqual([['=A1*2']]);
    expect(pasteBlock('=A1\t3', rect(2, 2), null)!.rows).toEqual([['=A1', '3']]);
  });

  it('repeats a block over a selection that holds it a whole number of times', () => {
    const clip = makeClip(s, rect(0, 1), false);
    expect(pasteBlock(clip.text, rect(1, 1, 3, 1), clip)!.rows).toEqual([['=A2*2'], ['=A3*2'], ['=A4*2']]);
    // Not a whole number of times: pasted once.
    expect(pasteBlock('1\t2', rect(0, 0, 0, 2), null)!.rows).toEqual([['1', '2']]);
  });

  it('keeps tabs inside a cell', () => {
    const clip = makeClip(s, rect(1, 0), false);
    expect(pasteBlock(clip.text, rect(5, 0), clip)!.rows).toEqual([['dos\tpartes']]);
  });
});

describe('fill', () => {
  it('repeats the cells with their formulas moved', () => {
    const s = sheet({ A1: '5', B1: '=A1+1' });
    expect(fillBlock(s, rect(0, 0, 0, 1), rect(0, 0, 2, 1)).rows).toEqual([['5', '=A1+1'], ['5', '=A2+1'], ['5', '=A3+1']]);
  });

  it('continues a series of numbers, in any direction', () => {
    const s = sheet({ A1: '1', A2: '3', B1: 'x', B2: 'y' });
    expect(fillBlock(s, rect(0, 0, 1, 1), rect(0, 0, 3, 1)).rows).toEqual([['1', 'x'], ['3', 'y'], ['5', 'x'], ['7', 'y']]);
    const t = sheet({ C1: '10', D1: '20' });
    expect(fillBlock(t, rect(0, 2, 0, 3), rect(0, 0, 0, 3)).rows).toEqual([['-10', '0', '10', '20']]);
  });
});

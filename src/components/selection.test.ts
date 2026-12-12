import { describe, expect, it } from 'vitest';
import { activeOf, stepInBlock, type Selection } from './selection';

// B2:C3, started at B2.
const block: Selection = { anchor: { r: 1, c: 1 }, focus: { r: 2, c: 2 } };
const walk = (step: 'down' | 'up' | 'right' | 'left', n: number) => {
  let s = block;
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    s = stepInBlock(s, step)!;
    const a = activeOf(s);
    out.push(`${'ABCD'[a.c]}${a.r + 1}`);
  }
  return out;
};

describe('the active cell inside a selected block', () => {
  it('is where the selection started', () => {
    expect(activeOf(block)).toEqual({ r: 1, c: 1 });
  });
  it('Enter goes down each column and on to the next, and back to the start', () => {
    expect(walk('down', 4)).toEqual(['B3', 'C2', 'C3', 'B2']);
    expect(walk('up', 2)).toEqual(['C3', 'C2']);
  });
  it('Tab goes along each row and on to the next', () => {
    expect(walk('right', 4)).toEqual(['C2', 'B3', 'C3', 'B2']);
    expect(walk('left', 1)).toEqual(['C3']);
  });
  it('keeps the block selected; a single cell has no block to walk', () => {
    const s = stepInBlock(block, 'down')!;
    expect([s.anchor, s.focus]).toEqual([block.anchor, block.focus]);
    expect(stepInBlock({ anchor: { r: 0, c: 0 }, focus: { r: 0, c: 0 } }, 'down')).toBeNull();
  });
});

import { addLines, blocksOf, fromBlocks, isSelected, nextCorner, parseSelection, removeCell, selectionLabel } from './selection';

describe('selecting like Excel', () => {
  const R = (r0: number, c0: number, r1: number, c1: number) => ({ r0, c0, r1, c1 });
  it('Ctrl + click on a selected cell takes it out, splitting the block', () => {
    const s = fromBlocks([R(0, 0, 2, 2)]);
    const out = removeCell(s, { r: 1, c: 1 });
    expect(isSelected(out, { r: 1, c: 1 })).toBe(false);
    for (const [r, c] of [[0, 0], [0, 2], [1, 0], [1, 2], [2, 1]]) expect(isSelected(out, { r, c })).toBe(true);
    expect(blocksOf(out).reduce((n, b) => n + (b.r1 - b.r0 + 1) * (b.c1 - b.c0 + 1), 0)).toBe(8);
    // The last cell left can't be taken out.
    expect(removeCell(fromBlocks([R(4, 4, 4, 4)]), { r: 4, c: 4 })).toEqual({ anchor: { r: 4, c: 4 }, focus: { r: 4, c: 4 } });
  });
  it('labels every block, whole rows and columns as Excel does', () => {
    expect(selectionLabel(fromBlocks([R(0, 0, 0, 0), R(0, 2, 2, 4)]), 100, 26)).toBe('A1, C1:E3');
    expect(selectionLabel(fromBlocks([R(0, 2, 99, 3), R(4, 0, 5, 25)]), 100, 26)).toBe('C:D, 5:6');
  });
  it('reads what is typed in the name box', () => {
    expect(parseSelection('b2:d10', 100, 26)).toEqual([R(1, 1, 9, 3)]);
    expect(parseSelection('$A$1; D4:C2, E', 100, 26)).toEqual([R(0, 0, 0, 0), R(1, 2, 3, 3), R(0, 4, 99, 4)]);
    expect(parseSelection('3:5', 100, 26)).toEqual([R(2, 0, 4, 25)]);
    expect(parseSelection('A200', 100, 26)).toBeNull();
    expect(parseSelection('hola mundo', 100, 26)).toBeNull();
  });
  it('Ctrl + click on a header adds the line as another block', () => {
    const s = addLines(fromBlocks([R(1, 1, 2, 2)]), R(0, 4, 99, 4));
    expect(blocksOf(s)).toEqual([R(1, 1, 2, 2), R(0, 4, 99, 4)]);
  });
  it('Ctrl + . walks the corners clockwise and Shift + arrows then grow from the other side', () => {
    let s = fromBlocks([R(1, 1, 3, 4)]);
    s = nextCorner(s);
    expect(s.anchor).toEqual({ r: 1, c: 4 });
    expect(s.focus).toEqual({ r: 3, c: 1 });
    s = nextCorner(nextCorner(nextCorner(s)));
    expect(s.anchor).toEqual({ r: 1, c: 1 });
  });
});

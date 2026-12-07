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

import { describe, expect, it } from 'vitest';
import { newWorkbook } from '../model/types';
import { copiedNeighbour, copyOrigin } from './copies';

describe('values copied down a column', () => {
  it('a neighbour above or to the left, and nothing else', () => {
    expect(copiedNeighbour('=O5', 'O6')).toBe('O5');
    expect(copiedNeighbour('=+$C4', 'D4')).toBe('C4');
    expect(copiedNeighbour('=O4', 'O6')).toBeNull();
    expect(copiedNeighbour('=O5*2', 'O6')).toBeNull();
  });

  it('the origin and the size of the run', () => {
    const s = newWorkbook('C').sheets[0];
    s.cells = { O5: { raw: '0,18' }, O6: { raw: '=O5' }, O7: { raw: '=O6' }, O8: { raw: '=O7' }, O9: { raw: '=O8*2' } };
    expect(copyOrigin(s, 'O8')).toEqual({ origin: 'O5', count: 4 });
    expect(copyOrigin(s, 'O5')).toBeNull();
  });
});

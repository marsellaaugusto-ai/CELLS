import { describe, expect, it } from 'vitest';
import { diagramNumber } from './numbers';
import { readNumber } from '../components/whatif/shared';

describe('diagramNumber', () => {
  it('writes a decimal comma and a thousands dot, like the sheet', () => {
    expect(diagramNumber(4845.5, 3)).toBe('4.845,5');
    expect(diagramNumber(0.1, 3)).toBe('0,1');
  });
  it('never makes a small whole number look like thousands', () => {
    expect(diagramNumber(83, 3)).toBe('83');
    expect(diagramNumber(90, 3)).toBe('90');
  });
  it('keeps powers of ten for the very small and the very large', () => {
    expect(diagramNumber(8.3e-10, 3)).toBe('8,300e-10');
    expect(diagramNumber(3.4e7, 0)).toBe('3,4e+7');
  });
  it('shows a tiny leftover as 0, not -0', () => {
    expect(diagramNumber(-0.00001, 2)).toBe('-1,00e-5');
    expect(diagramNumber(-0.0004, 2)).toBe('-4,00e-4');
    expect(diagramNumber(-0.004, 2)).toBe('0');
  });
  it('reads back what it writes', () => {
    for (const v of [4845.5, 0.1, 83, 1200, -12.25]) expect(readNumber(diagramNumber(v, 3))).toBe(v);
  });
});

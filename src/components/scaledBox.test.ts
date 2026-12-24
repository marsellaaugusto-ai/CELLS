import { describe, expect, it } from 'vitest';
import { scaledStyles } from './scaledBox';

describe('scaledStyles', () => {
  it('gives the outer box the scaled size, in both directions', () => {
    const s = scaledStyles(977, 324, 1.69);
    expect(s.outer).toEqual({ width: 1652, height: 548 });
    expect(s.inner).toEqual({ transform: 'scale(1.69)', transformOrigin: '0 0' });
  });
  it('needs no transform at 100 %, and keeps the drawing whole before it is measured', () => {
    expect(scaledStyles(500, 200, 1)).toEqual({ outer: { width: 500, height: 200 }, inner: {} });
    expect(scaledStyles(0, 0, 2).outer).toEqual({});
  });
});

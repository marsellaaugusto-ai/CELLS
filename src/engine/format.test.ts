import { describe, expect, it } from 'vitest';
import { fitGeneral, formatValue } from './format';

describe('the General format', () => {
  it('shows rounding noise as 0, never as -0', () => {
    expect(formatValue(-1.6653345369377348e-16)).toBe('0');
  });

  it('rounds to fit the column, as Excel does', () => {
    expect(fitGeneral(0.4082482905, 20)).toBe('0,4082482905');
    expect(fitGeneral(0.4082482905, 7)).toBe('0,40825');
    expect(fitGeneral(-0.4082482905, 7)).toBe('-0,4082');
    expect(fitGeneral(12, 2)).toBe('12');
    expect(fitGeneral(1.234e-7, 8)).toBe('1,23E-07');
    expect(fitGeneral(123456789, 5)).toBe('1E+08');
    expect(fitGeneral(123456789, 3)).toBe('###');
  });
});

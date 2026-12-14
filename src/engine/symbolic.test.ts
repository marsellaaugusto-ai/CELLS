import { describe, expect, it } from 'vitest';
import { derivativeText } from './symbolic';
import { compile } from '../canvas/expr';

const cases: [string, string][] = [
  ['x^2', '2x'],
  ['3x^4 - 2x + 7', '12x³ - 2'],
  ['sen(x)', 'cos(x)'],
  ['x^2 sen(x)', '2x·sen(x) + x²·cos(x)'],
  ['e^x', 'e^x'],
  ['exp(-x^2)', '-2x·exp(-x²)'],
  ['ln(x)', '1/x'],
  ['1/x', '-1/x²'],
  ['raiz(x)', '1/(2·raiz(x))'],
  ['x^3 y', '3x²·y'],
  ['abs(x - 1) + 1/(x + 2)', 'signo(x - 1) - 1/(x + 2)²'],
];

describe('derivativeText', () => {
  for (const [f, want] of cases) it(`d/dx ${f}`, () => expect(derivativeText(f)).toBe(want));

  it('agrees with the numbers, and can be read again', () => {
    for (const f of ['tan(x)', 'atan(x^2)', 'x^x', 'ln(1+x^2)/x', 'cosh(2x)·sen(x)', 'log(x)', 'cbrt(x)', '2^x', 'asen(x/2)']) {
      const g = compile(derivativeText(f), ['x']);
      const F = compile(f, ['x']);
      const x = 0.7, h = 1e-5;
      const num = (F({ x: x + h }) - F({ x: x - h })) / (2 * h);
      expect(g({ x }), f).toBeCloseTo(num, 5);
    }
  });

  it('higher orders and other variables', () => {
    expect(derivativeText('x^5', 'x', 3)).toBe('60x²');
    expect(derivativeText('sen(x)', 'x', 4)).toBe('sen(x)');
    expect(derivativeText('x^2 + t^3', 't')).toBe('3t²');
    expect(derivativeText('A1*x^2')).toBe('2A1·x');
  });

  it('says which function it cannot derive', () => {
    expect(() => derivativeText('zeta(x)')).toThrow(/zeta/);
  });
});

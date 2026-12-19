import { describe, expect, it } from 'vitest';
import { callTex, functionTex, isAnalytic, variableOf } from './analytic';
import { parseFormula } from './parse';

const cell = (r: string) => `[${r}]`;

describe('analytic', () => {
  it('writes the function text as math, with its cells', () => {
    expect(functionTex('x^2 sen(x)', 'x', cell)).toBe('x^{2} \\cdot \\operatorname{sen}\\left(x\\right)');
    expect(functionTex('A1*x^3 + 0,5', 'x', cell)).toBe('[A1] \\cdot x^{3} + 0{,}5');
    expect(functionTex('e^(-x^2)', 'x', cell)).toBe('e^{-x^{2}}');
    expect(functionTex('1/(1+$B$2*t)', 't', cell)).toBe('\\frac{1}{1 + [B2] \\cdot t}');
  });
  it('keeps text it cannot read, in quotes', () => {
    expect(functionTex('x +* 2', 'x', cell)).toBe('\\text{«x +* 2»}');
  });
  it('reads the call as derivative, value of a derivative, integral or value', () => {
    expect(callTex('DERIVATIVE', 'f', 'x', () => null)).toBe('\\frac{df}{dx}');
    expect(callTex('DERIVATIVE', 'f', 'x', (i) => (i === 1 ? '2' : null))).toBe('\\frac{d^{2}f}{dx^{2}}');
    expect(callTex('NDERIV', 'f', 'x', (i) => (i === 1 ? 'x_0' : null))).toBe("f'\\left(x_0\\right)");
    expect(callTex('INTEGRATE', 'f', 'x', (i) => ['', '0', '\\pi'][i] ?? null)).toBe('\\int_{0}^{\\pi} f(x)\\,dx');
    expect(callTex('EVALEXPR', 'g', 't', (i) => (i === 1 ? '3' : null))).toBe('g\\left(3\\right)');
  });
  it('finds the calculus calls and their variable in a formula', () => {
    const tree = parseFormula('=DERIVADA("t^2 + A1"; 1; "t")');
    expect(tree && tree.t === 'fn' && isAnalytic(tree)).toBe(true);
    if (tree.t === 'fn') expect(variableOf(tree)).toBe('t');
    const fromCell = parseFormula('=DERIVADA(B4)');
    expect(fromCell && isAnalytic(fromCell)).toBe(true);
    const plain = parseFormula('=SUMA(A1:A3)');
    expect(plain && isAnalytic(plain)).toBe(false);
  });
});

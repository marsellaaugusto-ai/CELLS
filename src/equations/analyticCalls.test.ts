import { describe, expect, it } from 'vitest';
import { engineCalls } from './analyticCalls';
import { parseFormula, type Node } from './parse';

const read = (raw: string, cells: Record<string, string> = {}) => engineCalls(parseFormula(raw), (r) => cells[r.key] ?? null);
const call = (n: Node): unknown[] => (n.t === 'fn' ? [n.f, ...n.args.map((a) => (a.t === 'str' ? a.v : a.t === 'num' ? a.v : a.t === 'ref' ? a.key : a))] : [n]);

describe('engineCalls', () => {
  it('puts the variable second, as the engine reads it', () => {
    expect(call(read('=INTEGRAR("x^2*B4"; 0; A1)'))).toEqual(['INTEGRAR', 'x^2*B4', 'x', 0, 'A1']);
    expect(call(read('=DERIVAR("x^3"; 2)'))).toEqual(['DERIVADA', 'x^3', 'x', 2]);
    expect(call(read('=DERIVADA("x^3")'))).toEqual(['DERIVAR', 'x^3', 'x']);
    expect(call(read('=EVALUAR("x^2"; 3)'))).toEqual(['EVALUAR', 'x^2', 'x', 3]);
    expect(call(read('=EVALUAR("x^2"; "x"; 3)'))).toEqual(['EVALUAR', 'x^2', 'x', 3]);
  });
  it('the variable: the one typed, or the one the function uses', () => {
    expect(call(read('=INTEGRAR("a*u"; 0; 1; "u")'))).toEqual(['INTEGRAR', 'a*u', 'u', 0, 1]);
    expect(call(read('=INTEGRAR("exp(-t)"; 0; 1)'))).toEqual(['INTEGRAR', 'exp(-t)', 't', 0, 1]);
  });
  it('the function from a cell with a text, and infinite limits', () => {
    expect(call(read('=INTEGRAR(B4; "-inf"; "inf")', { B4: 'e^(-x^2)' }))).toEqual(['INTEGRAR', 'e^(-x^2)', 'x', { t: 'neg', a: { t: 'ext', text: '∞' } }, { t: 'ext', text: '∞' }]);
  });
  it('what the engine can’t write stays as it was', () => {
    expect(call(read('=DERIVADA("x^3"; 2)'))[0]).toBe('DERIVATIVE'); // a second derivative
    expect(call(read('=INTEGRAR("x^(";0;1)'))[0]).toBe('INTEGRATE'); // a text it can't read
    expect(call(read('=INTEGRAR(B4;0;1)'))[0]).toBe('INTEGRATE'); // a cell without a text
  });
});

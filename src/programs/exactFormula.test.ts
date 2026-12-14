import { describe, expect, it } from 'vitest';
import '../engine/evaluate';
import { EXTRA_FUNCTIONS } from '../engine/functions';
import { runProgram } from './run';
import { programFunctions } from './functions';
import { PROGRAM_TEMPLATES, programFrom } from './templates';
import { prepareExact } from './exactFormula';
import { parseExactComplex, exactComplexLabel } from '../exact/complexText';
import type { IterateNode, Program, PValue } from './types';

const make = (id: string) => programFrom(PROGRAM_TEMPLATES.find((t) => t.id === id)!, []);
const run = (p: Program, args: PValue[]) => runProgram(p, args, { functions: { ...EXTRA_FUNCTIONS, ...programFunctions([p], EXTRA_FUNCTIONS) }, trace: true });
const out = (r: ReturnType<typeof run>, name: string) => r.outputs.find((o) => o.name === name)!.value;
const col = (v: PValue) => (v as unknown[][]).map((r) => r[0]);
const exactly = (p: Program) => {
  (p.nodes.find((n) => n.kind === 'iterate') as IterateNode).exact = true;
  return p;
};

describe('fórmulas con fracciones', () => {
  const ev = (f: string, b: Record<string, PValue> = {}) => prepareExact(f).run(new Map(Object.entries(b)));

  it('aritmética y funciones IM sin redondeo', () => {
    expect(ev('1/3+1/6')).toBe('1/2');
    expect(ev('COMPLEJO(a/d;b/d)', { a: 3, b: 4, d: 2 })).toBe('(3/2)+2i');
    expect(ev('IM.REAL(z)', { z: '(37/32)+(27/32)i' })).toBe('37/32');
    expect(ev('IMAGINARIO(z)/2', { z: '(37/32)-(27/32)i' })).toBe('-27/64');
    expect(ev('IM.SUSTR(z;1)', { z: '(1/2)+i' })).toBe('-(1/2)+i');
    expect(ev('0,1+0,2')).toBe('3/10');
    expect(ev('2^-3')).toBe('1/8');
    expect(ev('RESIDUO(-7/2;2)')).toBe('1/2');
    expect(ev('REDONDEAR(5/2;0)')).toBe(3);
    expect(ev('REDONDEAR(-5/2;0)')).toBe(-3);
    expect(ev('ES.PAR(7/2)')).toBe(false);
    expect(ev('ES.PAR(9/2)')).toBe(true);
    expect(ev('SI(a>1/3;"sí";"no")', { a: '1/2' })).toBe('sí');
    expect(ev('1/0')).toEqual({ error: '#DIV/0!' });
  });

  it('IM.ABS de un complejo da un decimal (√2), que se compara bien', () => {
    expect(ev('IM.ABS(z)', { z: '1+i' })).toBeCloseTo(Math.SQRT2, 14);
    expect(ev('IM.ABS(IM.SUSTR(z;1))<1E-9', { z: '1+(1/2147483648)i' })).toBe(true);
  });

  it('Herón con fracciones: 3/2, 17/12, 577/408…', () => {
    const r = run(exactly(make('heron')), [2, 1]);
    expect(col(out(r, 'historial')).slice(0, 4)).toEqual([1, '3/2', '17/12', '577/408']);
    expect(r.problems).toEqual([]);
  });

  it('una función sin versión con fracciones se avisa y se calcula con decimales', () => {
    expect(() => prepareExact('SENO(x)')).toThrow();
    const p = exactly(make('heron'));
    const f = p.nodes.find((n) => n.kind === 'formula') as { formula: string };
    f.formula = '(x + a/x)/2 + 0*SENO(x)';
    const r = run(p, [2, 1]);
    expect(Math.abs((out(r, 'raíz') as number) - Math.SQRT2)).toBeLessThan(1e-9);
    expect(r.problems.map((x) => x.message)).toContain('Esta fórmula usa una función sin versión con fracciones: se calcula con decimales');
  });

  it('Collatz 3z+1 desde 3+4i: 229 vueltas y el final exacto, con 2¹⁵¹ abajo', () => {
    const r = run(exactly(make('collatz-3z')), ['3+4i']);
    expect(out(r, 'pasos')).toBe(229);
    const hist = col(out(r, 'historial'));
    expect(hist[1]).toBe('10+12i');
    expect(hist[2]).toBe('5+6i');
    expect(hist.some((v) => /\/2\)/.test(String(v)))).toBe(true);
    const last = parseExactComplex(hist[hist.length - 1])!;
    expect(last.im.n).toBe(1824800363140073127359051977856583921n);
    expect(last.im.d).toBe(2n ** 151n);
    expect(exactComplexLabel(last)).toMatch(/^\(2854495383587119398976498811539938294908909327\/2¹⁵¹\)\+\(1824800363140073127359051977856583921\/2¹⁵¹\)i$/);
  });
});

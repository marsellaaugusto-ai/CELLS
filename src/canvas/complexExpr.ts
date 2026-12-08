// The canvas's expressions read with complex numbers, for maps of the plane w = f(z):
// "z^2", "e^z", "1/z", "z + 1/z", "conj(z)", "(z - A1)/(z + A1)". The variable is z; i is the
// imaginary unit; x and y are the real and imaginary parts of z (so x - i y is conj(z)).

import { ExprError, parse, type Node } from './expr';
import * as C from '../engine/complex';
import type { Complex } from '../engine/complex';
import { gamma, zeta } from '../engine/zeta';

export type ComplexFn = (z: Complex) => Complex;

const NAN: Complex = { re: NaN, im: NaN };
const real = (v: number): Complex => ({ re: v, im: 0 });

/** z^w: a real exponent by De Moivre (integer powers exactly), any other as e^(w·ln z). */
function power(z: Complex, w: Complex): Complex {
  if (w.im === 0) return C.pow(z, w.re);
  if (z.re === 0 && z.im === 0) return w.re > 0 ? z : NAN;
  return C.exp(C.mul(w, C.ln(z)));
}

const FUNCS: Record<string, (...a: Complex[]) => Complex> = {
  sin: C.sin,
  cos: C.cos,
  tan: (z) => C.div(C.sin(z), C.cos(z)),
  sinh: (z) => C.mul({ re: 0, im: -1 }, C.sin(C.mul({ re: 0, im: 1 }, z))),
  cosh: (z) => C.cos(C.mul({ re: 0, im: 1 }, z)),
  tanh: (z) => C.div(C.mul({ re: 0, im: -1 }, C.sin(C.mul({ re: 0, im: 1 }, z))), C.cos(C.mul({ re: 0, im: 1 }, z))),
  exp: C.exp,
  ln: C.ln,
  log: (z, b) => C.div(C.ln(z), C.ln(b ?? real(10))),
  sqrt: (z) => C.pow(z, 0.5),
  abs: (z) => real(C.abs(z)),
  re: (z) => real(z.re),
  im: (z) => real(z.im),
  conj: C.conj,
  arg: (z) => real(C.arg(z)),
  pow: (z, w) => power(z, w),
  sec: (z) => C.div(real(1), C.cos(z)),
  csc: (z) => C.div(real(1), C.sin(z)),
  cot: (z) => C.div(C.cos(z), C.sin(z)),
  zeta,
  gamma,
};

type Env = { z: Complex };
type Fn = (env: Env) => Complex;

function toFunction(n: Node, cell: (ref: string) => Complex, variable: string): Fn {
  const at = (m: Node) => toFunction(m, cell, variable);
  switch (n.k) {
    case 'num': { const v = real(n.v); return () => v; }
    case 'cell': { const v = cell(n.ref); return () => v; }
    case 'var':
      if (n.name === 'i') { const i = { re: 0, im: 1 }; return () => i; }
      if (n.name === variable) return (env) => env.z;
      if (n.name === 'x') return (env) => real(env.z.re);
      if (n.name === 'y') return (env) => real(env.z.im);
      return (env) => env.z;
    case 'neg': { const a = at(n.a); return (env) => { const v = a(env); return { re: -v.re, im: -v.im }; }; }
    case 'call': {
      const f = FUNCS[n.name];
      if (!f) throw new ExprError(`${n.name} no se puede usar con números complejos.`);
      const args = n.args.map(at);
      return (env) => {
        try {
          return f(...args.map((a) => a(env)));
        } catch {
          return NAN; // ln 0, 1/0: no value there
        }
      };
    }
    case 'bin': {
      const a = at(n.a), b = at(n.b);
      switch (n.op) {
        case '+': return (env) => C.add(a(env), b(env));
        case '-': return (env) => C.sub(a(env), b(env));
        case '*': return (env) => C.mul(a(env), b(env));
        case '/': return (env) => {
          const d = b(env);
          return d.re === 0 && d.im === 0 ? NAN : C.div(a(env), d);
        };
        default: return (env) => power(a(env), b(env));
      }
    }
  }
}

/**
 * Compiles w = f(z). Cells are read once, through `cell`, as complex numbers (3+2i or plain
 * numbers). Throws ExprError with a message in Spanish.
 *
 * With `variable` 'x', a real function f(x) is read at complex x instead (for its Taylor
 * coefficients): then x is the complex variable and there is no y.
 */
export function compileComplex(src: string, cell: (ref: string) => Complex | null = () => null, variable: 'z' | 'x' = 'z'): ComplexFn {
  const vars = variable === 'z' ? ['z', 'i', 'x', 'y'] : ['x', 'i'];
  const f = toFunction(parse(src, vars), (ref) => cell(ref) ?? NAN, variable);
  return (z) => f({ z });
}

export function tryCompileComplex(src: string | undefined, cell?: (ref: string) => Complex | null, variable: 'z' | 'x' = 'z'): { f: ComplexFn } | { error: string } {
  try {
    return { f: compileComplex(src ?? '', cell, variable) };
  } catch (e) {
    return { error: e instanceof ExprError ? e.message : 'No se pudo leer la expresión.' };
  }
}

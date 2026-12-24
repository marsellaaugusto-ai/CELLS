// Cálculo con complejos y listas: el mismo árbol de cálculo (Expr) que el proceso paso a paso, pero con
// valores que pueden ser un número, un complejo (a + bi) o una lista de números.
// - Con complejos: suma, resta, producto, división, potencia, raíz, exp, ln, módulo |z|.
// - Con listas: cada operación va elemento por elemento (una lista con un número, a cada elemento), y
//   máx, mín, promedio y redondear con una lista dan un número.
// El proceso paso a paso sigue siendo solo con números reales (calculo/pasos.ts); esto da el resultado.

import type { Expr } from './pasos';
import type { Complejo } from '../tarjeta/valores';

export type ValorCalculo = number | Complejo | number[];

const esC = (x: ValorCalculo): x is Complejo => typeof x === 'object' && !Array.isArray(x);
const esL = (x: ValorCalculo): x is number[] => Array.isArray(x);
const c = (x: number | Complejo): Complejo => (typeof x === 'number' ? { re: x, im: 0 } : x);
/** un complejo sin parte imaginaria vuelve a ser un número */
const simple = (z: Complejo): number | Complejo => (Math.abs(z.im) < 1e-14 * Math.max(1, Math.abs(z.re)) ? z.re : z);

const C = {
  suma: (a: Complejo, b: Complejo): Complejo => ({ re: a.re + b.re, im: a.im + b.im }),
  resta: (a: Complejo, b: Complejo): Complejo => ({ re: a.re - b.re, im: a.im - b.im }),
  por: (a: Complejo, b: Complejo): Complejo => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re }),
  div: (a: Complejo, b: Complejo): Complejo => {
    const d = b.re * b.re + b.im * b.im;
    return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
  },
  modulo: (a: Complejo) => Math.hypot(a.re, a.im),
  exp: (a: Complejo): Complejo => ({ re: Math.exp(a.re) * Math.cos(a.im), im: Math.exp(a.re) * Math.sin(a.im) }),
  ln: (a: Complejo): Complejo => ({ re: Math.log(Math.hypot(a.re, a.im)), im: Math.atan2(a.im, a.re) }),
};
const potC = (a: Complejo, b: Complejo): Complejo => (a.re === 0 && a.im === 0 ? { re: 0, im: 0 } : C.exp(C.por(b, C.ln(a))));

/** una operación de dos valores: elemento por elemento con listas, con complejos si alguno lo es */
function binaria(a: ValorCalculo, b: ValorCalculo, real: (x: number, y: number) => number, compleja?: (x: Complejo, y: Complejo) => Complejo): ValorCalculo {
  if (esL(a) || esL(b)) {
    if (esC(a) || esC(b)) return NaN;
    const n = esL(a) ? a.length : (b as number[]).length;
    if (esL(a) && esL(b) && a.length !== b.length) return NaN;
    return Array.from({ length: n }, (_, i) => real(esL(a) ? a[i] : a, esL(b) ? b[i] : (b as number)));
  }
  if (esC(a) || esC(b)) return compleja ? simple(compleja(c(a), c(b))) : NaN;
  return real(a, b);
}
function unaria(a: ValorCalculo, real: (x: number) => number, compleja?: (x: Complejo) => number | Complejo): ValorCalculo {
  if (esL(a)) return a.map(real);
  if (esC(a)) return compleja ? (typeof compleja(a) === 'number' ? (compleja(a) as number) : simple(compleja(a) as Complejo)) : NaN;
  return real(a);
}

const FUNCIONES: Record<string, { real: (x: number) => number; compleja?: (x: Complejo) => number | Complejo }> = {
  sen: { real: Math.sin }, sin: { real: Math.sin }, cos: { real: Math.cos }, tg: { real: Math.tan }, tan: { real: Math.tan },
  ln: { real: Math.log, compleja: C.ln }, log: { real: Math.log10 }, exp: { real: Math.exp, compleja: C.exp },
  senh: { real: Math.sinh }, cosh: { real: Math.cosh }, tgh: { real: Math.tanh },
  arcsen: { real: Math.asin }, arccos: { real: Math.acos }, arctg: { real: Math.atan },
};

/** los números de los argumentos (una lista cuenta con todos sus elementos) */
const numerosDe = (xs: ValorCalculo[]): number[] => xs.flatMap((x) => (esL(x) ? x : esC(x) ? [NaN] : [x]));
const FUNCIONES_N: Record<string, (xs: ValorCalculo[]) => ValorCalculo> = {
  máx: (xs) => Math.max(...numerosDe(xs)), max: (xs) => Math.max(...numerosDe(xs)),
  mín: (xs) => Math.min(...numerosDe(xs)), min: (xs) => Math.min(...numerosDe(xs)),
  prom: (xs) => { const n = numerosDe(xs); return n.reduce((a, b) => a + b, 0) / n.length; },
  redondear: ([x, d = 0]) => unaria(x, (y) => Math.round(y * 10 ** (d as number)) / 10 ** (d as number)),
  'redondear↑': ([x, d = 0]) => unaria(x, (y) => Math.sign(y) * Math.ceil(Math.abs(y) * 10 ** (d as number)) / 10 ** (d as number)),
  'redondear↓': ([x, d = 0]) => unaria(x, (y) => Math.sign(y) * Math.floor(Math.abs(y) * 10 ** (d as number)) / 10 ** (d as number)),
  ent: ([x]) => unaria(x, Math.floor), trunc: ([x]) => unaria(x, Math.trunc), piso: ([x]) => unaria(x, Math.floor), techo: ([x]) => unaria(x, Math.ceil),
  sg: ([x]) => unaria(x, Math.sign),
};

const real = (x: ValorCalculo): number => (typeof x === 'number' ? x : NaN);
const COMPARAR: Record<string, (a: number, b: number) => boolean> = {
  '<': (a, b) => a < b, '>': (a, b) => a > b, '≤': (a, b) => a <= b + 1e-12 * Math.max(1, Math.abs(b)), '≥': (a, b) => a >= b - 1e-12 * Math.max(1, Math.abs(b)),
  '=': (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), '≠': (a, b) => Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(b)),
};

/** El valor de una expresión con números, complejos o listas. `i` (la unidad imaginaria) es Expr 'const' con s = 'i'. */
export function valorGeneral(e: Expr, vals: Record<string, ValorCalculo>): ValorCalculo {
  const r = (y: Expr) => valorGeneral(y, vals);
  switch (e.k) {
    case 'num': return e.v;
    case 'const': return e.s === 'i' ? { re: 0, im: 1 } : e.v;
    case 'var': return vals[e.clave] ?? NaN;
    case 'sum': return e.o === '+' ? binaria(r(e.a), r(e.b), (x, y) => x + y, C.suma) : binaria(r(e.a), r(e.b), (x, y) => x - y, C.resta);
    case 'mul': return binaria(r(e.a), r(e.b), (x, y) => x * y, C.por);
    case 'div': return binaria(r(e.a), r(e.b), (x, y) => x / y, C.div);
    case 'pot': return binaria(r(e.a), r(e.b), (x, y) => x ** y, potC);
    case 'neg': return unaria(r(e.a), (x) => -x, (z) => ({ re: -z.re, im: -z.im }));
    case 'raiz': {
      const i = e.i ? real(r(e.i)) : 2;
      return unaria(r(e.a), (x) => (i === 2 ? Math.sqrt(x) : x ** (1 / i)), (z) => potC(z, { re: 1 / i, im: 0 }));
    }
    case 'par': return e.abs ? unaria(r(e.a), Math.abs, C.modulo) : r(e.a);
    case 'fn': {
      const f = FUNCIONES[e.f];
      return f ? unaria(r(e.a), f.real, f.compleja) : NaN;
    }
    case 'mod': return binaria(r(e.a), r(e.b), (x, y) => x - y * Math.floor(x / y));
    case 'fnN': {
      const f = FUNCIONES_N[e.f];
      return f ? f(e.args.map(r)) : NaN;
    }
    case 'si': {
      for (const x of e.ramas) if (!x.cond || COMPARAR[x.cond.rel](real(r(x.cond.a)), real(r(x.cond.b)))) return r(x.v);
      return NaN;
    }
  }
}

/** Si un valor es un número que se puede mostrar (no NaN), un complejo o una lista. */
export const esValorUtil = (x: ValorCalculo): boolean => (typeof x === 'number' ? Number.isFinite(x) : esC(x) ? Number.isFinite(x.re) && Number.isFinite(x.im) : x.every(Number.isFinite));

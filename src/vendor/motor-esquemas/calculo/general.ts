// Cálculo con complejos, listas y matrices: el mismo árbol de cálculo (Expr) que el proceso paso a paso,
// pero con valores que pueden ser un número, un complejo (a + bi), una lista de números, una matriz, un
// texto o VERDADERO/FALSO.
// - Con complejos: suma, resta, producto, división, potencia, raíz, exp, ln, módulo |z|.
// - Con listas: cada operación va elemento por elemento (una lista con un número, a cada elemento), y
//   máx, mín, promedio y redondear con una lista dan un número.
// - Con matrices (una lista de filas): suma y resta entre dos del mismo tamaño, por un número, y el
//   producto de matrices (también por una lista, que es una columna).
// - Con fracciones (que da la app: 1/3 es { num: 1, den: 3 }): suma, resta, producto, división, potencia de
//   exponente entero, |x| y comparaciones, exactas entre fracciones y enteros; con un decimal o en otra
//   función, la fracción entra como número.
// - Una lista (o una tabla) puede tener complejos, fracciones y textos: cada cuenta va elemento por elemento
//   y con las reglas de cada uno (con fracciones, exacta).
// - Un texto solo se compara (=, ≠); VERDADERO y FALSO valen 1 y 0 en una cuenta, como en una hoja.
// El proceso paso a paso sigue siendo solo con números reales (calculo/pasos.ts); esto da el resultado.

import type { Expr } from './pasos';
import { esFraccion, numeroDeFraccion, type Complejo, type Fraccion, type Lista, type Tabla } from '../tarjeta/valores';

export type ValorCalculo = number | Complejo | number[] | number[][] | Lista | Tabla | string | boolean | Fraccion;
/** lo que entra en una cuenta: VERDADERO/FALSO ya son 1/0, y un texto no es un número */
type Cuenta = number | Complejo | number[] | number[][];

const esC = (x: ValorCalculo): x is Complejo => typeof x === 'object' && !Array.isArray(x) && !esFraccion(x);
const esM = (x: ValorCalculo): x is number[][] => Array.isArray(x) && Array.isArray(x[0]);
const esL = (x: ValorCalculo): x is number[] => Array.isArray(x) && !Array.isArray(x[0]);
/** una lista o una tabla con algo que no es un número */
const esMixta = (x: ValorCalculo): x is Lista | Tabla => Array.isArray(x) && (x as unknown[]).some((y) => (Array.isArray(y) ? y.some((z) => typeof z !== 'number') : typeof y !== 'number'));
const deCuenta = (x: ValorCalculo): Cuenta => (typeof x === 'boolean' ? Number(x) : typeof x === 'string' || esMixta(x) ? NaN : esFraccion(x) ? numeroDeFraccion(x) : (x as Cuenta));
type Operacion = (...xs: ValorCalculo[]) => ValorCalculo;
/** una cuenta que, si alguna lista tiene complejos, fracciones o textos, va elemento por elemento con la regla de cada uno */
const conListas = (f: Operacion): Operacion => (...xs) => {
  if (!xs.some(esMixta)) return f(...xs);
  const listas = xs.filter((x): x is Lista => Array.isArray(x));
  if (listas.some((x) => x.length !== listas[0].length)) return NaN;
  return listas[0].map((_, i) => conListas(f)(...xs.map((x) => (Array.isArray(x) ? (x[i] as ValorCalculo) : x)))) as Lista;
};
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

// ---------------------------------------------------------------- fracciones exactas
type Q = [bigint, bigint];
/** lo que puede ir en una cuenta exacta: una fracción o un entero */
function exacto(x: ValorCalculo): Q | null {
  if (typeof x === 'boolean') return [x ? 1n : 0n, 1n];
  if (typeof x === 'number') return Number.isSafeInteger(x) ? [BigInt(x), 1n] : null;
  if (!esFraccion(x)) return null;
  try {
    const [n, d] = [BigInt(x.num), BigInt(x.den)];
    return d === 0n ? null : d < 0n ? [-n, -d] : [n, d];
  } catch {
    return null; // (un numerador con decimales, por ejemplo)
  }
}
const absB = (x: bigint) => (x < 0n ? -x : x);
/** la fracción simplificada; con denominador 1, un número si entra exacto */
function deQ([n, d]: Q): number | Fraccion {
  if (d === 0n) return NaN;
  let [a, b] = [absB(n), absB(d)];
  while (b) [a, b] = [b, a % b];
  const signo = d < 0n ? -1n : 1n;
  const [p, q] = [(signo * n) / (a || 1n), (signo * d) / (a || 1n)];
  const corto = (x: bigint) => (absB(x) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(x) : String(x));
  return q === 1n && typeof corto(p) === 'number' ? (corto(p) as number) : { num: corto(p), den: corto(q) };
}
/** la cuenta exacta, si alguno es una fracción y los dos son exactos; si no, undefined */
function exacta(a: ValorCalculo, b: ValorCalculo, f: (x: Q, y: Q) => Q | null): number | Fraccion | undefined {
  if (!esFraccion(a) && !esFraccion(b)) return undefined;
  const [x, y] = [exacto(a), exacto(b)];
  const r = x && y && f(x, y);
  return r ? deQ(r) : undefined;
}
const Q = {
  suma: ([a, b]: Q, [c, d]: Q): Q => [a * d + c * b, b * d],
  resta: ([a, b]: Q, [c, d]: Q): Q => [a * d - c * b, b * d],
  por: ([a, b]: Q, [c, d]: Q): Q => [a * c, b * d],
  div: ([a, b]: Q, [c, d]: Q): Q => [a * d, b * c],
  // (un exponente enorme daría un número de miles de cifras: ese va con decimales)
  pot: ([a, b]: Q, [c, d]: Q): Q | null => (d !== 1n || absB(c) > 200n ? null : c >= 0n ? [a ** c, b ** c] : [b ** -c, a ** -c]),
};

/** una operación de dos valores: elemento por elemento con listas, con complejos si alguno lo es */
function binaria(a0: ValorCalculo, b0: ValorCalculo, real: (x: number, y: number) => number, compleja?: (x: Complejo, y: Complejo) => Complejo): ValorCalculo {
  const [a, b] = [deCuenta(a0), deCuenta(b0)];
  if (esM(a) || esM(b)) {
    // una matriz con un número va elemento por elemento; con otra del mismo tamaño, también
    if (typeof b === 'number') return (a as number[][]).map((f) => f.map((x) => real(x, b)));
    if (typeof a === 'number') return (b as number[][]).map((f) => f.map((y) => real(a, y)));
    if (!esM(a) || !esM(b) || a.length !== b.length || a.some((f, i) => f.length !== b[i].length)) return NaN;
    return a.map((f, i) => f.map((x, j) => real(x, b[i][j])));
  }
  if (esL(a) || esL(b)) {
    if (esC(a) || esC(b)) return NaN;
    const n = esL(a) ? a.length : (b as number[]).length;
    if (esL(a) && esL(b) && a.length !== b.length) return NaN;
    return Array.from({ length: n }, (_, i) => real(esL(a) ? a[i] : a, esL(b) ? b[i] : (b as number)));
  }
  if (esC(a) || esC(b)) return compleja ? simple(compleja(c(a), c(b))) : NaN;
  return real(a, b);
}
/** el producto con una matriz: por un número, por otra matriz o por una lista (una columna, y da una lista) */
function porMatriz(a0: ValorCalculo, b0: ValorCalculo): ValorCalculo {
  const [a, b] = [deCuenta(a0), deCuenta(b0)];
  if (typeof a === 'number' || typeof b === 'number') return binaria(a, b, (x, y) => x * y);
  if (!esM(a) || esC(b) || !b.length || a.some((f) => f.length !== b.length)) return NaN;
  const punto = (f: number[], col: number[]) => f.reduce((s, x, k) => s + x * col[k], 0);
  return esM(b) ? a.map((f) => b[0].map((_, j) => punto(f, b.map((g) => g[j])))) : a.map((f) => punto(f, b));
}
function unaria(a0: ValorCalculo, real: (x: number) => number, compleja?: (x: Complejo) => number | Complejo): ValorCalculo {
  const a = deCuenta(a0);
  if (esM(a)) return a.map((f) => f.map(real));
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
const numerosDe = (xs: ValorCalculo[]): number[] => xs.flatMap((x0): number[] => {
  if (esMixta(x0)) return numerosDe(x0.flat() as ValorCalculo[]);
  const x = deCuenta(x0);
  return esM(x) ? x.flat() : esL(x) ? x : esC(x) ? [NaN] : [x];
});
/** el mayor (o el menor), sin repartirlos como argumentos: un historial puede tener un millón de valores */
const extremo = (xs: ValorCalculo[], f: (a: number, b: number) => number, vacio: number) => numerosDe(xs).reduce((a, b) => f(a, b), vacio);
const FUNCIONES_N: Record<string, (xs: ValorCalculo[]) => ValorCalculo> = {
  máx: (xs) => extremo(xs, Math.max, -Infinity), max: (xs) => extremo(xs, Math.max, -Infinity),
  mín: (xs) => extremo(xs, Math.min, Infinity), min: (xs) => extremo(xs, Math.min, Infinity),
  prom: (xs) => { const n = numerosDe(xs); return n.reduce((a, b) => a + b, 0) / n.length; },
  redondear: ([x, d = 0]) => unaria(x, (y) => Math.round(y * 10 ** (d as number)) / 10 ** (d as number)),
  'redondear↑': ([x, d = 0]) => unaria(x, (y) => Math.sign(y) * Math.ceil(Math.abs(y) * 10 ** (d as number)) / 10 ** (d as number)),
  'redondear↓': ([x, d = 0]) => unaria(x, (y) => Math.sign(y) * Math.floor(Math.abs(y) * 10 ** (d as number)) / 10 ** (d as number)),
  ent: ([x]) => unaria(x, Math.floor), trunc: ([x]) => unaria(x, Math.trunc), piso: ([x]) => unaria(x, Math.floor), techo: ([x]) => unaria(x, Math.ceil),
  sg: ([x]) => unaria(x, Math.sign),
};

const real = (x0: ValorCalculo): number => {
  const x = deCuenta(x0);
  return typeof x === 'number' ? x : NaN;
};
const COMPARAR: Record<string, (a: number, b: number) => boolean> = {
  '<': (a, b) => a < b, '>': (a, b) => a > b, '≤': (a, b) => a <= b + 1e-12 * Math.max(1, Math.abs(b)), '≥': (a, b) => a >= b - 1e-12 * Math.max(1, Math.abs(b)),
  '=': (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), '≠': (a, b) => Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(b)),
};

/**
 * Cuánto cambió un valor: la diferencia de dos números, el módulo de la de dos complejos, la mayor de sus
 * elementos en una lista o una matriz; dos textos, 0 si son iguales e infinito si no. Infinito también si no
 * se pueden comparar (dos listas de distinto largo).
 */
export function distancia(a0: ValorCalculo, b0: ValorCalculo): number {
  if (typeof a0 === 'string' || typeof b0 === 'string') return a0 === b0 ? 0 : Infinity;
  const [a, b] = [esMixta(a0) ? a0 : deCuenta(a0), esMixta(b0) ? b0 : deCuenta(b0)];
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return Infinity;
    return (a as ValorCalculo[]).reduce<number>((m, x, i) => Math.max(m, distancia(x, b[i] as ValorCalculo)), 0);
  }
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b);
  return C.modulo(C.resta(c(a), c(b)));
}

/** Una comparación: dos textos, por igual o distinto (sin mirar mayúsculas, como una hoja); lo demás, como números. */
export function comparar(rel: string, a: ValorCalculo, b: ValorCalculo): boolean {
  if (typeof a === 'string' || typeof b === 'string') {
    const iguales = typeof a === 'string' && typeof b === 'string' && a.toLowerCase() === b.toLowerCase();
    return rel === '=' ? iguales : rel === '≠' && !iguales;
  }
  // dos fracciones (o una con un entero), exacto; complejos, listas y matrices, solo por igual o distinto
  if (esFraccion(a) || esFraccion(b)) {
    const [x, y] = [exacto(a), exacto(b)];
    if (x && y) {
      const d = x[0] * y[1] - y[0] * x[1];
      return rel === '=' ? d === 0n : rel === '≠' ? d !== 0n : rel === '<' ? d < 0n : rel === '>' ? d > 0n : rel === '≤' ? d <= 0n : d >= 0n;
    }
  }
  if ((typeof a === 'object' && !esFraccion(a)) || (typeof b === 'object' && !esFraccion(b))) {
    const iguales = distancia(a, b) <= 1e-9;
    return rel === '=' ? iguales : rel === '≠' && !iguales;
  }
  return COMPARAR[rel](real(a), real(b));
}

/** El valor de una expresión con números, complejos, listas, matrices, textos o VERDADERO/FALSO. `i` (la unidad imaginaria) es Expr 'const' con s = 'i'. */
export function valorGeneral(e: Expr, vals: Record<string, ValorCalculo>): ValorCalculo {
  const r = (y: Expr) => valorGeneral(y, vals);
  /** la cuenta con dos valores (o con uno), elemento por elemento si hace falta */
  const con = (f: (a: ValorCalculo, b: ValorCalculo) => ValorCalculo, a: ValorCalculo, b: ValorCalculo = 0) => conListas(f as Operacion)(a, b);
  switch (e.k) {
    case 'num': return e.v;
    case 'const': return e.s === 'i' ? { re: 0, im: 1 } : e.v;
    case 'var': return vals[e.clave] ?? NaN;
    case 'sum': {
      if (e.o === '+') return con((a, b) => exacta(a, b, Q.suma) ?? binaria(a, b, (x, y) => x + y, C.suma), r(e.a), r(e.b));
      return con((a, b) => exacta(a, b, Q.resta) ?? binaria(a, b, (x, y) => x - y, C.resta), r(e.a), r(e.b));
    }
    case 'mul': {
      return con((a, b) => exacta(a, b, Q.por) ?? (esM(a) || esM(b) ? porMatriz(a, b) : binaria(a, b, (x, y) => x * y, C.por)), r(e.a), r(e.b));
    }
    case 'div': {
      return con((a, b) => exacta(a, b, Q.div) ?? (esM(b) ? NaN : binaria(a, b, (x, y) => x / y, C.div)), r(e.a), r(e.b));
    }
    case 'pot': {
      // (la potencia de una matriz no es la de sus elementos: que la calcule la app)
      return con((a, b) => exacta(a, b, Q.pot) ?? (esM(a) || esM(b) ? NaN : binaria(a, b, (x, y) => x ** y, potC)), r(e.a), r(e.b));
    }
    case 'neg': return con((a) => exacta(0, a, Q.resta) ?? unaria(a, (x) => -x, (z) => ({ re: -z.re, im: -z.im })), r(e.a));
    case 'raiz': {
      const i = e.i ? real(r(e.i)) : 2;
      return con((a) => unaria(a, (x) => (i === 2 ? Math.sqrt(x) : x ** (1 / i)), (z) => potC(z, { re: 1 / i, im: 0 })), r(e.a));
    }
    case 'par': {
      const a = r(e.a);
      return e.abs ? con((x) => exacta(x, 1, ([n, d]) => [absB(n), d]) ?? unaria(x, Math.abs, C.modulo), a) : a;
    }
    case 'fn': {
      const f = FUNCIONES[e.f];
      return f ? con((a) => unaria(a, f.real, f.compleja), r(e.a)) : NaN;
    }
    case 'mod': return con((a, b) => binaria(a, b, (x, y) => x - y * Math.floor(x / y)), r(e.a), r(e.b));
    case 'fnN': {
      const f = FUNCIONES_N[e.f];
      return f ? f(e.args.map(r)) : NaN;
    }
    case 'si': {
      for (const x of e.ramas) if (!x.cond || comparar(x.cond.rel, r(x.cond.a), r(x.cond.b))) return r(x.v);
      return NaN;
    }
  }
}

/** Si un valor se puede mostrar: un número (no NaN), un complejo, una lista, una matriz, un texto, una fracción o VERDADERO/FALSO. */
export function esValorUtil(x: ValorCalculo): boolean {
  if (typeof x === 'number') return Number.isFinite(x);
  if (typeof x === 'string' || typeof x === 'boolean') return true;
  if (esFraccion(x)) return exacto(x) !== null;
  if (esC(x)) return Number.isFinite(x.re) && Number.isFinite(x.im);
  return (x as (ValorCalculo)[]).every(esValorUtil);
}

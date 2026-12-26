// Proceso de cálculo paso a paso: de la fórmula de una tarjeta al resultado, casi operación por operación.
// 1. la fórmula (lo que está a la derecha del «=»);
// 2. la misma fórmula con cada entrada reemplazada por su valor;
// 3. un paso por nivel: en cada paso se resuelven las operaciones que ya tienen números en todos sus
//    operandos (las más internas), hasta llegar a un número.
// Se trabaja sobre el árbol de presentación ya expandido con las notaciones elegidas. Lo que no es
// aritmética (matrices, sumatorias, casos…) no se resuelve: el proceso muestra la fórmula y la sustitución.

import type { Nodo } from '../notacion/arbol';
import { fila, fn, fr, n, op, par, raiz, rel, sim, sup, txt } from '../notacion/arbol';
import { expandir, type Elecciones } from '../notacion/convenciones';
import { escribirNumero, type FormatoNumero } from '../notacion/numeros';

export type Expr =
  | { k: 'num'; v: number; dato?: boolean }
  | { k: 'var'; clave: string }
  | { k: 'const'; s: string; v: number }
  | { k: 'sum'; o: '+' | '−'; a: Expr; b: Expr }
  | { k: 'mul'; a: Expr; b: Expr }
  | { k: 'div'; a: Expr; b: Expr; frac: boolean }
  | { k: 'pot'; a: Expr; b: Expr }
  | { k: 'neg'; a: Expr }
  | { k: 'raiz'; a: Expr; i?: Expr }
  | { k: 'par'; a: Expr; abs?: boolean }
  | { k: 'fn'; f: string; a: Expr }
  /** resto de la división entera: a mod b */
  | { k: 'mod'; a: Expr; b: Expr }
  /** una función de la hoja con varios argumentos: máx, mín, redondear… */
  | { k: 'fnN'; f: string; args: Expr[] }
  /** por tramos (SI): la primera rama cuya condición se cumple; una sin condición es «si no» */
  | { k: 'si'; ramas: { cond: { a: Expr; rel: string; b: Expr } | null; v: Expr }[] };

export class NoEvaluable extends Error {}

/** Funciones de la hoja con varios argumentos (máx(a; b), redondear(x; 2)…). */
const FUNCIONES_N: Record<string, (xs: number[]) => number> = {
  máx: (xs) => Math.max(...xs), max: (xs) => Math.max(...xs), mín: (xs) => Math.min(...xs), min: (xs) => Math.min(...xs),
  redondear: ([x, d = 0]) => Math.round(x * 10 ** d) / 10 ** d,
  'redondear↑': ([x, d = 0]) => Math.sign(x) * Math.ceil(Math.abs(x) * 10 ** d) / 10 ** d,
  'redondear↓': ([x, d = 0]) => Math.sign(x) * Math.floor(Math.abs(x) * 10 ** d) / 10 ** d,
  ent: ([x]) => Math.floor(x), trunc: ([x]) => Math.trunc(x), piso: ([x]) => Math.floor(x), techo: ([x]) => Math.ceil(x),
  prom: (xs) => xs.reduce((a, b) => a + b, 0) / xs.length, sg: ([x]) => Math.sign(x),
};
const COMPARAR: Record<string, (a: number, b: number) => boolean> = {
  '<': (a, b) => a < b, '>': (a, b) => a > b, '≤': (a, b) => a <= b + 1e-12 * Math.max(1, Math.abs(b)), '≥': (a, b) => a >= b - 1e-12 * Math.max(1, Math.abs(b)),
  '=': (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), '≠': (a, b) => Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(b)),
};
/** el resto como en las hojas de cálculo: con el signo del divisor */
const resto = (a: number, b: number) => a - b * Math.floor(a / b);

const SUPER: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-' };

/** Lee un valor escrito como en las tarjetas: 7,322 · 10 000 · 3,4·10⁶ · −5. Si no es un número, NaN. */
export function aNumero(x: number | string): number {
  if (typeof x === 'number') return x;
  let s = x.trim().replace(/[\u202f\u00a0 ]/g, '').replace('−', '-');
  const pot = /^([-+]?[\d.,]+)[·×x*]10([⁰¹²³⁴⁵⁶⁷⁸⁹⁻]+|\^-?\d+)$/.exec(s);
  if (pot) {
    const k = pot[2].startsWith('^') ? Number(pot[2].slice(1)) : Number([...pot[2]].map((c) => SUPER[c]).join(''));
    return aNumero(pot[1]) * 10 ** k;
  }
  if (/^[-+]?\d{1,3}(\.\d{3})+(,\d+)?$/.test(s)) s = s.replace(/\./g, ''); // 12.345,6
  s = s.replace(',', '.');
  return /^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s) ? Number(s) : NaN;
}

/** Clave para reconocer un símbolo dentro de una fórmula (sin colores). */
export function clave(x: Nodo): string {
  const limpio = (y: unknown): unknown => {
    if (Array.isArray(y)) return y.map(limpio);
    if (!y || typeof y !== 'object') return y;
    const o = y as Record<string, unknown>;
    if (o.t === 'color') return limpio(o.n);
    if (o.t === 'fila' && Array.isArray(o.h) && o.h.length === 1) return limpio(o.h[0]);
    const r: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) if (k !== 'c' && v !== undefined) r[k] = limpio(v);
    return r;
  };
  return JSON.stringify(limpio(x));
}

const FUNCIONES: Record<string, (x: number) => number> = {
  sen: Math.sin, sin: Math.sin, cos: Math.cos, tg: Math.tan, tan: Math.tan, ln: Math.log, log: Math.log10, exp: Math.exp,
  senh: Math.sinh, sinh: Math.sinh, cosh: Math.cosh, tgh: Math.tanh, tanh: Math.tanh, arcsen: Math.asin, arcsin: Math.asin, arccos: Math.acos, arctg: Math.atan, arctan: Math.atan,
};

/** Convierte la presentación (ya expandida) en una expresión aritmética. Los símbolos de `vars` son variables. */
export function aExpr(x: Nodo, vars: Set<string>, secuencias: Nodo[][] = []): Expr {
  const k = clave(x);
  if (vars.has(k)) return { k: 'var', clave: k };
  switch (x.t) {
    case 'num': {
      const v = aNumero(x.v);
      if (!Number.isFinite(v)) throw new NoEvaluable(`número «${x.v}»`);
      return { k: 'num', v };
    }
    case 'letra':
      if (x.s === 'e') return { k: 'const', s: 'e', v: Math.E };
      if (x.s === 'π') return { k: 'const', s: 'π', v: Math.PI };
      // la unidad imaginaria (4i): con números reales no se calcula; con complejos, sí (calculo/general.ts)
      if (x.s === 'i') return { k: 'const', s: 'i', v: NaN };
      throw new NoEvaluable(`no se conoce el valor de «${x.s}»`);
    case 'color': return aExpr(x.n, vars, secuencias);
    case 'frac': return { k: 'div', a: aExpr(x.num, vars, secuencias), b: aExpr(x.den, vars, secuencias), frac: x.forma !== 'linea' };
    case 'raiz': return { k: 'raiz', a: aExpr(x.rad, vars, secuencias), i: x.indice ? aExpr(x.indice, vars, secuencias) : undefined };
    case 'ind':
      if (x.sup && !x.sub && !x.presub && !x.presup) return { k: 'pot', a: aExpr(x.base, vars, secuencias), b: aExpr(x.sup, vars, secuencias) };
      if (x.sup && x.sub && vars.has(clave({ t: 'ind', base: x.base, sub: x.sub }))) return { k: 'pot', a: { k: 'var', clave: clave({ t: 'ind', base: x.base, sub: x.sub }) }, b: aExpr(x.sup, vars, secuencias) };
      throw new NoEvaluable('un índice que no es una potencia');
    case 'delim':
      if ((x.a === '(' && x.c === ')') || (x.a === '[' && x.c === ']')) return { k: 'par', a: aExpr(x.cuerpo, vars, secuencias) };
      if (x.a === '|' && x.c === '|') return { k: 'par', a: aExpr(x.cuerpo, vars, secuencias), abs: true };
      throw new NoEvaluable('delimitadores');
    case 'fila': return deFila(x.h, vars, secuencias);
    case 'casos': {
      // cada rama: su valor y su condición («si a ≤ b»); sin comparación, es la rama «si no»
      const ramas = x.filas.map(([valorRama, cond]) => {
        const v = aExpr(valorRama, vars, secuencias);
        if (!cond) return { cond: null, v };
        const piezas = (cond.t === 'fila' ? cond.h : [cond]).filter((y) => y.t !== 'txt' && y.t !== 'esp');
        const plano = piezas.length === 1 && piezas[0].t === 'fila' ? piezas[0].h : piezas;
        const k = plano.findIndex((y) => y.t === 'rel' && y.s in COMPARAR);
        if (k < 0) {
          if (plano.length === 0) return { cond: null, v };
          throw new NoEvaluable('una condición que no es una comparación');
        }
        return { cond: { a: aExpr(fila(...plano.slice(0, k)), vars, secuencias), rel: (plano[k] as { s: string }).s, b: aExpr(fila(...plano.slice(k + 1)), vars, secuencias) }, v };
      });
      return { k: 'si', ramas };
    }
    default: throw new NoEvaluable(`«${x.t}»`);
  }
}

/** Una fila de piezas: operadores con su precedencia, menos unario, funciones y producto implícito. */
function deFila(h0: Nodo[], vars: Set<string>, secuencias: Nodo[][]): Expr {
  // primero, las variables escritas con varias piezas seguidas (ΣJ)
  const h: (Nodo | Expr)[] = [];
  const piezas = h0.filter((y) => y.t !== 'esp');
  for (let i = 0; i < piezas.length; i++) {
    const s = secuencias.find((q) => q.length > 1 && q.every((p, j) => piezas[i + j] && clave(p) === clave(piezas[i + j])));
    if (s) {
      h.push({ k: 'var', clave: clave({ t: 'fila', h: s }) });
      i += s.length - 1;
    } else h.push(piezas[i]);
  }
  let i = 0;
  const esNodo = (y: Nodo | Expr): y is Nodo => 't' in y;
  const ver = () => h[i];
  const esOp = (y: Nodo | Expr | undefined, ...s: string[]) => !!y && esNodo(y) && y.t === 'op' && s.includes(y.s);
  const atomo = (): Expr => {
    const y = h[i++];
    if (!y) throw new NoEvaluable('fórmula incompleta');
    if (!esNodo(y)) return y;
    if (y.t === 'fn') {
      // una función de la hoja con sus argumentos entre paréntesis, separados por «;» o «,»
      if (FUNCIONES_N[y.s]) {
        const p = h[i++];
        if (!p || !esNodo(p) || p.t !== 'delim') throw new NoEvaluable(`«${y.s}» sin sus argumentos`);
        const cuerpo = p.cuerpo.t === 'fila' ? p.cuerpo.h : [p.cuerpo];
        const args: Nodo[][] = [[]];
        for (const z of cuerpo) {
          if (z.t === 'sim' && (z.s === ';' || z.s === ',')) args.push([]);
          else args[args.length - 1].push(z);
        }
        return { k: 'fnN', f: y.s, args: args.map((a) => aExpr(fila(...a), vars, secuencias)) };
      }
      const f = FUNCIONES[y.s];
      if (!f) throw new NoEvaluable(`función «${y.s}»`);
      return { k: 'fn', f: y.s, a: factor() };
    }
    if (y.t === 'op' || y.t === 'rel') throw new NoEvaluable(`«${y.s}» fuera de lugar`);
    // un logaritmo con su base: log₂(x) = log(x)/log(2)
    if (y.t === 'ind' && y.base.t === 'fn' && y.base.s === 'log' && y.sub && !y.sup) {
      const base = aExpr(y.sub, vars, secuencias);
      return { k: 'div', a: { k: 'fn', f: 'log', a: factor() }, b: { k: 'fn', f: 'log', a: { k: 'par', a: base } }, frac: true };
    }
    return aExpr(y, vars, secuencias);
  };
  const factor = (): Expr => (esOp(ver(), '−', '-') ? (i++, { k: 'neg', a: factor() }) : atomo());
  const termino = (): Expr => {
    let a = factor();
    for (;;) {
      const y = ver();
      if (esOp(y, '·', '×', '⋅', '*')) {
        i++;
        a = { k: 'mul', a, b: factor() };
      } else if (esOp(y, '/', '÷')) {
        i++;
        a = { k: 'div', a, b: factor(), frac: false };
      } else if (esOp(y, 'mod')) {
        i++;
        a = { k: 'mod', a, b: factor() };
      } else if (y && (!esNodo(y) || (y.t !== 'op' && y.t !== 'rel'))) a = { k: 'mul', a, b: factor() }; // producto implícito
      else return a;
    }
  };
  let a = termino();
  while (i < h.length) {
    const y = ver();
    if (esOp(y, '+')) {
      i++;
      a = { k: 'sum', o: '+', a, b: termino() };
    } else if (esOp(y, '−', '-')) {
      i++;
      a = { k: 'sum', o: '−', a, b: termino() };
    } else throw new NoEvaluable('una pieza que no es aritmética');
  }
  return a;
}

export function valor(e: Expr, vals: Record<string, number>): number {
  switch (e.k) {
    case 'num': return e.v;
    case 'const': return e.v;
    case 'var': return vals[e.clave];
    case 'sum': return e.o === '+' ? valor(e.a, vals) + valor(e.b, vals) : valor(e.a, vals) - valor(e.b, vals);
    case 'mul': return valor(e.a, vals) * valor(e.b, vals);
    case 'div': return valor(e.a, vals) / valor(e.b, vals);
    case 'pot': return valor(e.a, vals) ** valor(e.b, vals);
    case 'neg': return -valor(e.a, vals);
    case 'raiz': return e.i ? valor(e.a, vals) ** (1 / valor(e.i, vals)) : Math.sqrt(valor(e.a, vals));
    case 'par': return e.abs ? Math.abs(valor(e.a, vals)) : valor(e.a, vals);
    case 'fn': return FUNCIONES[e.f](valor(e.a, vals));
    case 'mod': return resto(valor(e.a, vals), valor(e.b, vals));
    case 'fnN': return FUNCIONES_N[e.f](e.args.map((x) => valor(x, vals)));
    case 'si': {
      for (const r of e.ramas) if (!r.cond || COMPARAR[r.cond.rel](valor(r.cond.a, vals), valor(r.cond.b, vals))) return valor(r.v, vals);
      return NaN;
    }
  }
}

/** Reemplaza cada variable por su valor (y las constantes e, π por el suyo). */
export function sustituir(e: Expr, vals: Record<string, number>): Expr {
  switch (e.k) {
    case 'var': return { k: 'num', v: vals[e.clave], dato: true };
    case 'num': case 'const': return e;
    case 'sum': return { ...e, a: sustituir(e.a, vals), b: sustituir(e.b, vals) };
    case 'mul': case 'div': case 'pot': return { ...e, a: sustituir(e.a, vals), b: sustituir(e.b, vals) };
    case 'neg': case 'par': case 'fn': return { ...e, a: sustituir(e.a, vals) };
    case 'raiz': return { ...e, a: sustituir(e.a, vals), i: e.i ? sustituir(e.i, vals) : undefined };
    case 'mod': return { ...e, a: sustituir(e.a, vals), b: sustituir(e.b, vals) };
    case 'fnN': return { ...e, args: e.args.map((x) => sustituir(x, vals)) };
    case 'si': return { ...e, ramas: e.ramas.map((r) => ({ cond: r.cond && { ...r.cond, a: sustituir(r.cond.a, vals), b: sustituir(r.cond.b, vals) }, v: sustituir(r.v, vals) })) };
  }
}

const esNum = (e: Expr) => e.k === 'num' || e.k === 'const';
const hijos = (e: Expr): Expr[] =>
  e.k === 'fnN' ? e.args : e.k === 'si' ? e.ramas.flatMap((r) => [...(r.cond ? [r.cond.a, r.cond.b] : []), r.v]) : 'a' in e ? ['b' in e ? [e.a, e.b] : [e.a], 'i' in e && e.i ? [e.i] : []].flat() : [];

/**
 * Un paso: se resuelven las operaciones cuyos operandos ya son todos números; un paréntesis que
 * encierra un número se quita en el mismo paso.
 */
export function reducir(e: Expr): Expr {
  if (esNum(e)) return e;
  if (e.k === 'par' && esNum(e.a)) return { k: 'num', v: valor(e, {}) };
  if (hijos(e).every(esNum)) return { k: 'num', v: valor(e, {}) };
  switch (e.k) {
    case 'sum': case 'mul': case 'div': case 'pot': return { ...e, a: reducir(e.a), b: reducir(e.b) };
    case 'par': {
      // un paréntesis que queda con un número adentro se quita en el mismo paso
      const a = reducir(e.a);
      return esNum(a) ? { k: 'num', v: e.abs ? Math.abs(valor(a, {})) : valor(a, {}) } : { ...e, a };
    }
    case 'neg': case 'fn': return { ...e, a: reducir(e.a) };
    case 'raiz': return { ...e, a: reducir(e.a), i: e.i ? reducir(e.i) : undefined };
    case 'mod': return { ...e, a: reducir(e.a), b: reducir(e.b) };
    case 'fnN': return { ...e, args: e.args.map(reducir) };
    case 'si': {
      // por tramos: primero se resuelven las condiciones; con ellas resueltas, queda la rama que vale
      const conds = e.ramas.map((r) => r.cond && { ...r.cond, a: reducir(r.cond.a), b: reducir(r.cond.b) });
      if (conds.every((c) => !c || (esNum(c.a) && esNum(c.b)))) {
        const k = e.ramas.findIndex((r, j) => !conds[j] || COMPARAR[r.cond!.rel](valor(conds[j]!.a, {}), valor(conds[j]!.b, {})));
        return k >= 0 ? e.ramas[k].v : { k: 'num', v: NaN };
      }
      return { ...e, ramas: e.ramas.map((r, j) => ({ cond: conds[j], v: r.v })) };
    }
    default: return e;
  }
}

// ---------------------------------------------------------------- de vuelta a la presentación

/** Número para leer en un paso: 4 cifras significativas, o mantisa·10ᵏ si es muy grande o muy chico. */
export function numeroPaso(x: number, f: FormatoNumero, cifras = 4): Nodo {
  if (!Number.isFinite(x)) return n('—');
  const a = Math.abs(x);
  if (a !== 0 && (a >= 1e6 || a < 1e-3)) {
    const k = Math.floor(Math.log10(a));
    const m = Number((x / 10 ** k).toPrecision(cifras));
    return fila(n(escribirNumero(m, f)), op('·'), sup(n(10), n(k < 0 ? `−${-k}` : String(k))));
  }
  const s = Number(x.toPrecision(cifras));
  const dec = Math.max(0, cifras - 1 - Math.floor(Math.log10(a || 1)));
  const txt = escribirNumero(s, f, Math.min(dec, (String(s).split('.')[1] ?? '').length));
  return n(txt);
}

const compuesto = (e: Expr) => e.k === 'sum' || e.k === 'neg' || (e.k === 'num' && (e.v < 0 || Math.abs(e.v) >= 1e6 || (e.v !== 0 && Math.abs(e.v) < 1e-3)));

export function aNodo(e: Expr, f: FormatoNumero, nodos: Record<string, Nodo> = {}): Nodo {
  const r = (y: Expr) => aNodo(y, f, nodos);
  const entre = (y: Expr, cond: boolean) => (cond ? par(r(y)) : r(y));
  switch (e.k) {
    // los datos se escriben con sus cifras (hasta 8); los resultados intermedios, con 4
    case 'num': return numeroPaso(e.v, f, e.dato ? 8 : 4);
    case 'const': return { t: 'letra', s: e.s };
    case 'var': return nodos[e.clave] ?? n('?');
    case 'sum': return fila(r(e.a), op(e.o), entre(e.b, e.b.k === 'sum' || (e.b.k === 'num' && e.b.v < 0)));
    case 'mul': return fila(entre(e.a, e.a.k === 'sum'), op('·'), entre(e.b, e.b.k === 'sum' || e.b.k === 'neg' || (e.b.k === 'num' && e.b.v < 0)));
    case 'div': return e.frac ? fr(r(e.a), r(e.b)) : fila(entre(e.a, e.a.k === 'sum'), op('/'), entre(e.b, e.b.k !== 'num' && e.b.k !== 'var' && e.b.k !== 'par'));
    case 'pot': return sup(entre(e.a, compuesto(e.a) || e.a.k === 'mul' || e.a.k === 'div' || e.a.k === 'pot'), r(e.b));
    case 'neg': return fila(op('−'), entre(e.a, e.a.k === 'sum'));
    case 'raiz': return raiz(r(e.a), e.i ? r(e.i) : undefined);
    case 'par': return e.abs ? { t: 'delim', a: '|', c: '|', cuerpo: r(e.a) } : par(r(e.a));
    case 'fn': return fila(fn(e.f), par(r(e.a)));
    case 'mod': return fila(entre(e.a, e.a.k === 'sum'), op('mod'), entre(e.b, e.b.k === 'sum'));
    case 'fnN': return fila(fn(e.f), par(fila(...e.args.flatMap((x, j) => (j ? [sim(';'), r(x)] : [r(x)])))));
    case 'si': return { t: 'casos', filas: e.ramas.map((x) => [r(x.v), x.cond ? fila(txt('si'), r(x.cond.a), rel(x.cond.rel), r(x.cond.b)) : txt('si no')] as [Nodo, Nodo]) };
  }
}

// ---------------------------------------------------------------- el proceso de una fórmula

export interface Proceso {
  /** lo que va a la izquierda del «=» (el símbolo del resultado) */
  izquierda: Nodo | null;
  /** fórmula, sustitución y cada paso, hasta el resultado */
  lineas: Nodo[];
  resultado: number | null;
  /** por qué no se llegó al resultado, si no se llegó */
  motivo?: string;
}

/**
 * Proceso de cálculo de una ecuación «símbolo = fórmula».
 * `entradas`: el símbolo de cada entrada y su valor (NaN si no es un número).
 */
export function proceso(ecuacion: Nodo, entradas: { simbolo: Nodo; valor: number }[], elecciones: Elecciones, formato: FormatoNumero, maxPasos = 12): Proceso {
  const ec = expandir(ecuacion, elecciones);
  const h = ec.t === 'fila' ? ec.h : [ec];
  const igual = h.findIndex((y) => y.t === 'rel' && y.s === '=');
  const izquierda = igual > 0 ? fila(...h.slice(0, igual)) : null;
  const resto = h.slice(igual + 1);
  const otraRel = resto.findIndex((y) => y.t === 'rel');
  const derecha = fila(...(otraRel >= 0 ? resto.slice(0, otraRel) : resto));
  const lineas: Nodo[] = [derecha];
  const vars = new Set<string>();
  const vals: Record<string, number> = {};
  const nodos: Record<string, Nodo> = {};
  const secuencias: Nodo[][] = [];
  for (const e of entradas) {
    const s = expandir(e.simbolo, elecciones);
    const k = clave(s);
    vars.add(k);
    vals[k] = e.valor;
    nodos[k] = s;
    if (s.t === 'fila' && s.h.length > 1) secuencias.push(s.h);
  }
  let ex: Expr;
  try {
    ex = aExpr(derecha, vars, secuencias);
  } catch (err) {
    return { izquierda, lineas, resultado: null, motivo: err instanceof NoEvaluable ? `no se resuelve paso a paso: ${err.message}` : 'no se pudo leer la fórmula' };
  }
  const faltan = entradas.filter((e) => !Number.isFinite(e.valor));
  if (faltan.length) return { izquierda, lineas, resultado: null, motivo: 'alguna entrada no tiene un valor numérico' };
  let paso = sustituir(ex, vals);
  lineas.push(aNodo(paso, formato));
  for (let k = 0; k < maxPasos && !esNum(paso); k++) {
    paso = reducir(paso);
    lineas.push(aNodo(paso, formato));
  }
  const resultado = esNum(paso) ? valor(paso, {}) : null;
  return { izquierda, lineas, resultado };
}

// ---------------------------------------------------------------- casos (SI): qué rama vale

const COMPARA: Record<string, (a: number, b: number) => boolean> = {
  '<': (a, b) => a < b, '≤': (a, b) => a <= b + 1e-12 * Math.max(1, Math.abs(b)), '⩽': (a, b) => a <= b + 1e-12 * Math.max(1, Math.abs(b)),
  '>': (a, b) => a > b, '≥': (a, b) => a >= b - 1e-12 * Math.max(1, Math.abs(b)), '⩾': (a, b) => a >= b - 1e-12 * Math.max(1, Math.abs(b)),
  '=': (a, b) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b)), '≠': (a, b) => Math.abs(a - b) > 1e-9 * Math.max(1, Math.abs(b)),
};

export interface RamasEvaluadas {
  /** la rama que vale (la primera que se cumple, o la de «si no»); -1 si no se sabe */
  activa: number;
  /** cada condición: se cumple, no, o no se sabe (null; también la rama «si no») */
  cumple: (boolean | null)[];
  /** el valor de cada rama, como árbol */
  valores: Nodo[];
}

/**
 * Los casos de una ecuación «x = { a si cond; b si no }»: cuál vale con los valores de las entradas.
 * Una condición es una comparación (f ≤ L/300) con texto alrededor («si», «si es par»); si no tiene
 * comparación o no se puede calcular, no se sabe. null si la ecuación no tiene casos.
 */
export function evaluarCasos(ecuacion: Nodo, entradas: { simbolo: Nodo; valor: number }[], elecciones: Elecciones): RamasEvaluadas | null {
  const buscar = (x: Nodo): Extract<Nodo, { t: 'casos' }> | null => {
    if (x.t === 'casos') return x;
    if (x.t === 'fila') for (const h of x.h) { const c = buscar(h); if (c) return c; }
    if (x.t === 'color') return buscar(x.n);
    return null;
  };
  const c = buscar(expandir(ecuacion, elecciones));
  if (!c) return null;
  const vars = new Set<string>();
  const vals: Record<string, number> = {};
  const secuencias: Nodo[][] = [];
  for (const e of entradas) {
    const s = expandir(e.simbolo, elecciones);
    vars.add(clave(s));
    vals[clave(s)] = e.valor;
    if (s.t === 'fila' && s.h.length > 1) secuencias.push(s.h);
  }
  const cumple = c.filas.map(([, cond]): boolean | null => {
    if (!cond) return null;
    const h = (cond.t === 'fila' ? cond.h : [cond]).filter((y) => y.t !== 'txt' && y.t !== 'esp');
    const plano = h.length === 1 && h[0].t === 'fila' ? h[0].h : h;
    const i = plano.findIndex((y) => y.t === 'rel' && y.s in COMPARA);
    if (i <= 0 || i === plano.length - 1) return null;
    try {
      const a = valor(aExpr(fila(...plano.slice(0, i)), vars, secuencias), vals);
      const b = valor(aExpr(fila(...plano.slice(i + 1)), vars, secuencias), vals);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
      return COMPARA[(plano[i] as { s: string }).s](a, b);
    } catch {
      return null;
    }
  });
  let activa = cumple.findIndex((x) => x === true);
  if (activa < 0) {
    // ninguna se cumple: vale la de «si no», si todas las demás se pudieron calcular
    const sinCondicion = c.filas.findIndex(([, cond], k) => !cond || (cumple[k] === null && esSiNo(cond)));
    const todasSabidas = c.filas.every(([, cond], k) => k === sinCondicion || cumple[k] !== null || !cond);
    activa = sinCondicion >= 0 && todasSabidas ? sinCondicion : -1;
  }
  return { activa, cumple, valores: c.filas.map(([a]) => a) };
}

/** «si no», «en otro caso», «de lo contrario»: la rama que vale cuando ninguna otra se cumple */
function esSiNo(x: Nodo): boolean {
  const t = textoDe(x).toLowerCase();
  return /si no|otro caso|lo contrario|resto/.test(t);
}

/** el texto suelto de un árbol (para leer «verifica», «si no») */
export function textoDe(x: Nodo): string {
  if (x.t === 'txt' || x.t === 'letra' || x.t === 'etq') return x.s;
  if (x.t === 'fila') return x.h.map(textoDe).join(' ');
  if (x.t === 'color') return textoDe(x.n);
  return '';
}

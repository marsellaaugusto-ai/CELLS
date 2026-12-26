// Lector de fórmulas escritas como texto, para el editor de nodos: «f = q_v·H^4/(8·E·ΣJ)».
// - números con coma o punto decimal;
// - variables: una letra o un nombre griego (alfa, omega, Delta…), con subíndice después de «_»
//   (q_v, x_0, M_PB) y «Σ» delante para una suma ya hecha (ΣJ);
// - operadores + − * · / ^ y paréntesis; el producto también puede ir implícito (2x, 3(a+b));
// - funciones: sen/sin, cos, tg/tan, arcsen, arccos, arctg, senh, cosh, tgh, ln, log, exp, raiz/sqrt,
//   abs; constantes pi y e. También como se escriben en una hoja, en mayúsculas o no: SENO(x), RAIZ(x),
//   LOG10(x), POTENCIA(a; b), PI(). La raíz y el logaritmo aceptan índice y base: raiz(x; 3), log(x; 2);
//   cbrt(x) es la raíz cúbica;
// - exponentes escritos arriba: x², x⁻¹;
// - de la hoja: si(cond; a; b) (por tramos), a mod b o residuo(a; b), máx, mín, redondear,
//   redondear.mas, redondear.menos, entero, truncar, promedio (argumentos separados por «;», o por una
//   coma que no esté entre dos cifras: «máx(a, b)»; pegada a las dos, «2,5», es la decimal);
// - números complejos (3 + 4i: la i pegada al número) y listas ([6; 7; 27]) como datos.
// Da el árbol de presentación del motor (la división es una fracción apilada, la potencia un
// superíndice) y la lista de variables que usa.

import type { Color, Nodo } from '../notacion/arbol';
import { casos, fila, fn, fr, n, op, par, raiz, rel, sem, sim as signo, sub, sup, txt, v } from '../notacion/arbol';
import { clave } from '../calculo/pasos';
import type { ValorCalculo } from '../calculo/general';
import { enAlfabeto } from '../notacion/alfabetos';

export class ErrorFormula extends Error {}

const GRIEGAS: Record<string, string> = {
  alfa: 'α', alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', tita: 'θ', iota: 'ι', kappa: 'κ',
  lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', rho: 'ρ', sigma: 'σ', tau: 'τ', fi: 'φ', phi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
  Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
};
/** las funciones de un argumento: cómo se escriben (sin importar mayúsculas) → cuál es */
const FUNCIONES: Record<string, string> = {
  sen: 'sen', sin: 'sen', seno: 'sen', cos: 'cos', coseno: 'cos', tg: 'tg', tan: 'tg', tangente: 'tg',
  arcsen: 'arcsen', arcsin: 'arcsen', asin: 'arcsen', asen: 'arcsen', aseno: 'arcsen', arccos: 'arccos',
  acos: 'arccos', acoseno: 'arccos', arctg: 'arctg', arctan: 'arctg', atan: 'arctg', senh: 'senh', sinh: 'senh',
  senoh: 'senh', cosh: 'cosh', tgh: 'tgh', tanh: 'tgh', ln: 'ln', log: 'log', exp: 'exp', raiz: 'raiz',
  raíz: 'raiz', sqrt: 'raiz', cbrt: 'cubica', abs: 'abs',
};
/** las que tienen su propia forma: cómo se escriben → cuál es */
const ESPECIALES: Record<string, string> = { si: 'si', if: 'si', tramos: 'tramos', residuo: 'residuo', mod: 'residuo', potencia: 'potencia', power: 'potencia' };
/** funciones de la hoja con varios argumentos: cómo se escriben → cómo se muestran */
const DE_LA_HOJA: Record<string, string> = {
  max: 'máx', máx: 'máx', min: 'mín', mín: 'mín', redondear: 'redondear', round: 'redondear', 'redondear.mas': 'redondear↑', 'redondear.menos': 'redondear↓',
  entero: 'ent', int: 'ent', truncar: 'trunc', trunc: 'trunc', promedio: 'prom', average: 'prom', signo: 'sg', sign: 'sg', roundup: 'redondear↑', rounddown: 'redondear↓',
};
const RELACION: Record<string, string> = { '<=': '≤', '>=': '≥', '<>': '≠', '≤': '≤', '≥': '≥', '≠': '≠', '<': '<', '>': '>', '=': '=' };

type Tok = { k: 'num' | 'id' | 'op' | '(' | ')' | '=' | ';' | '[' | ']' | 'rel' | 'im'; v: string };

/** los exponentes escritos arriba (x², x⁻¹), como se leen */
const ARRIBA = '⁰¹²³⁴⁵⁶⁷⁸⁹';

/** Cómo se lee un texto que no es del editor (la función que se escribe en una celda, por ejemplo). */
export interface OpcionesLectura {
  /**
   * Una coma entre dos cifras («máx(2,5)»): 'decimal' (por defecto; si así no se entiende, separa
   * argumentos) o 'argumentos' (al revés: si así no se entiende, es la decimal).
   */
  coma?: 'decimal' | 'argumentos';
  /** letras que son variables: un nombre de dos o tres letras que tiene alguna es un producto (xy = x·y) */
  letras?: string[];
}

/** un nombre que es un producto de letras: «xy», «ax» (con x entre las letras), pero no «mu», «pi» o «tan(» */
const esProducto = (nombre: string, letras: string[], sigue: string) =>
  /^[A-Za-z]{2,3}$/.test(nombre) && !Object.hasOwn(GRIEGAS, nombre) && nombre !== 'mod' && nombre !== 'pi' && !/^\s*\(/.test(sigue) && [...nombre].some((x) => letras.includes(x));

function tokens(t: string, coma: 'decimal' | 'argumentos', letras: string[]): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < t.length) {
    const c = t[i];
    if (/\s/.test(c)) { i++; continue; }
    const num = (coma === 'decimal' ? /^(\d+(?:[.,]\d+)?)(?:[eE][-+]?\d+)?/ : /^(\d+(?:\.\d+)?)(?:[eE][-+]?\d+)?/).exec(t.slice(i));
    if (num) {
      out.push({ k: 'num', v: num[0].replace(',', '.') });
      i += num[0].length;
      // un complejo: la i (o j) pegada al número, 4i
      if (/^[ij](?![A-Za-z0-9_])/.test(t.slice(i))) { out.push({ k: 'im', v: 'i' }); i++; }
      continue;
    }
    const relacion = /^(<=|>=|<>|≤|≥|≠|<|>)/.exec(t.slice(i));
    if (relacion) { out.push({ k: 'rel', v: RELACION[relacion[0]] }); i += relacion[0].length; continue; }
    // (LOG10 es la única función con un número en el nombre)
    const log10 = /^log10(?=\s*\()/i.exec(t.slice(i));
    if (log10) { out.push({ k: 'id', v: 'log' }); i += log10[0].length; continue; }
    const id = /^Σ?[A-Za-zα-ωΑ-ΩáéíóúÁÉÍÓÚ](?:[A-Za-zα-ωΑ-ΩáéíóúÁÉÍÓÚ.]*[A-Za-zα-ωΑ-ΩáéíóúÁÉÍÓÚ])?(?:_[A-Za-z0-9α-ω]+)?/.exec(t.slice(i));
    if (id) {
      i += id[0].length;
      if (letras.length && esProducto(id[0], letras, t.slice(i))) out.push(...[...id[0]].map((x): Tok => ({ k: 'id', v: x })));
      else out.push({ k: 'id', v: id[0] });
      continue;
    }
    const arriba = /^(⁻?)([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/.exec(t.slice(i));
    if (arriba) {
      out.push({ k: 'op', v: '^' }, ...(arriba[1] ? [{ k: 'op', v: '−' } as Tok] : []), { k: 'num', v: [...arriba[2]].map((x) => ARRIBA.indexOf(x)).join('') });
      i += arriba[0].length;
      continue;
    }
    if (c === ',') { out.push({ k: ';', v: ';' }); i++; continue; }
    if ('+-−*·×/^'.includes(c)) { out.push({ k: 'op', v: c }); i++; continue; }
    if (c === '(' || c === ')' || c === '=' || c === ';' || c === '[' || c === ']') { out.push({ k: c, v: c }); i++; continue; }
    throw new ErrorFormula(`no se entiende «${c}»`);
  }
  return out;
}

/** El símbolo de un nombre: «q_v» → q con subíndice v; «omega_n» → ωₙ; «ΣJ» → ΣJ. */
export function simbolo(nombre: string, color?: string): Nodo {
  const suma = nombre.startsWith('Σ');
  const resto = suma ? nombre.slice(1) : nombre;
  const [base, subi] = resto.split('_');
  const letra = GRIEGAS[base] ?? base;
  const c = color as Color | undefined;
  const s = v(letra, subi === undefined ? { c } : { c, sub: subi });
  return suma ? fila(v('Σ'), s) : s;
}

export interface LecturaFormula {
  /** el nombre de lo que se calcula (lo que va a la izquierda del «=»), si hay */
  nombre: string | null;
  /** la fórmula dibujable completa (con «nombre =» si lo hay) */
  nodo: Nodo;
  /** lo de la derecha del «=» */
  derecha: Nodo;
  /** las variables que usa, por nombre, en el orden en que aparecen */
  variables: string[];
  /** si es un número solo (un dato), su valor */
  constante: number | null;
  /** si es una lista de números ([6; 7; 27]), sus valores */
  lista: number[] | null;
  /** si es un número complejo solo (3 + 4i), su valor */
  complejo: { re: number; im: number } | null;
  /** si es otro valor ya escrito (una matriz, un texto, VERDADERO o FALSO), su valor: también es un dato */
  valor?: ValorCalculo;
}

/** El símbolo de una variable en una lectura: con su color, y como lo cambie `mapa` según el lado del «=». */
export const simboloEnLectura = (nombre: string, colores: Record<string, string> = {}, mapa?: MapaDeSimbolos, lado: 'izq' | 'der' = 'der'): Nodo => {
  const s = simbolo(nombre, colores[nombre]);
  return mapa ? mapa(nombre, s, lado) : s;
};
/** Puede cambiar el símbolo de una variable según el lado del «=» (en un marco: xₖ₊₁ = … xₖ …). */
export type MapaDeSimbolos = (nombre: string, s: Nodo, lado: 'izq' | 'der') => Nodo;

/**
 * Arma la lectura de una fórmula para una app con su propio lector (`calculoPropio.leer`): con el nombre
 * (o null), el árbol dibujable de lo que va a la derecha del «=» y las variables que usa. `colores` y
 * `mapa` son los que recibe el lector; adentro del árbol, cada variable va con `simboloEnLectura`.
 * Si la fórmula es un valor ya escrito (un dato), va en `valor`.
 */
export function armarLectura(d: { nombre?: string | null; derecha: Nodo; variables?: string[]; valor?: ValorCalculo }, colores: Record<string, string> = {}, mapa?: MapaDeSimbolos): LecturaFormula {
  const nombre = d.nombre ?? null;
  const x = d.valor;
  const esLista = Array.isArray(x) && !Array.isArray(x[0]);
  const esComplejo = typeof x === 'object' && !Array.isArray(x);
  return {
    nombre,
    nodo: nombre ? fila(simboloEnLectura(nombre, colores, mapa, 'izq'), rel('='), d.derecha) : d.derecha,
    derecha: d.derecha,
    variables: [...new Set(d.variables ?? [])],
    constante: typeof x === 'number' ? x : null,
    lista: esLista ? (x as number[]) : null,
    complejo: esComplejo ? (x as { re: number; im: number }) : null,
    ...(x !== undefined && typeof x !== 'number' && !esLista && !esComplejo ? { valor: x } : {}),
  };
}

/** El valor escrito de una lectura, si es un dato (undefined: es una fórmula). */
export const valorEscrito = (l: LecturaFormula): ValorCalculo | undefined => l.constante ?? l.lista ?? l.complejo ?? l.valor;

/** Lee «nombre = fórmula» (o solo la fórmula). `colores` da el color de cada variable por nombre. */
/**
 * `mapa` puede cambiar el símbolo de una variable según el lado del «=» (en un marco: xₖ₊₁ = … xₖ …).
 */
export function leerFormula(texto: string, colores: Record<string, string> = {}, mapa?: MapaDeSimbolos, opciones: OpcionesLectura = {}): LecturaFormula {
  const coma = opciones.coma ?? 'decimal';
  try {
    return leerCon(texto, colores, mapa, coma, opciones.letras ?? []);
  } catch (e) {
    // una coma entre dos cifras se puede leer de dos maneras: si una no se entiende, se prueba la otra
    if (!(e instanceof ErrorFormula) || !/\d,\d/.test(texto)) throw e;
    try {
      return leerCon(texto, colores, mapa, coma === 'decimal' ? 'argumentos' : 'decimal', opciones.letras ?? []);
    } catch {
      throw e;
    }
  }
}
function leerCon(texto: string, colores: Record<string, string>, mapa: MapaDeSimbolos | undefined, coma: 'decimal' | 'argumentos', letras: string[]): LecturaFormula {
  const ts = tokens(texto.trim(), coma, letras);
  if (!ts.length) throw new ErrorFormula('la fórmula está vacía');
  let nombre: string | null = null;
  let i = 0;
  if (ts.length > 2 && ts[0].k === 'id' && ts[1].k === '=') {
    nombre = ts[0].v;
    i = 2;
  }
  const variables: string[] = [];
  const usar = (x: string) => {
    if (!variables.includes(x)) variables.push(x);
  };
  const sim = (x: string, lado: 'izq' | 'der' = 'der') => simboloEnLectura(x, colores, mapa, lado);
  const ver = () => ts[i];
  // expresión → término (+ −) → factor (· / implícito) → potencia (^) → átomo
  const expresion = (): Nodo[] => {
    const h: Nodo[] = [...termino()];
    while (ver() && ver().k === 'op' && '+-−'.includes(ver().v)) {
      const o = ts[i++].v === '+' ? '+' : '−';
      h.push(op(o), ...termino());
    }
    return h;
  };
  const termino = (): Nodo[] => {
    let a: Nodo = factorConSigno();
    for (;;) {
      const t = ver();
      if (t && t.k === 'op' && '*·×'.includes(t.v)) {
        i++;
        a = fila(a, op('·'), factorConSigno());
      } else if (t && t.k === 'op' && t.v === '/') {
        i++;
        a = fr(sinParentesis(a), sinParentesis(factorConSigno()));
      } else if (t && t.k === 'id' && t.v === 'mod') {
        i++;
        a = fila(a, op('mod'), factorConSigno());
      } else if (t && t.k === 'im') {
        i++;
        a = fila(a, v('i'));
      } else if (t && (t.k === 'num' || t.k === 'id' || t.k === '(')) a = fila(a, factorConSigno()); // producto implícito
      else return [a];
    }
  };
  const sinParentesis = (x: Nodo): Nodo => (x.t === 'delim' && x.a === '(' ? x.cuerpo : x);
  const factorConSigno = (): Nodo => {
    const t = ver();
    if (t && t.k === 'op' && '-−'.includes(t.v)) {
      i++;
      return fila(op('−'), potencia());
    }
    return potencia();
  };
  const potencia = (): Nodo => {
    const base = atomo();
    if (ver() && ver().k === 'op' && ver().v === '^') {
      i++;
      const e = factorConSigno();
      return sup(base, sinParentesis(e));
    }
    return base;
  };
  const atomo = (): Nodo => {
    const t = ts[i++];
    if (!t) throw new ErrorFormula('la fórmula termina antes de tiempo');
    if (t.k === 'num') return n(Number(t.v));
    if (t.k === '(') {
      const dentro = expresion();
      if (!ts[i] || ts[i].k !== ')') throw new ErrorFormula('falta cerrar un paréntesis');
      i++;
      return par(fila(...dentro));
    }
    const enHoja = t.k === 'id' && ts[i]?.k === '(' ? t.v.toLowerCase() : '';
    // la constante como función de la hoja: PI()
    if (enHoja === 'pi' && ts[i + 1]?.k === ')') {
      i += 2;
      return sem('pi');
    }
    const especial = Object.hasOwn(ESPECIALES, enHoja) ? ESPECIALES[enHoja] : null;
    if (especial || Object.hasOwn(DE_LA_HOJA, enHoja)) {
      i++;
      // los argumentos, separados por «;» (la coma es la decimal)
      const args: Nodo[][] = [];
      const condiciones: (Nodo | null)[] = [];
      for (;;) {
        const a = expresion();
        // en si(…), el primero es una condición: a ≤ b
        if (ver() && (ver().k === 'rel' || ver().k === '=')) {
          const r = ts[i++].v;
          const b = expresion();
          condiciones.push(fila(...a, rel(RELACION[r] ?? r), ...b));
          args.push([]);
        } else {
          condiciones.push(null);
          args.push(a);
        }
        if (ver() && ver().k === ';') { i++; continue; }
        if (!ver() || ver().k !== ')') throw new ErrorFormula(`falta cerrar «${t.v}(…)»`);
        i++;
        break;
      }
      if (especial === 'si') {
        if (args.length !== 3 || !condiciones[0]) throw new ErrorFormula('si(condición; si se cumple; si no)');
        return casos([fila(...args[1]), fila(txt('si'), condiciones[0])], [fila(...args[2]), txt('si no')]);
      }
      // por tramos: tramos(v₁; c₁; v₂; c₂; …; si no): una fila por tramo, y la última «si no»
      if (especial === 'tramos') {
        const filas: [Nodo, Nodo][] = [];
        for (let k = 0; k + 1 < args.length; k += 2) {
          if (condiciones[k] || !condiciones[k + 1]) throw new ErrorFormula('tramos(valor; condición; …; si no)');
          filas.push([fila(...args[k]), fila(txt('si'), condiciones[k + 1]!)]);
        }
        if (args.length % 2 !== 1 || condiciones[args.length - 1] || !filas.length) throw new ErrorFormula('tramos(valor; condición; …; si no): falta el valor «si no»');
        filas.push([fila(...args[args.length - 1]), txt('si no')]);
        return casos(...filas);
      }
      if (especial === 'residuo') {
        if (args.length !== 2) throw new ErrorFormula('residuo(a; b)');
        return fila(fila(...args[0]), op('mod'), fila(...args[1]));
      }
      if (especial === 'potencia') {
        if (args.length !== 2 || condiciones.some(Boolean)) throw new ErrorFormula('potencia(base; exponente)');
        // la base lleva paréntesis si no es una letra o un número solo
        const [base, exponente] = args;
        const sola = base.length === 1 && (base[0].t === 'num' || base[0].t === 'letra' || base[0].t === 'ind' && !base[0].sup || base[0].t === 'delim');
        return sup(sola ? base[0] : par(fila(...base)), fila(...exponente));
      }
      return fila(fn(DE_LA_HOJA[enHoja]), par(fila(...args.flatMap((a, j) => (j ? [signo(';'), fila(...a)] : [fila(...a)])))));
    }
    if (t.k === 'id') {
      const f = Object.hasOwn(FUNCIONES, enHoja) ? FUNCIONES[enHoja] : null;
      if (f) {
        // la raíz y el logaritmo pueden llevar un segundo argumento: el índice y la base
        let arg: Nodo;
        let segundo: Nodo | null = null;
        if (f === 'raiz' || f === 'log') {
          i++;
          arg = fila(...expresion());
          if (ver()?.k === ';') {
            i++;
            segundo = fila(...expresion());
          }
          if (ver()?.k !== ')') throw new ErrorFormula(`falta cerrar «${t.v}(…)»`);
          i++;
        } else arg = sinParentesis(atomo());
        if (f === 'raiz') return segundo ? raiz(arg, segundo) : raiz(arg);
        if (f === 'cubica') return raiz(arg, n(3));
        if (segundo) return fila(sub({ t: 'fn', s: 'log' }, segundo), par(arg));
        if (f === 'abs') return { t: 'delim', a: '|', c: '|', cuerpo: arg };
        if (f === 'ln') return sem('ln', [arg]);
        if (f === 'exp') return sup(sem('e'), arg);
        if (f === 'log') return fila({ t: 'fn', s: 'log' }, par(arg));
        return sem('trig', [arg], { f });
      }
      if (t.v === 'pi') return sem('pi');
      if (t.v === 'e') return sem('e');
      usar(t.v);
      return sim(t.v);
    }
    throw new ErrorFormula(`«${t.v}» fuera de lugar`);
  };
  const sola = ts.slice(nombre ? 2 : 0);
  // una lista de números: [6; 7; 27]
  if (sola.length >= 2 && sola[0].k === '[' && sola[sola.length - 1].k === ']') {
    const xs: number[] = [];
    const dentro = sola.slice(1, -1);
    for (let j = 0; j < dentro.length; j++) {
      const negativo = dentro[j].k === 'op' && '-−'.includes(dentro[j].v);
      const x = dentro[j + (negativo ? 1 : 0)];
      if (!x || x.k !== 'num') throw new ErrorFormula('una lista lleva números separados por «;»: [6; 7; 27]');
      xs.push((negativo ? -1 : 1) * Number(x.v));
      j += negativo ? 1 : 0;
      if (j + 1 < dentro.length && dentro[++j].k !== ';') throw new ErrorFormula('una lista lleva números separados por «;»: [6; 7; 27]');
    }
    const lista: Nodo = { t: 'delim', a: '[', c: ']', cuerpo: fila(...xs.flatMap((x, j) => (j ? [signo(';'), n(x)] : [n(x)]))) };
    return { nombre, nodo: nombre ? fila(sim(nombre, 'izq'), rel('='), lista) : lista, derecha: lista, variables, constante: null, lista: xs, complejo: null };
  }
  const derecha = fila(...expresion());
  if (i < ts.length) throw new ErrorFormula(`sobra «${ts[i].v}»`);
  // un complejo solo: 3 + 4i, −2i, 4i
  const complejo = (() => {
    const q = sola.map((x) => x.k + (x.k === 'op' ? x.v : ''));
    const num = (k: number) => Number(sola[k].v);
    if (q.join() === 'num,im') return { re: 0, im: num(0) };
    if (q.join() === 'op-,num,im' || q.join() === 'op−,num,im') return { re: 0, im: -num(1) };
    const sumado = /^(op[-−],)?num,op([-−+]),num,im$/.exec(q.join());
    if (sumado) {
      const k = sumado[1] ? 1 : 0;
      return { re: (sumado[1] ? -1 : 1) * num(k), im: (sumado[2] === '+' ? 1 : -1) * num(k + 2) };
    }
    return null;
  })();
  const constante = sola.length === 1 && sola[0].k === 'num' ? Number(sola[0].v) : sola.length === 2 && sola[0].k === 'op' && '-−'.includes(sola[0].v) && sola[1].k === 'num' ? -Number(sola[1].v) : null;
  const nodo = nombre ? fila(sim(nombre, 'izq'), rel('='), derecha) : derecha;
  return { nombre, nodo, derecha, variables, constante, lista: null, complejo };
}

/** Clave de un símbolo por su nombre (la misma que usa el proceso de cálculo para reconocerlo). */
export const claveNombre = (nombre: string) => clave(simbolo(nombre));

/** Un nombre como se lee en un título: «alfa» → α, «q_v» → q_v (con el subíndice tal cual). */
/**
 * El nombre de una variable para ponerlo dentro de un texto (un título): con las letras itálicas
 * matemáticas de Unicode (𝑥, 𝛼) y el subíndice numérico abajo (𝑥₁). Así se distingue de las palabras
 * y una piel que pasa los títulos a mayúsculas (R2) no la cambia: 𝑥 no es X.
 */
export function nombreEnTitulo(nombre: string): string {
  const [base, ...resto] = nombreLegible(nombre).split('_');
  const sub = resto.join('_');
  const it = enAlfabeto(base, 'it');
  if (!sub) return it;
  return /^\d+$/.test(sub) ? it + sub.replace(/\d/g, (c) => '₀₁₂₃₄₅₆₇₈₉'[Number(c)]) : `${it}_${sub}`;
}

export const nombreLegible = (nombre: string) => nombre.replace(/^Σ?([A-Za-z]+)/, (m, base: string) => (m.startsWith('Σ') ? 'Σ' : '') + (GRIEGAS[base] ?? base));

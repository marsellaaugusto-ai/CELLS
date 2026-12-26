// Valores que no son un número: vectores y matrices. Un dato o un resultado puede llevar una lista de
// números (un vector) o una lista de filas (una matriz); el motor los escribe con corchetes, como en una
// hoja de cálculo estructural, y les pone al lado su dimensión. Así cualquier app (CELLS, Tower for
// College, otras) pasa los valores tal cual y el dibujo es siempre el mismo.
//
//   K = ⎡ 28 000  14 000       0 ⎤  3×3        F = ⎡ 12 ⎤  n = 3
//       ⎢ 14 000  70 000  21 000 ⎥                 ⎢ 30 ⎥
//       ⎣      0  21 000  42 000 ⎦                 ⎣ 18 ⎦
//
// · Un vector se escribe en columna (como en el cálculo matricial).
// · Hasta 6 filas y 6 columnas se ve todo; más grande, las primeras 4, puntos suspensivos y la última.
// · Los números van alineados a la derecha, con el formato de números elegido.
// La misma cuenta está en el núcleo (python/motor_esquemas/notacion/valores.py), con casos compartidos.

import { aNumero } from '../calculo/pasos';
import { delim, fila, mat, n, op, sim, txt, v as letra, type Nodo } from '../notacion/arbol';

export type Vector = number[];
export type Matriz = number[][];
/** Un número complejo a + bi (CELLS los tiene: COMPLEJO, IM.REAL…). */
export interface Complejo {
  re: number;
  im: number;
}
/**
 * Una fracción exacta: 1/3 (la app calcula con fracciones). Los enteros grandes pueden ir como texto, para no
 * perder cifras: { num: '123456789012345678901', den: 7 }.
 */
export interface Fraccion {
  num: number | string;
  den: number | string;
}
/** Un elemento de una lista: un número, un texto, un complejo o una fracción. */
export type Elemento = number | string | Complejo | Fraccion;
/** Una lista con elementos que no son todos números (el historial de un estado complejo, por ejemplo). */
export type Lista = Elemento[];
/** Una tabla con elementos que no son todos números: una lista de filas. */
export type Tabla = Elemento[][];
export type Valor = number | string | Vector | Matriz | Lista | Tabla | Complejo | Fraccion;

export const esComplejo = (v: unknown): v is Complejo => !!v && typeof v === 'object' && !Array.isArray(v) && typeof (v as Complejo).re === 'number' && typeof (v as Complejo).im === 'number';

export const esFraccion = (v: unknown): v is Fraccion => !!v && typeof v === 'object' && !Array.isArray(v) && 'num' in v && 'den' in v;
/** Una fracción como número (para compararla o ponerla en una cuenta que no es exacta). */
export const numeroDeFraccion = (f: Fraccion): number => Number(f.num) / Number(f.den);
/** Una fracción escrita: «1/3», «−2/7»; con denominador 1, el entero. */
export function textoDeFraccion(f: Fraccion): string {
  const entero = (x: number | string) => String(x).trim();
  const [n, d] = [entero(f.num), entero(f.den)];
  const menos = n.startsWith('-') !== d.startsWith('-') && !/^-?0+$/.test(n);
  const [a, b] = [n.replace(/^[-+]/, ''), d.replace(/^[-+]/, '')];
  return `${menos ? '−' : ''}${a}${b === '1' ? '' : `/${b}`}`;
}

/** Cuántas cifras de cada parte de una fracción se escriben enteras. */
export const CIFRAS_DE_FRACCION = 12;
/**
 * Una fracción como se muestra: igual que `textoDeFraccion`, pero una parte de más de `CIFRAS_DE_FRACCION`
 * cifras va cortada («665857…832»), para que no estire la tarjeta. El número entero va en el título.
 */
export function fraccionCorta(f: Fraccion): string {
  return textoDeFraccion(f).replace(/\d+/g, (x) => (x.length > CIFRAS_DE_FRACCION ? `${x.slice(0, 6)}…${x.slice(-3)}` : x));
}

/**
 * Un complejo escrito con el formato de números elegido: «3,2 + 1,5i», «−2i», «4». La i va aparte (la
 * escribe en itálica quien lo dibuja): devuelve el número sin la i y si la lleva.
 */
export function partesDeComplejo(c: Complejo, escribir: (x: number) => string): { texto: string; conI: boolean } {
  const im = Math.abs(c.im);
  if (c.im === 0) return { texto: escribir(c.re), conI: false };
  const unoI = im === 1 ? '' : escribir(im);
  if (c.re === 0) return { texto: `${c.im < 0 ? '−' : ''}${unoI}`, conI: true };
  return { texto: `${escribir(c.re)} ${c.im < 0 ? '−' : '+'} ${unoI}`, conI: true };
}

/** Hasta cuántas filas (o columnas) se escriben todas. */
export const MAXIMO_A_LA_VISTA = 6;
/** Cuando no entran: las primeras que se muestran (después van los puntos suspensivos y la última). */
const PRIMERAS = 4;

/** Un valor como número, para ponerlo en una cuenta: una lista, una matriz, un complejo o un texto dan NaN. */
export function numeroDe(v: Valor | null | undefined): number {
  if (v === undefined || v === null || esArreglo(v) || esComplejo(v)) return NaN;
  return esFraccion(v) ? numeroDeFraccion(v) : aNumero(v);
}

/** Un valor con las cifras de un registro (`cifras` significativas): los números, los de una lista o los de un complejo. */
export function conCifras(v: Valor, cifras: number): Valor {
  const f = (x: number) => (Number.isFinite(x) ? Number(x.toPrecision(cifras)) : x);
  if (typeof v === 'number') return f(v);
  if (esArreglo(v)) return (v as (Elemento | Elemento[])[]).map((x) => conCifras(x, cifras)) as Lista | Tabla;
  return esComplejo(v) ? { re: f(v.re), im: f(v.im) } : v;
}

export const esArreglo = (v: Valor | undefined): v is Lista | Tabla => Array.isArray(v);
export const esMatriz = (v: Lista | Tabla): v is Tabla => v.length > 0 && Array.isArray(v[0]);

/** Las filas de un arreglo: un vector es una columna. */
export function filasDe(v: Lista | Tabla): Elemento[][] {
  return esMatriz(v) ? v : v.map((x) => [x]);
}

/** La dimensión, para escribir al lado: «n = 3» un vector, «3×3» una matriz. */
export function textoDeDimension(v: Lista | Tabla): string {
  // con espacios finos: en la letra de ancho fijo, «n = 3» se veía ancho
  if (!esMatriz(v)) return `n\u2009=\u2009${v.length}`;
  return `${v.length}×${Math.max(0, ...v.map((f) => f.length))}`;
}

/** Qué índices se muestran de un largo: todos, o los primeros, un salto (null) y el último. */
function aLaVista(largo: number): (number | null)[] {
  if (largo <= MAXIMO_A_LA_VISTA) return Array.from({ length: largo }, (_, i) => i);
  return [...Array.from({ length: PRIMERAS }, (_, i) => i), null, largo - 1];
}

/** Un elemento de una lista, escrito: un número o un texto, una fracción (1/3) o un complejo (3 + 4i). */
function arbolDeElemento(x: Elemento, decimales?: number): Nodo {
  if (esFraccion(x)) return n(fraccionCorta(x));
  if (esComplejo(x)) {
    if (x.im === 0) return n(x.re, decimales);
    const i = [...(Math.abs(x.im) === 1 ? [] : [n(Math.abs(x.im), decimales)]), letra('i')];
    return x.re === 0 ? fila(...(x.im < 0 ? [op('−')] : []), ...i) : fila(n(x.re, decimales), op(x.im < 0 ? '−' : '+'), ...i);
  }
  return typeof x === 'number' ? n(x, decimales) : txt(x);
}

/** El árbol de notación de un vector o una matriz: entre corchetes, recortado si es muy grande. */
export function arbolDeValor(v: Lista | Tabla, decimales?: number): Nodo {
  const filas = filasDe(v);
  const columnas = Math.max(0, ...filas.map((f) => f.length));
  const fs = aLaVista(filas.length);
  const cs = aLaVista(columnas);
  const celdas = fs.map((i) =>
    cs.map((j): Nodo => {
      if (i === null && j === null) return sim('⋱');
      if (i === null) return sim('⋮');
      if (j === null) return sim('⋯');
      const x = filas[i][j];
      return x === undefined ? sim('') : arbolDeElemento(x, decimales);
    }),
  );
  return delim('[', ']', mat(celdas, { alin: 'r' }));
}

// ---------------------------------------------------------------- píldora compacta (rangos grandes)

/**
 * Un vector o una matriz grande en poco lugar: un vector como barras chicas (con la línea del cero si hay
 * negativos) y una matriz como mapa de calor de un solo tono (sin rojo ni azul: en estructuras son
 * tracción y compresión). Devuelve un SVG para poner junto al símbolo y la dimensión.
 */
export function vistaCompacta(v0: Lista | Tabla, ancho = 96, alto = 26): SVGSVGElement {
  // (una fracción entra como número; un texto o un complejo no tiene barra)
  const numero = (x: Elemento) => (typeof x === 'string' ? NaN : numeroDe(x));
  const v: Vector | Matriz = esMatriz(v0) ? v0.map((f) => f.map(numero)) : v0.map(numero);
  const SVGNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('class', 'compacta');
  svg.setAttribute('width', String(ancho));
  svg.setAttribute('height', String(alto));
  svg.setAttribute('viewBox', `0 0 ${ancho} ${alto}`);
  svg.setAttribute('aria-hidden', 'true');
  const rect = (x: number, y: number, w: number, h: number, op?: number) => {
    const r = document.createElementNS(SVGNS, 'rect');
    for (const [k, val] of Object.entries({ x, y, width: w, height: h })) r.setAttribute(k, val.toFixed(2));
    if (op !== undefined) r.setAttribute('fill-opacity', op.toFixed(3));
    svg.append(r);
  };
  if (!Array.isArray(v[0])) {
    const xs = v as Vector;
    const todos = xs.filter(Number.isFinite);
    const lo = Math.min(0, ...todos);
    const hi = Math.max(0, ...todos);
    const n = Math.min(xs.length, ancho);
    const paso = ancho / n;
    const y = (x: number) => alto - (hi > lo ? ((x - lo) / (hi - lo)) * alto : alto / 2);
    for (let i = 0; i < n; i++) {
      const x = xs[Math.floor((i * xs.length) / n)];
      if (!Number.isFinite(x)) continue;
      const [a, b] = [y(x), y(0)];
      rect(i * paso + paso * 0.1, Math.min(a, b), paso * 0.8, Math.max(0.8, Math.abs(b - a)));
    }
    if (lo < 0) {
      const l = document.createElementNS(SVGNS, 'line');
      for (const [k, val] of Object.entries({ x1: 0, x2: ancho, y1: y(0), y2: y(0) })) l.setAttribute(k, val.toFixed(2));
      svg.append(l);
    }
    return svg;
  }
  const m = v as Matriz;
  const filas = m.length;
  const cols = Math.max(1, ...m.map((f) => f.length));
  const todos = m.flat().filter(Number.isFinite);
  const lo = Math.min(...todos);
  const hi = Math.max(...todos);
  const lado = Math.min(ancho / cols, alto / filas);
  svg.setAttribute('width', String(lado * cols));
  svg.setAttribute('viewBox', `0 0 ${lado * cols} ${alto}`);
  m.forEach((f, i) => f.forEach((x, j) => Number.isFinite(x) && rect(j * lado, i * lado, lado, lado, 0.12 + 0.88 * (hi > lo ? (x - lo) / (hi - lo) : 0.5))));
  return svg;
}

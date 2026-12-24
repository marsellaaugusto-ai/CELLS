// Árbol de expresión propio. Hay dos clases de nodos:
// - de presentación: dicen cómo se dibuja (fila, fracción, raíz, matriz…);
// - semánticos (`sem`): dicen qué es (un vector, una derivada, una congruencia…).
//   Las convenciones elegidas los convierten en nodos de presentación (ver convenciones.ts).

import type { Alfabeto } from './alfabetos';

/** Color de variable: c0…c5 de la paleta del esquema, o `k` (tinta). Nunca rojo ni azul. */
export type Color = 'c0' | 'c1' | 'c2' | 'c3' | 'c4' | 'c5' | 'k';

export type Delim =
  | '(' | ')' | '[' | ']' | '{' | '}' | '|' | '‖' | '⟨' | '⟩' | '⌊' | '⌋' | '⌈' | '⌉' | '⟦' | '⟧' | ''
  | ']r' | '[r'; // corchetes invertidos para ]a, b[

export type Acento =
  | 'vec' | 'arpon' | 'sombrero' | 'barra' | 'virgulilla' | 'punto' | 'dospuntos' | 'trespuntos'
  | 'subrayado' | 'llave-arriba' | 'llave-abajo';

export type DirFlecha =
  | 'der' | 'izq' | 'dobleder' | 'doblebi' | 'bi' | 'mapsto' | 'incl' | 'sobre' | 'iso' | 'abajo' | 'arriba' | 'NE' | 'SE';

export type Nodo =
  | { t: 'num'; v: number | string; dec?: number; c?: Color }
  | { t: 'letra'; s: string; alf?: Alfabeto; c?: Color }
  | { t: 'etq'; s: string; c?: Color } // etiqueta descriptiva de un subíndice (sup, máx, PB)
  | { t: 'fn'; s: string } // nombre de función u operador, recto: sen, log, Gal, det
  | { t: 'op'; s: string } // operador binario: + − · × ∪ ∘
  | { t: 'rel'; s: string } // relación: = ≤ ∈ ⊆ ≡ ≅
  | { t: 'sim'; s: string } // símbolo sin espacios: ∅ ∞ ′ … ,
  | { t: 'txt'; s: string } // texto común: «si», «mod», «para todo»
  | { t: 'esp'; em: number }
  | { t: 'fila'; h: Nodo[] }
  | { t: 'ind'; base: Nodo; sub?: Nodo; sup?: Nodo; presub?: Nodo; presup?: Nodo }
  | { t: 'frac'; num: Nodo; den: Nodo; forma?: 'apilada' | 'linea' | 'binom' }
  | { t: 'raiz'; rad: Nodo; indice?: Nodo }
  | { t: 'delim'; a: Delim; c: Delim; cuerpo: Nodo }
  | { t: 'grande'; s: string; abajo?: Nodo; arriba?: Nodo; limites?: 'debajo' | 'costado' }
  | { t: 'matriz'; filas: Nodo[][]; separador?: number; alin?: 'c' | 'l' | 'r'; chica?: boolean }
  | { t: 'casos'; filas: [Nodo, Nodo?][] }
  | { t: 'acento'; base: Nodo; a: Acento; etiqueta?: Nodo }
  | { t: 'apilar'; centro: Nodo; arriba?: Nodo; abajo?: Nodo }
  | { t: 'flecha'; dir: DirFlecha; arriba?: Nodo; abajo?: Nodo }
  | { t: 'diagrama'; celdas: (Nodo | null)[][] }
  | { t: 'color'; c: Color; n: Nodo }
  | { t: 'sem'; k: string; a: Nodo[]; o?: Record<string, string | number | boolean> };

export type Entrada = Nodo | string | number;

/** Un número se vuelve `num`; un texto, una letra (o fila de letras si tiene varias). */
export const nodo = (x: Entrada): Nodo => (typeof x === 'number' ? { t: 'num', v: x } : typeof x === 'string' ? { t: 'letra', s: x } : x);

// ---------------- constructores cortos

export const fila = (...h: Entrada[]): Nodo => ({ t: 'fila', h: h.map(nodo) });
export const n = (v: number | string, dec?: number): Nodo => ({ t: 'num', v, dec });
export const op = (s: string): Nodo => ({ t: 'op', s });
export const rel = (s: string): Nodo => ({ t: 'rel', s });
export const sim = (s: string): Nodo => ({ t: 'sim', s });
export const fn = (s: string): Nodo => ({ t: 'fn', s });
export const txt = (s: string): Nodo => ({ t: 'txt', s });
export const etq = (s: string): Nodo => ({ t: 'etq', s });
export const esp = (em: number): Nodo => ({ t: 'esp', em });
export const coma: Nodo = { t: 'sim', s: ',' };

export interface OpcionesVar {
  sub?: Entrada; // un texto como subíndice es una etiqueta descriptiva (va recta según ISO 80000-2)
  sup?: Entrada;
  c?: Color;
  alf?: Alfabeto;
}

/** Variable: una letra (o símbolo compuesto como «ΣJ») con color y subíndice opcional. */
export function v(s: string, o: OpcionesVar = {}): Nodo {
  const base: Nodo = { t: 'letra', s, alf: o.alf, c: o.c };
  if (o.sub === undefined && o.sup === undefined) return base;
  const sub = o.sub === undefined ? undefined : typeof o.sub === 'string' ? { t: 'etq', s: o.sub, c: o.c } as Nodo : nodo(o.sub);
  return { t: 'ind', base, sub, sup: o.sup === undefined ? undefined : nodo(o.sup) };
}

export const sub = (base: Entrada, s: Entrada): Nodo => ({ t: 'ind', base: nodo(base), sub: nodo(s) });
export const sup = (base: Entrada, s: Entrada): Nodo => ({ t: 'ind', base: nodo(base), sup: nodo(s) });
export const subsup = (base: Entrada, s: Entrada, p: Entrada): Nodo => ({ t: 'ind', base: nodo(base), sub: nodo(s), sup: nodo(p) });
export const fr = (a: Entrada, b: Entrada, forma?: 'apilada' | 'linea'): Nodo => ({ t: 'frac', num: nodo(a), den: nodo(b), forma });
export const raiz = (x: Entrada, k?: Entrada): Nodo => ({ t: 'raiz', rad: nodo(x), indice: k === undefined ? undefined : nodo(k) });
export const delim = (a: Delim, c: Delim, ...x: Entrada[]): Nodo => ({ t: 'delim', a, c, cuerpo: x.length === 1 ? nodo(x[0]) : fila(...x) });
export const par = (...x: Entrada[]) => delim('(', ')', ...x);
export const cor = (...x: Entrada[]) => delim('[', ']', ...x);
export const llaves = (...x: Entrada[]) => delim('{', '}', ...x);
export const abs = (...x: Entrada[]) => delim('|', '|', ...x);
export const grande = (s: string, abajo?: Entrada, arriba?: Entrada, limites?: 'debajo' | 'costado'): Nodo =>
  ({ t: 'grande', s, abajo: abajo === undefined ? undefined : nodo(abajo), arriba: arriba === undefined ? undefined : nodo(arriba), limites });
export const suma = (abajo?: Entrada, arriba?: Entrada) => grande('∑', abajo, arriba);
export const prod = (abajo?: Entrada, arriba?: Entrada) => grande('∏', abajo, arriba);
export const integral = (abajo?: Entrada, arriba?: Entrada, s = '∫') => grande(s, abajo, arriba, 'costado');
export const mat = (filas: Entrada[][], o: { separador?: number; alin?: 'c' | 'l' | 'r'; chica?: boolean } = {}): Nodo =>
  ({ t: 'matriz', filas: filas.map((f) => f.map(nodo)), ...o });
export const casos = (...filas: [Entrada, Entrada?][]): Nodo =>
  ({ t: 'casos', filas: filas.map(([a, b]) => [nodo(a), b === undefined ? undefined : nodo(b)] as [Nodo, Nodo?]) });
export const acento = (a: Acento, base: Entrada, etiqueta?: Entrada): Nodo =>
  ({ t: 'acento', a, base: nodo(base), etiqueta: etiqueta === undefined ? undefined : nodo(etiqueta) });
export const apilar = (centro: Entrada, arriba?: Entrada, abajo?: Entrada): Nodo =>
  ({ t: 'apilar', centro: nodo(centro), arriba: arriba === undefined ? undefined : nodo(arriba), abajo: abajo === undefined ? undefined : nodo(abajo) });
export const flecha = (dir: DirFlecha, arriba?: Entrada, abajo?: Entrada): Nodo =>
  ({ t: 'flecha', dir, arriba: arriba === undefined ? undefined : nodo(arriba), abajo: abajo === undefined ? undefined : nodo(abajo) });
export const diagrama = (celdas: (Entrada | null)[][]): Nodo => ({ t: 'diagrama', celdas: celdas.map((f) => f.map((x) => (x === null ? null : nodo(x)))) });
export const color = (c: Color, x: Entrada): Nodo => ({ t: 'color', c, n: nodo(x) });
export const pizarra = (s: string): Nodo => ({ t: 'sem', k: 'conjunto-numerico', a: [], o: { s } });

/** Nodo semántico: lo resuelven las convenciones. */
export const sem = (k: string, a: Entrada[] = [], o?: Record<string, string | number | boolean>): Nodo => ({ t: 'sem', k, a: a.map(nodo), o });

/** Lista separada por comas. */
export function lista(...xs: Entrada[]): Nodo {
  const h: Nodo[] = [];
  xs.forEach((x, i) => {
    if (i) h.push(coma);
    h.push(nodo(x));
  });
  return { t: 'fila', h };
}

/** Recorre el árbol (sin entrar en los argumentos de los nodos semánticos ya resueltos). */
export function recorrer(x: Nodo, f: (x: Nodo) => void): void {
  f(x);
  const hijos: (Nodo | undefined | null)[] = [];
  switch (x.t) {
    case 'fila': hijos.push(...x.h); break;
    case 'ind': hijos.push(x.base, x.sub, x.sup, x.presub, x.presup); break;
    case 'frac': hijos.push(x.num, x.den); break;
    case 'raiz': hijos.push(x.rad, x.indice); break;
    case 'delim': hijos.push(x.cuerpo); break;
    case 'grande': hijos.push(x.abajo, x.arriba); break;
    case 'matriz': x.filas.forEach((r) => hijos.push(...r)); break;
    case 'casos': x.filas.forEach(([a, b]) => hijos.push(a, b)); break;
    case 'acento': hijos.push(x.base, x.etiqueta); break;
    case 'apilar': hijos.push(x.centro, x.arriba, x.abajo); break;
    case 'flecha': hijos.push(x.arriba, x.abajo); break;
    case 'diagrama': x.celdas.forEach((r) => hijos.push(...r)); break;
    case 'color': hijos.push(x.n); break;
    case 'sem': hijos.push(...x.a); break;
  }
  for (const h of hijos) if (h) recorrer(h, f);
}

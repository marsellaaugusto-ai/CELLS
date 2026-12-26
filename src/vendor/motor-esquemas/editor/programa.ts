// Modelo del editor de nodos: lo que la persona escribe (datos y ecuaciones como texto, y marcos
// Iterar) y cómo se convierte en una escena del motor, con los valores calculados en vivo.
// - Un dato es «x = 3» (con unidad opcional).
// - Una ecuación es «y = 2·x + 1»: sus entradas son las variables que usa; cada una se conecta sola
//   con el nodo que se llama igual, o con el que se le haya vinculado a mano.
// - Un marco Iterar contiene ecuaciones. Una ecuación de adentro que vuelve a calcular una variable que
//   viene de afuera es un estado: «x = (x + a/x)/2» adentro, con «x = 1» afuera como valor inicial.
//   Los nodos de afuera que usan «x» toman su valor final. El marco se detiene con su condición
//   («n = 1», mirada antes de cada vuelta), cuando los estados dejan de cambiar (tolerancia), cuando se
//   repiten (un ciclo) o al máximo. El valor inicial también se puede escribir en el marco, sin un nodo.
// - Un marco puede ir adentro de otro, y sus valores pueden ser números, complejos, listas, matrices,
//   fracciones, textos o VERDADERO/FALSO.

import type { Color, Nodo } from '../notacion/arbol';
import { fila, rel, sim, txt } from '../notacion/arbol';
import { aExpr, clave, proceso, valor, type Expr } from '../calculo/pasos';
import { comparar, distancia, esValorUtil, valorGeneral, type ValorCalculo } from '../calculo/general';
import { conCifras, esArreglo, esFraccion, partesDeComplejo, textoDeDimension, textoDeFraccion, type Elemento, type Valor } from '../tarjeta/valores';
import { expandir, type Elecciones } from '../notacion/convenciones';
import { FORMATO_AR, type FormatoNumero } from '../notacion/numeros';
import { asignarCapas } from '../tarjeta/capas';
import type { DatosEscena } from '../tarjeta/escena';
import { conVuelta, elementoDe, estadoActual, estadoFinal, historial, posicionDe, resultadosDe, salidaMarco, vueltaActual, type DatosMarco, type FaltaDeEstado } from '../tarjeta/marco';
import type { RecorridoMarco } from '../tarjeta/recorrido';
import { leerFormula, nombreEnTitulo, nombreLegible, simbolo, ErrorFormula, valorEscrito, type LecturaFormula } from './formula';

export interface NodoEditor {
  id: string;
  /** «x = 3» (un dato) o «y = 2·x + 1» (una ecuación) */
  texto: string;
  titulo?: string;
  unidad?: string;
  /**
   * Vínculos a mano: variable → id del nodo que la da (si no, se busca por nombre). También una salida de un
   * marco: su valor final («marco:x»), «marco:salida:vueltas», «marco:salida:motivo» o «marco:x:historial».
   */
  vinculos?: Record<string, string>;
  /**
   * Un nodo Alto: su texto es una condición («n = 1», «abs(x − 2) < 0,001»). Adentro de un marco se mira
   * antes de cada vuelta y, si se cumple, el marco para (varias se unen por «o»). Afuera de todo marco solo
   * dice si se cumple.
   */
  alto?: boolean;
  /** la tolerancia que muestra un nodo Alto */
  tolerancia?: number;
  /**
   * Un nodo «por tramos»: su texto es solo el nombre («y»), y su valor sale del primer tramo cuya
   * condición se cumple, o del «si no». Se escribe como unos casos.
   */
  tramos?: { casos: { valor: string; condicion: string }[]; siNo: string };
}

/** Una entrada del programa: un argumento (en orden, cuando otro lo llama como función), con su valor de prueba. */
export interface EntradaPrograma {
  nombre: string;
  /** el valor con que se prueba el programa en el editor */
  prueba?: ValorCalculo;
  unidad?: string;
  descripcion?: string;
}

/** Dónde va un nodo (o un marco) en el lienzo, guardado con el programa. */
export interface PosicionPrograma {
  x: number;
  y: number;
  ancho?: number;
  alto?: number;
}

export interface MarcoEditor {
  id: string;
  titulo?: string;
  /** las ecuaciones de adentro (por id), y los marcos que van adentro de este (también por id) */
  nodos: string[];
  /**
   * El valor inicial de un estado, escrito en el marco (por nombre del estado): un número, una fórmula
   * («a/2») o el nombre de otra variable («b»). Así no hace falta un nodo aparte que se llame igual.
   */
  iniciales?: Record<string, string>;
  /**
   * Los estados del marco, dichos por su nombre. No hace falta para los que se reconocen solos (lo que se
   * vuelve a calcular adentro y viene de afuera, o tiene su valor inicial). Uno sin valor inicial, o sin
   * ninguna ecuación adentro que lo calcule, se muestra incompleto y el marco no corre.
   */
  estados?: string[];
  /**
   * El nombre del número de vuelta, adentro del marco (por defecto, k). Con el nombre puesto acá (también
   * «k»), adentro siempre es la vuelta, aunque afuera haya otra variable que se llame igual.
   */
  vuelta?: string;
  /**
   * Se detiene cuando esto se cumple, mirado antes de cada vuelta: «n = 1», «abs(x − 2) < 0,001»,
   * «k > 10» (k es la vuelta, desde 0), «ES.PAR(n)» o, con el cálculo de la app, cualquier fórmula suya que
   * dé VERDADERO o FALSO.
   */
  condicion?: string;
  /** se detiene cuando ningún estado cambia más que esto */
  tolerancia?: number | null;
  /** el máximo de vueltas (100 si no se dice; hasta 1 000 000, `MAXIMO_DE_VUELTAS`) */
  maximo?: number;
  /**
   * Se detiene cuando los estados vuelven a valer lo mismo que en una vuelta anterior (motivo «ciclo»): de
   * ahí en más todo se repite. Si algo de adentro usa k, no se mira.
   */
  ciclo?: boolean;
  /**
   * Los nombres con que se usa afuera lo que sale del marco: sus vueltas, el motivo por el que paró, el
   * historial de un estado (la lista de sus valores) y el valor final de un estado, si no alcanza con el
   * nombre del estado (dos marcos con un estado «x»: { final: { x: 'x_1' } }).
   */
  salidas?: { vueltas?: string; motivo?: string; historial?: Record<string, string>; final?: Record<string, string> };
  /** Iterar (por defecto) o Para cada */
  tipo?: 'iterar' | 'paraCada';
  /**
   * Para cada: la lista que recorre. El nombre de una variable (un dato «N = [6; 7; 27]», una fórmula que da
   * una lista, la que sale de otro marco) o una fórmula («2·N»). De una matriz, recorre las filas
   * (o sus elementos: `recorre`).
   */
  lista?: string;
  /**
   * Para cada, con una matriz: una vuelta por fila (por defecto) o una por elemento, de a filas; así la que
   * sale tiene la misma forma que la que entra.
   */
  recorre?: 'filas' | 'elementos';
  /** Para cada: el nombre del elemento de cada vuelta (por defecto, x) */
  elemento?: string;
  /**
   * Para cada: el nombre de la posición del elemento, desde 1 (por defecto, i). Con el nombre puesto acá
   * (también «i»), adentro siempre es la posición, aunque afuera haya otra variable que se llame igual.
   */
  posicion?: string;
  /** Para cada: lo que se junta en la lista que sale: un nodo de adentro o una salida de un marco de adentro («it:n», «it:salida:vueltas»), por id */
  resultado?: string;
  /** Para cada: el nombre de la lista que sale, para usarla afuera (por defecto, el del resultado en mayúscula) */
  salida?: string;
  /** el gráfico del recorrido, al lado del marco: qué muestra (vacío: el primer estado según la vuelta) */
  recorrido?: RecorridoMarco;
}

/** Una salida del programa: un nombre y la variable que da su valor. */
export interface SalidaPrograma {
  nombre: string;
  variable: string;
  /**
   * De dónde sale, por id, si no alcanza con el nombre de una variable: un nodo o lo que sale de un marco
   * («it:n», «it:salida:vueltas», «it:n:historial», «cada:resultados»). Con esto, `variable` no se busca.
   */
  de?: string;
}

/** Versión del formato del programa (para guardarlo y volver a leerlo). */
export const VERSION_PROGRAMA = 1;

export interface Programa {
  /** versión del formato (VERSION_PROGRAMA) */
  version?: number;
  /** el nombre del programa (con el que lo llaman otros) y qué hace */
  nombre?: string;
  descripcion?: string;
  /** los argumentos del programa, en orden, aparte de los datos fijos (que son nodos) */
  entradas?: EntradaPrograma[];
  /** dónde va cada nodo y cada marco (por id), si se acomodaron a mano */
  posiciones?: Record<string, PosicionPrograma>;
  nodos: NodoEditor[];
  marcos?: MarcoEditor[];
  /** las salidas del programa, con nombre: píldoras al final de los cables */
  salidas?: SalidaPrograma[];
  /** valores de prueba para los datos (por nombre de variable): reemplazan el valor escrito */
  prueba?: Record<string, number>;
}

/** El programa como texto JSON, con su versión, para guardarlo (en el libro de la app, en un archivo). */
export function programaAJSON(p: Programa): string {
  return JSON.stringify({ ...p, version: VERSION_PROGRAMA });
}

/** Lee un programa guardado; si no tiene la forma de un programa, lanza ErrorFormula. */
export function programaDesdeJSON(texto: string): Programa {
  let x: unknown;
  try {
    x = JSON.parse(texto);
  } catch {
    throw new ErrorFormula('el programa guardado no es un JSON válido');
  }
  const p = x as Programa;
  if (!p || !Array.isArray(p.nodos) || p.nodos.some((n) => typeof n?.id !== 'string' || typeof n?.texto !== 'string')) throw new ErrorFormula('el programa guardado no tiene nodos con id y texto');
  if (p.version !== undefined && p.version > VERSION_PROGRAMA) throw new ErrorFormula(`el programa es de una versión más nueva (${p.version})`);
  if (p.entradas !== undefined && (!Array.isArray(p.entradas) || p.entradas.some((e) => typeof e?.nombre !== 'string'))) throw new ErrorFormula('las entradas del programa necesitan un nombre');
  if (p.posiciones !== undefined && (typeof p.posiciones !== 'object' || Object.values(p.posiciones).some((q) => typeof q?.x !== 'number' || typeof q?.y !== 'number'))) throw new ErrorFormula('las posiciones del programa necesitan x e y');
  return { ...p, version: VERSION_PROGRAMA };
}

export interface Problema {
  nodo: string;
  texto: string;
}

const PALETA: Color[] = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'];
/** el máximo de vueltas que se le puede poner a un marco */
export const MAXIMO_DE_VUELTAS = 1_000_000;
const MAXIMO = MAXIMO_DE_VUELTAS;
/** de cuántas vueltas se guarda lo que pasó, para recorrerlas y graficarlas (el resultado y el historial cuentan todas) */
const VUELTAS_GUARDADAS = 100_000;
/** entre todos los marcos (uno adentro de otro multiplica sus vueltas): más, y el editor no respondería */
const VUELTAS_EN_TOTAL = 1_000_000;

/** El texto de un nodo: el escrito, o el de sus tramos («y = tramos(v₁; c₁; …; si no)»). */
export function textoDeNodo(nd: NodoEditor): string {
  if (!nd.tramos) return nd.texto;
  const nombre = nd.texto.split('=')[0].trim() || 'y';
  return `${nombre} = tramos(${[...nd.tramos.casos.flatMap((c) => [c.valor, c.condicion]), nd.tramos.siNo].join('; ')})`;
}

/**
 * Lo que una app con su propio cálculo le da al editor: cómo leer una fórmula (sus fórmulas, en su
 * idioma, con sus funciones) y cómo calcular un nodo (con complejos, o llamando a otros programas).
 */
export interface CalculoDeAfuera {
  /** lee «nombre = fórmula» como `leerFormula` (misma firma) */
  leer?: typeof leerFormula;
  /**
   * El valor de un nodo, con los valores de sus variables por nombre. undefined: que calcule el motor.
   * También se usa adentro de los marcos, vuelta a vuelta, y para lo escrito en un marco: cada lado de su
   * condición (o la condición entera, si no tiene una relación), los valores iniciales y la lista. Ahí el
   * nodo llega con un id propio («condición:…», «inicial:…», «lista:…») y la fórmula sola, sin «nombre =».
   * El valor puede ser cualquiera: un número, un complejo, una lista, una matriz, un texto, VERDADERO/FALSO o
   * una fracción exacta ({ num: 1, den: 3 }), que pasa entera de un nodo a otro.
   */
  calcular?: (nodo: NodoEditor, valores: Record<string, ValorCalculo>) => ValorCalculo | null | undefined;
}

/** Color de cada variable: por orden de aparición, sin repetir mientras alcance la paleta. */
export function coloresDe(p: Programa, leer: typeof leerFormula = leerFormula): Record<string, Color> {
  const out: Record<string, Color> = {};
  let k = 0;
  for (const e of p.entradas ?? []) if (!(e.nombre in out)) out[e.nombre] = PALETA[k++ % PALETA.length];
  for (const nd of p.nodos) {
    let nombres: string[] = [];
    try {
      const l = leer(textoDeNodo(nd));
      nombres = [...(l.nombre ? [l.nombre] : []), ...l.variables];
    } catch {
      /* una fórmula mal escrita no recibe colores */
    }
    for (const x of nombres) if (!(x in out)) out[x] = PALETA[k++ % PALETA.length];
  }
  return out;
}

export interface Resultado {
  escena: DatosEscena;
  valores: Record<string, number>;
  /** todos los valores calculados, por id: también los que no son un número (complejos, listas, matrices, textos, VERDADERO/FALSO) */
  resultados: Record<string, ValorCalculo>;
  problemas: Problema[];
  /** los estados a los que les falta algo, por marco: el marco no corrió */
  incompletos: Record<string, { estado: string; falta: FaltaDeEstado[] }[]>;
  /**
   * De dónde sale una variable (el id de una entrada, un nodo, un registro o una salida de un marco; null: de
   * ningún lado), usada en un nodo (su id) o en lo escrito en un marco: «condición:it», «inicial:it:x»,
   * «lista:cada»; o en una salida del programa, «salida:nombre».
   */
  fuenteDe: (donde: string, variable: string) => string | null;
}

const esLista = (x: ValorCalculo): x is Elemento[] => Array.isArray(x) && !Array.isArray(x[0]);
/** un valor escrito, como lo muestra un dato */
const comoDato = (x: ValorCalculo): Valor => (typeof x === 'boolean' ? (x ? 'VERDADERO' : 'FALSO') : x);
/** un valor calculado, como lo muestra una tarjeta (undefined: no se pudo calcular) */
const aValor = (x: ValorCalculo | null, cifras = 6): Valor | undefined => (x === null || !esValorUtil(x) ? undefined : conCifras(comoDato(x), cifras));

/** Una condición escrita: dos expresiones y una relación, o una sola que dé VERDADERO o FALSO. */
export interface Condicion {
  izq: LecturaFormula;
  /** null: la condición entera está en `izq` («ES.PAR(n)») */
  der: LecturaFormula | null;
  /** '' si no hay relación */
  rel: string;
  nodo: Nodo;
  /** cada lado, como está escrito (para el cálculo de la app) */
  textos: [string, string];
}
const RELACIONES = ['<=', '>=', '≤', '≥', '≠', '<>', '<', '>', '='];
/** dónde está la relación de una condición, afuera de todo paréntesis y de las comillas */
function partirCondicion(texto: string): [string, string, string] | null {
  let nivel = 0;
  let comillas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (c === '"') comillas = !comillas;
    if (comillas) continue;
    if ('([{'.includes(c)) nivel++;
    else if (')]}'.includes(c)) nivel--;
    else if (nivel === 0 && i > 0) {
      const r = RELACIONES.find((x) => texto.startsWith(x, i));
      if (r) return [texto.slice(0, i), r, texto.slice(i + r.length)];
    }
  }
  return null;
}
type MapaDeCondicion = (nombre: string, s: Nodo, lado: 'izq' | 'der') => Nodo;
export function leerCondicionPropia(texto: string, colores: Record<string, string> = {}, mapa?: MapaDeCondicion, leer: typeof leerFormula = leerFormula): Condicion {
  const partes = partirCondicion(texto);
  if (partes) {
    const [a, r, b] = partes;
    const izq = leer(a, colores, mapa);
    const der = leer(b, colores, mapa);
    const s = r === '<=' ? '≤' : r === '>=' ? '≥' : r === '<>' ? '≠' : r;
    return { izq, der, rel: s, nodo: fila(izq.derecha, rel(s), der.derecha), textos: [a.trim(), b.trim()] };
  }
  // sin relación: una función que da VERDADERO o FALSO. Las de par e impar las lee el motor; otra, la app
  const par = /^\s*es\.?(im)?par\s*\(([\s\S]*)\)\s*$/i.exec(texto);
  if (par && leer === leerFormula) {
    const adentro = leer(par[2], colores, mapa);
    const izq = leer(`(${par[2]}) mod 2`, colores, mapa);
    const der = leer(par[1] ? '1' : '0', colores, mapa);
    return { izq, der, rel: '=', nodo: fila(adentro.derecha, txt(par[1] ? ' es impar' : ' es par')), textos: [`(${par[2]}) mod 2`, par[1] ? '1' : '0'] };
  }
  if (leer !== leerFormula || /^\s*[^\W\d]\w*\s*$/u.test(texto)) {
    const izq = leer(texto, colores, mapa);
    return { izq, der: null, rel: '', nodo: izq.derecha, textos: [texto.trim(), ''] };
  }
  throw new ErrorFormula('la condición necesita una relación: =, <, >, ≤, ≥ o ≠ (o ES.PAR(n), ES.IMPAR(n))');
}

/** Lee una condición escrita: «n = 1», «abs(x − 2) < 0,001», «ES.PAR(n)». */
export const leerCondicion = leerCondicionPropia;

/** si el resultado de una condición sin relación vale como VERDADERO */
const esCierto = (x: ValorCalculo) => (typeof x === 'string' ? /^(verdadero|true)$/i.test(x.trim()) : typeof x === 'number' ? Number.isFinite(x) && x !== 0 : x === true);
/** los valores de cada vuelta juntos: una lista (de números, textos, complejos o fracciones), una matriz (si cada uno es una lista del mismo largo) o, si no, escritos */
function juntar(xs: ValorCalculo[]): ValorCalculo {
  // (VERDADERO y FALSO valen 1 y 0 entre números; entre textos, se escriben)
  const conTextos = xs.some((x) => typeof x === 'string');
  const como = xs.map((x) => (typeof x !== 'boolean' ? x : conTextos ? (comoDato(x) as string) : Number(x)));
  if (como.every((x): x is Elemento => !Array.isArray(x))) return como;
  if (como.every(esLista) && como.every((x) => x.length === (como[0] as Elemento[]).length)) return como;
  const escrito = (x: ValorCalculo): string => {
    const v = conCifras(comoDato(x), 6);
    const n = (y: number) => String(y).replace('.', ',').replace('-', '−');
    if (esFraccion(v)) return textoDeFraccion(v);
    if (typeof v === 'string') return v;
    if (esArreglo(v)) return `(${textoDeDimension(v)})`;
    if (typeof v === 'number') return Number.isFinite(v) ? n(v) : '—';
    const { texto, conI } = partesDeComplejo(v, n);
    return `${texto}${conI ? 'i' : ''}`;
  };
  // (de una lista larga, los primeros y el último: es para leerla, no para seguir calculando)
  return `[${(xs.length > 6 ? [...xs.slice(0, 4).map(escrito), '…', escrito(xs[xs.length - 1])] : xs.map(escrito)).join('; ')}]`;
}
/** los elementos que recorre un Para cada: los de una lista, los de una matriz de una fila o una columna, o las filas de una matriz */
function elementosDe(x: ValorCalculo, porElemento = false): (Elemento | Elemento[])[] | null {
  if (!Array.isArray(x)) return null;
  if (esLista(x)) return x;
  const m = x as Elemento[][];
  if (porElemento) return m.flat();
  if (m.every((f) => f.length === 1)) return m.map((f) => f[0]);
  return m.length === 1 ? m[0] : m;
}

/**
 * Convierte el programa en una escena: datos, tarjetas, marcos y conexiones, con los valores calculados.
 * Si dos nodos se necesitan entre sí fuera de un marco (un ciclo), lanza ErrorFormula: para repetir un
 * cálculo está el marco Iterar.
 *
 * Los marcos pueden ir uno adentro de otro: cada uno corre entero en cada vuelta del que lo contiene. Lo que
 * se ve de un marco de adentro (sus vueltas, sus valores) es lo de su última corrida.
 */
export function aEscena(p0: Programa, elecciones: Elecciones = {}, formato: FormatoNumero = FORMATO_AR, afuera: CalculoDeAfuera = {}): Resultado {
  // los nodos por tramos se leen como su texto con casos
  const p: Programa = { ...p0, nodos: p0.nodos.map((nd) => (nd.tramos ? { ...nd, texto: textoDeNodo(nd) } : nd)) };
  const leer = afuera.leer ?? leerFormula;
  const leerCond = (texto: string, colores: Record<string, string> = {}, mapa?: MapaDeCondicion) => leerCondicionPropia(texto, colores, mapa, leer);
  const colores = coloresDe(p, leer);
  const problemas: Problema[] = [];
  const avisar = (nodo: string, texto: string) => {
    if (!problemas.some((x) => x.nodo === nodo && x.texto === texto)) problemas.push({ nodo, texto });
  };
  const mensajeDe = (e: unknown) => (e instanceof Error ? e.message : 'no se entiende');

  // ---------------------------------------------------------------- lectura
  const nodos = new Map(p.nodos.map((nd) => [nd.id, nd]));
  const leidos = new Map<string, LecturaFormula>();
  // los nodos Alto son condiciones, no ecuaciones: se leen aparte
  const altos = new Map<string, Condicion>();
  for (const nd of p.nodos) {
    try {
      if (nd.alto) altos.set(nd.id, leerCond(nd.texto, colores));
      else leidos.set(nd.id, leer(nd.texto, colores));
    } catch (e) {
      avisar(nd.id, nd.alto ? `condición de alto: ${mensajeDe(e)}` : e instanceof Error ? e.message : 'no se pudo leer');
    }
  }
  const nombreDe = (id: string) => leidos.get(id)?.nombre ?? null;

  // ---------------------------------------------------------------- marcos, uno adentro de otro
  type Marco = MarcoEditor & { altos: string[]; hijos: Marco[]; padre: Marco | null };
  const marcos: Marco[] = (p.marcos ?? []).map((m) => ({ ...m, nodos: [], altos: [], hijos: [], padre: null }));
  const marcoPorId = new Map(marcos.map((m) => [m.id, m]));
  /** en qué marco está cada nodo y cada marco (null: afuera de todos) */
  const padreDe = new Map<string, Marco>();
  for (const [i, m] of marcos.entries()) {
    for (const id of p.marcos![i].nodos) {
      if (padreDe.has(id)) continue; // (un nodo va en un marco solo: el primero que lo nombra)
      const hijo = marcoPorId.get(id);
      if (hijo) {
        // un marco no puede terminar adentro de sí mismo
        let x: Marco | null = m;
        while (x && x !== hijo) x = x.padre;
        if (x) continue;
        hijo.padre = m;
        m.hijos.push(hijo);
      } else if (leidos.has(id)) m.nodos.push(id);
      else if (altos.has(id)) m.altos.push(id);
      else continue;
      padreDe.set(id, m);
    }
  }
  const esParaCada = (m: Marco) => m.tipo === 'paraCada';
  const elementoDeMarco = (m: Marco) => m.elemento ?? 'x';
  const tituloDe = (m: Marco) => m.titulo ?? (esParaCada(m) ? 'Para cada' : 'Iterar');

  // ---------------------------------------------------------------- quién da cada nombre
  /** los nodos que dan cada nombre, en cada ámbito (afuera, o adentro de un marco) */
  const base = new Map<Marco | null, Map<string, string>>([[null, new Map()], ...marcos.map((m): [Marco, Map<string, string>] => [m, new Map()])]);
  const idEntrada = (nombre: string) => `entrada:${nombre}`;
  for (const en of p.entradas ?? []) base.get(null)!.set(en.nombre, idEntrada(en.nombre));
  for (const nd of p.nodos) {
    const nombre = nombreDe(nd.id);
    if (!nombre) continue;
    const m = padreDe.get(nd.id) ?? null;
    if (!m && base.get(null)!.has(nombre)) avisar(nd.id, `«${nombre}» ya está definido en otro nodo: si querés que se vuelva a calcular vuelta tras vuelta, metelo en un marco Iterar (clic derecho)`);
    else base.get(m)!.set(nombre, nd.id);
  }
  /** los nombres que la persona les puso a las salidas de un marco (sus vueltas, el motivo, un historial, un valor final) */
  const conNombre = (m: Marco): [string, string][] => {
    const s = m.salidas ?? {};
    const res: [string | undefined, string][] = [[s.vueltas, salidaMarco(m.id, 'vueltas')], [s.motivo, salidaMarco(m.id, 'motivo')]];
    for (const [x, nombre] of Object.entries(s.historial ?? {})) res.push([nombre, historial(m.id, x)]);
    for (const [x, nombre] of Object.entries(s.final ?? {})) res.push([nombre, estadoFinal(m.id, x)]);
    return res.filter((e): e is [string, string] => !!e[0]);
  };
  const salidaDeMarco = (m: Marco) => m.salida ?? (m.resultado ? (nombreDe(m.resultado) ?? 'R').toUpperCase() : 'R');
  const estados = new Map<Marco, string[]>(marcos.map((m) => [m, []]));
  /** los valores finales de un marco, con el nombre de sus estados */
  const finalesDe = (m: Marco): [string, string][] => estados.get(m)!.map((x) => [x, estadoFinal(m.id, x)]);
  const hijosDe = (m: Marco | null) => (m ? m.hijos : marcos.filter((x) => !x.padre));
  /** si adentro de `m` se ve, desde afuera de él, algo que se llama así */
  const visible = (m: Marco, x: string): boolean => {
    for (let [desde, s] = [m, m.padre] as [Marco, Marco | null]; ; [desde, s] = [s, s.padre]) {
      if (base.get(s)!.has(x) || s?.iniciales?.[x] !== undefined || (s && (esParaCada(s) ? s.posicion : s.vuelta) === x) || s?.estados?.includes(x) || (s && esParaCada(s) && x === elementoDeMarco(s))) return true;
      for (const h of hijosDe(s)) if (h !== desde && (h.iniciales?.[x] !== undefined || conNombre(h).some(([n]) => n === x) || (esParaCada(h) && salidaDeMarco(h) === x))) return true;
      if (!s) return false;
    }
  };
  // estados de cada marco: lo que se vuelve a calcular adentro (en un nodo o en un marco de adentro) y viene
  // de afuera, o tiene su valor inicial escrito en el marco
  const profundidad = (m: Marco): number => (m.padre ? profundidad(m.padre) + 1 : 0);
  for (const m of [...marcos].sort((a, b) => profundidad(b) - profundidad(a))) {
    if (esParaCada(m)) continue;
    const calculados = [...m.nodos.map(nombreDe).filter((x): x is string => !!x), ...m.hijos.flatMap((h) => finalesDe(h).map(([x]) => x))];
    // (los dichos en el marco, y uno con valor inicial, son estados aunque les falte lo demás)
    const nombres = [...new Set([...(m.estados ?? []), ...calculados.filter((x) => visible(m, x)), ...Object.keys(m.iniciales ?? {})])];
    estados.set(m, nombres);
    if (!nombres.length) avisar(m.id, `el marco «${m.titulo ?? 'Iterar'}» no tiene estados: adentro tiene que haber una ecuación que vuelva a calcular una variable de afuera (como x = (x + a/x)/2, con x = 1 afuera) o con su valor inicial escrito en el marco`);
  }
  /** lo que dan los marcos que están en un ámbito, por nombre */
  type Dado = { de: string; marco: Marco; propio: boolean };
  const dados = new Map<Marco | null, Map<string, Dado[]>>();
  for (const s of [null, ...marcos]) {
    const x = new Map<string, Dado[]>();
    const sumar = (nombre: string, d: Dado) => x.set(nombre, [...(x.get(nombre) ?? []), d]);
    for (const m of hijosDe(s)) {
      if (esParaCada(m)) sumar(salidaDeMarco(m), { de: resultadosDe(m.id), marco: m, propio: true });
      for (const [nombre, de] of finalesDe(m)) sumar(nombre, { de, marco: m, propio: false });
      for (const [nombre, de] of conNombre(m)) sumar(nombre, { de, marco: m, propio: true });
    }
    dados.set(s, x);
  }

  // ---------------------------------------------------------------- de dónde sale cada variable
  /** dónde vive cada valor que se puede usar: el marco que lo contiene (null: afuera) */
  const vive = new Map<string, Marco | null>();
  for (const en of p.entradas ?? []) vive.set(idEntrada(en.nombre), null);
  for (const nd of p.nodos) if (!nd.alto) vive.set(nd.id, padreDe.get(nd.id) ?? null);
  /** qué marco da cada valor que sale de un marco */
  const loDa = new Map<string, Marco>();
  for (const m of marcos) {
    for (const x of [vueltaActual(m.id), elementoDe(m.id), posicionDe(m.id), ...estados.get(m)!.map((e) => estadoActual(m.id, e))]) vive.set(x, m);
    for (const x of [salidaMarco(m.id, 'vueltas'), salidaMarco(m.id, 'motivo'), resultadosDe(m.id), ...estados.get(m)!.flatMap((e) => [estadoFinal(m.id, e), historial(m.id, e)])]) {
      vive.set(x, m.padre);
      loDa.set(x, m);
    }
  }
  /** la variable `x` vista desde el ámbito `s`, sin contar el nodo `propio` ni el marco `sinMarco` (de donde se viene) */
  function buscar(s: Marco | null, x: string, propio: string, sinMarco: Marco | null, inicial = false): string | null {
    for (let [desde, a] = [sinMarco, s]; ; [desde, a] = [a, a.padre]) {
      if (a && estados.get(a)!.includes(x)) return estadoActual(a.id, x);
      const nodo = base.get(a)!.get(x);
      const deMarcos = (dados.get(a)!.get(x) ?? []).filter((d) => d.marco !== desde);
      // el valor inicial de un estado es el del nodo, no el que da otro marco que parte del mismo nodo
      if (inicial && nodo && nodo !== propio) return nodo;
      if (deMarcos.length) {
        const d = deMarcos.filter((y) => y.propio).pop() ?? deMarcos[deMarcos.length - 1];
        if (!d.propio && deMarcos.length > 1) avisar(propio, `«${x}» sale de ${deMarcos.length} marcos (${deMarcos.map((y) => `«${tituloDe(y.marco)}»`).join(', ')}): se usa el del último. Para elegir, ponele un nombre a cada valor final (clic derecho en el marco) o vinculá la variable a mano`);
        return d.de;
      }
      if (nodo && nodo !== propio) return nodo;
      // Para cada: el elemento y su posición; Iterar: la vuelta k (si nadie más se llama así)
      if (a && esParaCada(a) && x === elementoDeMarco(a)) return elementoDe(a.id);
      if (a && esParaCada(a) && x === (a.posicion ?? 'i') && (a.posicion || !visible(a, 'i'))) return posicionDe(a.id);
      if (a && !esParaCada(a) && x === (a.vuelta ?? 'k') && (a.vuelta || !visible(a, 'k'))) return vueltaActual(a.id);
      if (!a) return null;
    }
  }
  const fuente = (nd: { id: string; vinculos?: Record<string, string> }, x: string): string | null => {
    const manual = nd.vinculos?.[x];
    if (manual && vive.has(manual)) return manual;
    return buscar(padreDe.get(nd.id) ?? null, x, nd.id, null);
  };

  /** de dónde sale una salida del programa: lo elegido por id (algo de afuera de los marcos) o la variable */
  const fuenteDeSalida = (s: SalidaPrograma) => (s.de !== undefined ? (vive.get(s.de) === null ? s.de : null) : fuente({ id: `salida:${s.nombre}` }, s.variable));

  // ---------------------------------------------------------------- lo escrito en un marco
  /** un valor inicial o una lista escritos en un marco: un nombre (sale de ahí, con su cable) o una fórmula */
  interface Escrito {
    /** si es el nombre de una variable, de dónde sale */
    de?: string;
    nombre?: string;
    /** el id con que se calcula, y el texto (si es un número o una fórmula) */
    id: string;
    texto: string;
    l?: LecturaFormula;
    usa: { variable: string; de: string | null }[];
  }
  const escrito = (m: Marco, id: string, texto: string, que: string): Escrito | null => {
    let l: LecturaFormula;
    try {
      l = leer(texto, colores);
    } catch (e) {
      avisar(m.id, `${que}: ${mensajeDe(e)}`);
      return null;
    }
    const de = (x: string) => {
      const f = buscar(m.padre, x, m.id, m, true);
      if (!f) avisar(m.id, `${que}: «${x}» no está definida afuera del marco`);
      return f;
    };
    const nombre = texto.trim();
    if (l.variables.length === 1 && l.variables[0] === nombre) return { id, texto, nombre, de: de(nombre) ?? undefined, usa: [] };
    return { id, texto, l, usa: l.variables.map((variable) => ({ variable, de: de(variable) })) };
  };
  const iniciales = new Map<Marco, Map<string, Escrito>>();
  const listasDe = new Map<Marco, Escrito>();
  for (const m of marcos) {
    if (esParaCada(m)) {
      const l = m.lista?.trim() ? escrito(m, `lista:${m.id}`, m.lista, 'la lista del marco') : null;
      if (l) listasDe.set(m, l);
      continue;
    }
    iniciales.set(m, new Map(estados.get(m)!.flatMap((x): [string, Escrito][] => {
      const texto = m.iniciales?.[x];
      if (texto === undefined) return [[x, { id: '', texto: x, nombre: x, de: buscar(m.padre, x, m.id, m, true) ?? undefined, usa: [] }]];
      const e = escrito(m, `inicial:${m.id}:${x}`, texto, `el valor inicial de «${x}»`);
      return e ? [[x, e]] : [];
    })));
  }
  /** quién da el valor nuevo de un estado: un nodo de adentro o un marco de adentro (undefined: nadie) */
  const nuevoDeEstado = (m: Marco, x: string): string | undefined => {
    const h = [...m.hijos].reverse().find((y) => estados.get(y)!.includes(x));
    return h ? estadoFinal(h.id, x) : base.get(m)!.get(x);
  };
  /** lo que le falta a cada estado para que su marco pueda correr */
  const incompletos: Resultado['incompletos'] = {};
  for (const m of marcos) {
    for (const x of estados.get(m)!) {
      const e = iniciales.get(m)?.get(x);
      const falta: FaltaDeEstado[] = [...(!e || (!e.l && !e.de) ? ['inicial' as const] : []), ...(nuevoDeEstado(m, x) ? [] : ['siguiente' as const])];
      if (!falta.length) continue;
      (incompletos[m.id] ??= []).push({ estado: x, falta });
      const que = [...(falta.includes('inicial') ? [`su valor inicial (un dato «${x} = …» afuera, o escrito en el marco)`] : []), ...(falta.includes('siguiente') ? [`el valor de la vuelta siguiente (una ecuación «${x} = …» adentro)`] : [])];
      avisar(m.id, `en el marco «${tituloDe(m)}», al estado «${x}» le falta ${que.join(' y ')}`);
    }
  }
  const usosDe = (e: Escrito) => [...(e.de ? [e.de] : []), ...e.usa.flatMap((u) => (u.de ? [u.de] : []))];
  const condiciones = new Map<Marco, Condicion>();
  for (const m of marcos) {
    if (esParaCada(m) || !m.condicion?.trim()) continue;
    try {
      condiciones.set(m, leerCond(m.condicion, colores));
    } catch (e) {
      avisar(m.id, `condición del marco: ${mensajeDe(e)}`);
    }
  }
  const variablesDe = (c: Condicion) => [...new Set([...c.izq.variables, ...(c.der?.variables ?? [])])];
  /** las variables de la condición de un marco se buscan desde adentro de él (sus estados, su vuelta k) */
  const fuenteDeCondicion = (m: Marco, x: string) => buscar(m, x, m.id, null);

  // ---------------------------------------------------------------- el orden de cálculo de cada ámbito
  /** el nodo o el marco de `s` que da un valor (null: viene de más afuera, o es de `s` mismo) */
  const unidadEn = (s: Marco | null, de: string): string | null => {
    const da = loDa.get(de);
    let id = da ? da.id : de;
    let donde: Marco | null | undefined = da ? da.padre : vive.get(de);
    if (donde === undefined) return null;
    if (!da && !nodos.has(de) && donde === s) return null; // un registro del propio marco, o una entrada
    while (donde !== s) {
      if (!donde) return null;
      id = donde.id;
      donde = donde.padre;
    }
    return id;
  };
  /** todo lo que usa un nodo o un marco (con lo de adentro) */
  const usosDeUnidad = (id: string): string[] => {
    const m = marcoPorId.get(id);
    const nn = (xs: (string | null)[]) => xs.filter((x): x is string => !!x);
    if (!m) {
      const nd = nodos.get(id)!;
      const c = altos.get(id);
      const l = leidos.get(id);
      if (!c && (!l || valorEscrito(l) !== undefined)) return [];
      return nn((c ? variablesDe(c) : l!.variables).map((x) => fuente(nd, x)));
    }
    return [
      ...[...(iniciales.get(m)?.values() ?? [])].flatMap(usosDe), ...(listasDe.has(m) ? usosDe(listasDe.get(m)!) : []),
      ...(condiciones.has(m) ? nn(variablesDe(condiciones.get(m)!).map((x) => fuenteDeCondicion(m, x))) : []),
      ...[...m.nodos, ...m.altos, ...m.hijos.map((h) => h.id)].flatMap(usosDeUnidad),
    ];
  };
  const ordenDe = new Map<Marco | null, string[]>();
  for (const s of [null, ...marcos]) {
    const unidades = [...(s ? s.nodos : p.nodos.filter((nd) => leidos.has(nd.id) && !padreDe.has(nd.id)).map((nd) => nd.id)), ...hijosDe(s).map((m) => m.id)];
    const aristas = unidades.flatMap((a) => [...new Set(usosDeUnidad(a).map((x) => unidadEn(s, x)))].filter((de): de is string => !!de && de !== a && unidades.includes(de)).map((de) => ({ de, a })));
    try {
      const capa = asignarCapas(unidades, aristas);
      ordenDe.set(s, [...unidades].sort((a, b) => capa.get(a)! - capa.get(b)!));
    } catch {
      if (!s) throw new ErrorFormula('eso forma un ciclo (un nodo termina dependiendo de sí mismo): para repetir un cálculo usá un marco Iterar');
      avisar(s.id, `adentro del marco «${tituloDe(s)}» hay nodos que se necesitan entre sí en la misma vuelta: para usar el valor de la vuelta anterior, uno tiene que ser un estado (con su valor inicial)`);
      ordenDe.set(s, unidades);
    }
  }

  // ---------------------------------------------------------------- cálculo
  /** todos los valores, por id: datos, nodos, registros y salidas de los marcos (los de adentro, los de la última vuelta) */
  const vals = new Map<string, ValorCalculo>();
  const valorDe = (id: string | null): ValorCalculo => (id === null ? NaN : vals.get(id) ?? NaN);
  const claveDe = (nombre: string) => clave(expandir(simbolo(nombre), elecciones));
  /** una fórmula compilada, con las variables por su clave (null: no se puede calcular con el motor) */
  const compilar = (l: LecturaFormula): { expr: Expr; claves: Record<string, string> } | null => {
    try {
      const claves = Object.fromEntries(l.variables.map((x) => [x, claveDe(x)]));
      const secuencias = l.variables.map((x) => expandir(simbolo(x), elecciones)).filter((s): s is Extract<Nodo, { t: 'fila' }> => s.t === 'fila' && s.h.length > 1).map((s) => s.h);
      return { expr: aExpr(expandir(l.derecha, elecciones), new Set(Object.values(claves)), secuencias), claves };
    } catch {
      return null;
    }
  };
  /** una fórmula lista para calcular muchas veces: con el cálculo de la app, si lo da; si no, con el del motor */
  const calculador = (nd: NodoEditor, l: LecturaFormula, de: (x: string) => string | null): (() => ValorCalculo) => {
    const fijo = valorEscrito(l);
    if (fijo !== undefined) return () => fijo;
    const entradas = l.variables.map((x): [string, string | null] => [x, de(x)]);
    let c: ReturnType<typeof compilar> | undefined;
    return () => {
      const xs = entradas.map(([x, id]): [string, ValorCalculo] => [x, valorDe(id)]);
      if (afuera.calcular) {
        const r = afuera.calcular(nd, Object.fromEntries(xs));
        if (r === null) return NaN;
        if (r !== undefined) return r;
      }
      c ??= compilar(l);
      if (!c) return NaN;
      try {
        if (xs.every(([, v]) => typeof v === 'number')) {
          const r = valor(c.expr, Object.fromEntries(xs.map(([x, v]) => [c!.claves[x], v as number])));
          if (Number.isFinite(r)) return r;
        }
        return valorGeneral(c.expr, Object.fromEntries(xs.map(([x, v]) => [c!.claves[x], v])));
      } catch {
        return NaN;
      }
    };
  };
  const escena: DatosEscena = { datos: [], tarjetas: [], marcos: [] };
  const calculadores = new Map<string, () => ValorCalculo>();
  /** un nodo de adentro de un marco, en esta vuelta (la primera vez avisa las variables que no están conectadas) */
  const calcularNodo = (id: string): ValorCalculo => {
    let f = calculadores.get(id);
    if (!f) {
      const nd = nodos.get(id)!;
      const l = leidos.get(id)!;
      if (valorEscrito(l) === undefined) for (const x of l.variables) if (!fuente(nd, x)) avisar(id, `«${x}» no está conectada: escribí un dato «${x} = …» o vinculala a mano`);
      f = calculador(nd, l, (x) => fuente(nd, x));
      calculadores.set(id, f);
    }
    return f();
  };
  const calcularEscrito = (e: Escrito): ValorCalculo => {
    if (!e.l) return valorDe(e.de ?? null);
    let f = calculadores.get(e.id);
    if (!f) {
      f = calculador({ id: e.id, texto: e.texto }, e.l, (x) => e.usa.find((u) => u.variable === x)?.de ?? null);
      calculadores.set(e.id, f);
    }
    return f();
  };
  /** una condición, lista para mirarla en cada vuelta: cada lado se calcula aparte (la app nunca recibe «n = 1», que leería como un dato) */
  const mirador = (id: string, c: Condicion, de: (x: string) => string | null): (() => boolean) => {
    if (!c.der) {
      const f = calculador({ id: `condición:${id}`, texto: c.textos[0] }, c.izq, de);
      return () => esCierto(f());
    }
    const f = calculador({ id: `condición:${id}:izq`, texto: c.textos[0] }, c.izq, de);
    const g = calculador({ id: `condición:${id}:der`, texto: c.textos[1] }, c.der, de);
    return () => {
      const [a0, b0] = [f(), g()];
      if ((typeof a0 !== 'number' && typeof a0 !== 'boolean') || (typeof b0 !== 'number' && typeof b0 !== 'boolean')) return esValorUtil(a0) && esValorUtil(b0) && comparar(c.rel, a0, b0);
      const [a, b] = [Number(a0), Number(b0)];
      switch (c.rel) {
        case '=': return Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b));
        case '<': return a < b;
        case '>': return a > b;
        case '≤': return a <= b;
        case '≥': return a >= b;
        default: return a !== b;
      }
    };
  };

  /** cómo terminó la última corrida de cada marco */
  interface Corrida {
    vueltas: number;
    motivo: string;
    estados: Record<string, ValorCalculo>[];
    tarjetas: Record<string, ValorCalculo>[];
    elementos?: (Elemento | Elemento[])[];
  }
  const corridas = new Map<Marco, Corrida>();
  /** las vueltas que quedan entre todos los marcos: uno adentro de otro las multiplica */
  let quedan = VUELTAS_EN_TOTAL;
  const seAcabaron = () => {
    if (quedan-- > 0) return false;
    avisar(marcos[0].id, `los marcos dieron ${VUELTAS_EN_TOTAL.toLocaleString('es-AR')} vueltas entre todos y se cortaron: bajá el máximo de vueltas`);
    return true;
  };
  const fijarUnidad = (id: string) => {
    const m = marcoPorId.get(id);
    if (m) correr(m);
    else vals.set(id, calcularNodo(id));
  };
  /** el valor de cada tarjeta de adentro en esta vuelta */
  const foto = (m: Marco) => Object.fromEntries(m.nodos.map((id) => [id, valorDe(id)]));
  const miradores = new Map<Marco, (() => boolean)[]>();
  const mirarK = new Map<Marco, boolean>();
  /** si algo de adentro (o la condición) usa el número de vuelta */
  const usaK = (m: Marco): boolean => {
    let r = mirarK.get(m);
    if (r === undefined) {
      r = usosDeUnidad(m.id).includes(vueltaActual(m.id));
      mirarK.set(m, r);
    }
    return r;
  };
  function correr(m: Marco) {
    // lo de adentro de una corrida anterior no se ve en esta
    for (const id of m.nodos) vals.delete(id);
    if (esParaCada(m)) correrParaCada(m);
    else correrIterar(m);
  }
  function correrParaCada(m: Marco) {
    const e = listasDe.get(m);
    const lista = e ? calcularEscrito(e) : NaN;
    const elementos = elementosDe(lista, m.recorre === 'elementos');
    if (!elementos && (!e || !e.nombre || e.de)) avisar(m.id, m.lista ? `«${m.lista}» no es una lista: escribí un dato como «${/^\w+$/u.test(m.lista) ? m.lista : 'N'} = [6; 7; 27]»` : 'el marco Para cada necesita una lista (clic derecho en el marco)');
    const deResultado = m.resultado && vive.has(m.resultado) ? m.resultado : null;
    const juntados: ValorCalculo[] = [];
    const tarjetas: Corrida['tarjetas'] = [];
    for (const [j, x] of (elementos ?? []).entries()) {
      if (seAcabaron()) break;
      vals.set(elementoDe(m.id), x);
      vals.set(posicionDe(m.id), j + 1);
      for (const id of m.nodos) vals.delete(id);
      ordenDe.get(m)!.forEach(fijarUnidad);
      tarjetas.push(foto(m));
      if (deResultado) juntados.push(valorDe(deResultado));
    }
    if (deResultado) {
      const juntos = juntar(juntados);
      // de una matriz recorrida por elementos sale otra con la misma forma (si se la recorrió entera y cada vuelta dio un solo valor)
      const forma = m.recorre === 'elementos' && Array.isArray(lista) && !esLista(lista) && esLista(juntos) && juntos.length === elementos?.length ? (lista as Elemento[][]).map((f) => f.length) : null;
      let desde = 0;
      vals.set(resultadosDe(m.id), forma ? forma.map((n) => (juntos as Elemento[]).slice(desde, (desde += n))) : juntos);
    }
    corridas.set(m, { vueltas: tarjetas.length, motivo: 'lista recorrida', estados: tarjetas.map(() => ({})), tarjetas, elementos: elementos ?? undefined });
  }
  function correrIterar(m: Marco) {
    // vueltas hasta la condición, la tolerancia, un estado repetido (si se pide) o el máximo
    const nombres = estados.get(m)!;
    let alto = miradores.get(m);
    if (!alto) {
      alto = m.altos.map((id) => mirador(id, altos.get(id)!, (x) => fuente(nodos.get(id)!, x)));
      const c = condiciones.get(m);
      if (c) alto.push(mirador(m.id, c, (x) => fuenteDeCondicion(m, x)));
      miradores.set(m, alto);
    }
    /** quién da el valor nuevo de cada estado: un nodo de adentro o un marco de adentro */
    const nuevoDe = new Map(nombres.map((x) => [x, nuevoDeEstado(m, x) ?? null]));
    const ini = iniciales.get(m)!;
    let actual: Record<string, ValorCalculo> = Object.fromEntries(nombres.map((x) => [x, ini.has(x) ? calcularEscrito(ini.get(x)!) : NaN]));
    // a un estado le falta algo: no se puede repetir. Se calcula una vez, para ver lo que da la primera vuelta
    if (incompletos[m.id]) {
      vals.set(vueltaActual(m.id), 0);
      for (const x of nombres) vals.set(estadoActual(m.id, x), actual[x]);
      ordenDe.get(m)!.forEach(fijarUnidad);
      for (const x of nombres) vals.set(estadoFinal(m.id, x), NaN);
      vals.set(salidaMarco(m.id, 'vueltas'), 0);
      vals.set(salidaMarco(m.id, 'motivo'), 'incompleto');
      corridas.set(m, { vueltas: 0, motivo: 'incompleto', estados: [], tarjetas: [] });
      return;
    }
    const maximo = maximoDe(m);
    /** el valor de cada estado en cada vuelta, si algo usa su historial */
    const historiales = new Map(nombres.filter((x) => seUsa(historial(m.id, x))).map((x) => [x, [actual[x]]]));
    const trazaEstados = [{ ...actual }];
    const tarjetas: Corrida['tarjetas'] = [];
    // (si la vuelta k cuenta, repetir los estados no quiere decir que se repita lo que sigue)
    const vistos = m.ciclo && !usaK(m) ? new Set([JSON.stringify(actual)]) : null;
    let motivo = 'máximo de vueltas';
    let vueltas = 0;
    while (vueltas < maximo && !seAcabaron()) {
      vals.set(vueltaActual(m.id), vueltas);
      for (const x of nombres) vals.set(estadoActual(m.id, x), actual[x]);
      if (alto.some((f) => f())) {
        motivo = 'condición cumplida';
        break;
      }
      for (const id of m.nodos) vals.delete(id);
      ordenDe.get(m)!.forEach(fijarUnidad);
      if (vueltas < VUELTAS_GUARDADAS) tarjetas.push(foto(m));
      const nuevo = Object.fromEntries(nombres.map((x) => [x, valorDe(nuevoDe.get(x)!)]));
      vueltas++;
      const cambio = Math.max(0, ...nombres.map((x) => distancia(nuevo[x], actual[x])));
      actual = nuevo;
      if (vueltas < VUELTAS_GUARDADAS) trazaEstados.push(actual);
      for (const [x, xs] of historiales) xs.push(actual[x]);
      if (nombres.some((x) => !esValorUtil(actual[x]))) {
        motivo = 'error (un valor no es un número)';
        break;
      }
      if (m.tolerancia !== undefined && m.tolerancia !== null && cambio <= m.tolerancia) {
        motivo = 'convergió';
        break;
      }
      if (vistos) {
        const c = JSON.stringify(actual);
        if (vistos.has(c)) {
          motivo = 'ciclo';
          break;
        }
        vistos.add(c);
      }
    }
    for (const x of nombres) vals.set(estadoFinal(m.id, x), actual[x]);
    vals.set(salidaMarco(m.id, 'vueltas'), vueltas);
    vals.set(salidaMarco(m.id, 'motivo'), motivo);
    for (const [x, xs] of historiales) vals.set(historial(m.id, x), juntar(xs));
    corridas.set(m, { vueltas, motivo, estados: trazaEstados, tarjetas });
  }
  const maximoDe = (m: Marco) => Math.min(MAXIMO, Math.max(1, m.maximo ?? 100));
  /** los Alto que no están adentro de ningún marco: solo dicen si se cumplen */
  const altosSueltos = p.nodos.filter((nd) => altos.has(nd.id) && !padreDe.has(nd.id)).map((nd) => nd.id);
  /** las salidas de los marcos que tienen nombre o que usa alguien: se muestran y se calculan */
  let usadas: Set<string> | null = null;
  function seUsa(id: string): boolean {
    usadas ??= new Set([
      ...marcos.flatMap((m) => conNombre(m).map(([, de]) => de)), ...marcos.flatMap((m) => (m.resultado ? [m.resultado] : [])),
      ...[...ordenDe.get(null)!, ...altosSueltos].flatMap(usosDeUnidad), ...(p.salidas ?? []).flatMap((s) => fuenteDeSalida(s) ?? []),
    ]);
    return usadas.has(id);
  }

  // ---------------------------------------------------------------- la escena
  const tarjetaDe = (nd: NodoEditor, resultado: ValorCalculo | null, estadosDelMarco: string[] = []) => {
    // adentro de un marco, los estados llevan su vuelta: xₖ₊₁ = (xₖ + a/xₖ)/2
    const mapa = (x: string, s: Nodo, lado: 'izq' | 'der') => (estadosDelMarco.includes(x) ? conVuelta(s, lado === 'izq') : s);
    const l = estadosDelMarco.length ? leer(nd.texto, colores, mapa) : leidos.get(nd.id)!;
    const nombre = l.nombre ?? nd.id;
    const color = colores[nombre] ?? 'k';
    escena.tarjetas.push({
      id: nd.id, titulo: nd.titulo ?? (l.nombre ? `Cálculo de ${nombreEnTitulo(l.nombre)}` : 'Ecuación'), color,
      entradas: l.variables.map((x) => ({ de: fuente(nd, x) ?? `libre:${x}`, simbolo: mapa(x, simbolo(x, colores[x]), 'der') })),
      ecuacion: l.nodo,
      resultado: { simbolo: l.nombre ? mapa(l.nombre, simbolo(l.nombre, color), 'izq') : fila(), valor: aValor(resultado), unidad: nd.unidad },
    });
  };

  /** los valores de una vuelta, como los guarda la traza de la escena */
  const enTraza = (t: Record<string, ValorCalculo>, cifras?: number): Record<string, Valor> => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, cifras ? conCifras(comoDato(v), cifras) : comoDato(v)]));
  const usoEnEscena = (e: Escrito) => e.usa.flatMap((u) => (u.de ? [{ de: u.de, simbolo: simbolo(u.variable, colores[u.variable]) }] : []));

  // las entradas del programa: datos con su valor de prueba, en orden
  (p.entradas ?? []).forEach((en, k) => {
    const id = idEntrada(en.nombre);
    const val = en.prueba ?? NaN;
    vals.set(id, val);
    escena.datos.push({ id, simbolo: simbolo(en.nombre, colores[en.nombre] ?? 'k'), valor: typeof val === 'number' && Number.isNaN(val) ? '—' : comoDato(val), unidad: en.unidad, ayuda: `Entrada ${k + 1} del programa${en.descripcion ? `: ${en.descripcion}` : ''}${en.prueba !== undefined ? ' (valor de prueba)' : ''}` });
  });

  for (const u of ordenDe.get(null)!) {
    const m = marcoPorId.get(u);
    if (m) {
      correr(m);
      escenaDeMarco(m);
      continue;
    }
    const nd = nodos.get(u)!;
    const l = leidos.get(u)!;
    const nombre = l.nombre ?? u;
    // un dato: un número (o su valor de prueba), una lista, un complejo u otro valor que leyó la app
    const fijo = valorEscrito(l);
    if (fijo !== undefined) {
      const prueba = p.prueba?.[nombre];
      const val = prueba ?? fijo;
      vals.set(u, val);
      escena.datos.push({ id: u, simbolo: simbolo(nombre, colores[nombre] ?? 'k'), valor: comoDato(val), unidad: nd.unidad, ...(prueba !== undefined ? { ayuda: `Valor de prueba (escrito: ${l.constante})` } : {}) });
      continue;
    }
    const fs = l.variables.map((x) => ({ variable: x, de: fuente(nd, x) }));
    for (const { variable, de } of fs) if (!de) avisar(u, `«${variable}» no está conectada: escribí un dato «${variable} = …» o vinculala a mano`);
    const r = afuera.calcular?.(nd, Object.fromEntries(fs.map(({ variable, de }) => [variable, valorDe(de)])));
    if (r !== undefined) {
      // el cálculo de la app, si lo hay (complejos, otros programas como funciones…)
      if (r !== null) vals.set(u, r);
      tarjetaDe(nd, r);
      continue;
    }
    // el resultado se calcula con el proceso paso a paso (el mismo que se muestra), salvo con una fracción,
    // que es exacta; con complejos, listas o fracciones, el mismo cálculo con valores generales
    const pr = proceso(l.nodo, fs.map(({ variable, de }) => {
      const v = valorDe(de);
      return { simbolo: simbolo(variable), valor: typeof v === 'number' ? v : NaN };
    }), elecciones, formato);
    if (pr.resultado !== null && Number.isFinite(pr.resultado)) {
      vals.set(u, pr.resultado);
      tarjetaDe(nd, pr.resultado);
      continue;
    }
    const c = compilar(l);
    const g = c ? valorGeneral(c.expr, Object.fromEntries(fs.map(({ variable, de }) => [c.claves[variable], valorDe(de)]))) : NaN;
    if (esValorUtil(g)) vals.set(u, g);
    else if (pr.motivo && fs.every((x) => x.de)) avisar(u, `la fórmula ${pr.motivo}`);
    tarjetaDe(nd, esValorUtil(g) ? g : pr.resultado);
  }

  function tarjetaDeAlto(id: string, nombres: string[] = [], cumple?: boolean) {
    const nd = nodos.get(id)!;
    const mapa = (x: string, s0: Nodo) => (nombres.includes(x) ? conVuelta(s0, false) : s0);
    const a = leerCond(nd.texto, colores, mapa);
    const vars = variablesDe(a);
    for (const x of vars) if (!fuente(nd, x)) avisar(id, `«${x}» no está conectada: escribí un dato «${x} = …» o vinculala a mano`);
    escena.tarjetas.push({
      id, titulo: nd.titulo ?? 'Alto', color: colores[vars[0]] ?? 'k', alto: { tolerancia: nd.tolerancia },
      entradas: vars.map((x) => ({ de: fuente(nd, x) ?? `libre:${x}`, simbolo: mapa(x, simbolo(x, colores[x])) })), ecuacion: a.nodo,
      ...(cumple !== undefined ? { resultado: { simbolo: txt('se cumple'), valor: cumple ? 'sí' : 'no' } } : {}),
    });
  }
  // los Alto sueltos: con todo lo demás ya calculado, si se cumplen o no
  for (const id of altosSueltos) {
    const de = (x: string) => fuente(nodos.get(id)!, x);
    const c = altos.get(id)!;
    const cumple = variablesDe(c).every((x) => esValorUtil(valorDe(de(x)))) ? mirador(id, c, de)() : undefined;
    if (cumple !== undefined) vals.set(id, cumple);
    tarjetaDeAlto(id, [], cumple);
  }

  function escenaDeMarco(m: Marco) {
    for (const h of m.hijos) escenaDeMarco(h);
    const c = corridas.get(m) ?? { vueltas: 0, motivo: 'no corrió', estados: [], tarjetas: [] };
    const nombres = estados.get(m)!;
    const adentro = ordenDe.get(m)!;
    // las tarjetas, con el valor de la última vuelta
    for (const id of adentro) if (!marcoPorId.has(id)) tarjetaDe(nodos.get(id)!, vals.get(id) ?? null, nombres);
    // los nodos Alto: tarjetas de condición adentro del marco
    for (const id of m.altos) tarjetaDeAlto(id, nombres);
    const sal = m.salidas ?? {};
    const traza: DatosMarco['traza'] = { estados: c.estados.map((t) => enTraza(t)), tarjetas: c.tarjetas.map((t) => enTraza(t, 8)) };
    const resultado = { vueltas: c.vueltas, motivo: c.motivo };
    if (esParaCada(m)) {
      const e = listasDe.get(m);
      const nombreLista = e?.nombre ?? m.lista ?? 'L';
      const deResultado = m.resultado && vive.has(m.resultado) ? m.resultado : null;
      const valores = aValor(valorDe(resultadosDe(m.id)), 8);
      escena.marcos!.push({
        id: m.id, tipo: 'paraCada', titulo: m.titulo ?? `cada ${nombreEnTitulo(elementoDeMarco(m))}`, tarjetas: [...adentro, ...m.altos], estados: [],
        lista: {
          ...(e?.l ? { simbolo: e.l.derecha, usa: usoEnEscena(e) } : { de: e?.de ?? `libre:${nombreLista}`, simbolo: simbolo(nombreLista, colores[nombreLista]) }),
          elemento: simbolo(elementoDeMarco(m), colores[elementoDeMarco(m)]), valores: c.elementos,
          ...(m.posicion ? { posicion: simbolo(m.posicion, colores[m.posicion]) } : {}),
        },
        ...(deResultado ? { resultados: { de: deResultado, simbolo: simbolo(salidaDeMarco(m), colores[nombreDe(deResultado) ?? '']), valores } } : {}),
        ...(sal.vueltas ? { salidas: { vueltas: true } } : {}),
        resultado, traza, ...(m.recorrido ? { recorrido: m.recorrido } : {}),
      });
      return;
    }
    const cond = condiciones.get(m);
    for (const x of cond ? variablesDe(cond) : []) if (!fuenteDeCondicion(m, x)) avisar(m.id, `condición del marco: «${x}» no está definida`);
    const historiales = nombres.filter((x) => vals.has(historial(m.id, x)));
    // (el historial va entero si no es la lista de números de la traza)
    const conOtraForma = historiales.filter((x) => c.vueltas >= VUELTAS_GUARDADAS || c.estados.some((t) => typeof t[x] !== 'number'));
    escena.marcos!.push({
      id: m.id, titulo: m.titulo ?? nombres.map(nombreEnTitulo).join(', '), tarjetas: [...adentro, ...m.altos], vuelta: usaK(m) || m.vuelta ? { ...(usaK(m) ? { mostrar: true } : {}), ...(m.vuelta ? { simbolo: simbolo(m.vuelta, colores[m.vuelta]) } : {}) } : undefined,
      estados: nombres.map((x) => {
        const e = iniciales.get(m)!.get(x);
        // lo que le falta va con un signo de pregunta, en el lugar del valor
        const falta = incompletos[m.id]?.find((y) => y.estado === x)?.falta;
        const valorFinal = incompletos[m.id] ? (falta?.includes('siguiente') ? '?' : undefined) : conCifras(comoDato(valorDe(estadoFinal(m.id, x))), 8);
        return {
          id: x, simbolo: simbolo(x, colores[x]), nuevo: nuevoDeEstado(m, x) ?? `libre:${x}`, valorFinal, ...(falta ? { falta } : {}),
          ...(falta?.includes('inicial') ? { formulaInicial: sim('?') } : e?.l ? { formulaInicial: e.l.derecha, usaInicial: usoEnEscena(e) } : { inicial: e?.de ?? `libre:${x}` }),
        };
      }),
      condicion: cond?.nodo,
      tolerancia: m.tolerancia ?? undefined,
      maximo: maximoDe(m),
      resultado, traza, ...(m.recorrido ? { recorrido: m.recorrido } : {}),
      ...(historiales.length || sal.vueltas || sal.motivo ? { salidas: { vueltas: !!sal.vueltas, motivo: !!sal.motivo, historial: historiales } } : {}),
      ...(conOtraForma.length ? { historiales: Object.fromEntries(conOtraForma.map((x) => [x, aValor(valorDe(historial(m.id, x))) ?? '—'])) } : {}),
    });
  }
  // las salidas del programa: una píldora por cada una, al final de su cable
  for (const sp of p.salidas ?? []) {
    const de = fuenteDeSalida(sp);
    if (!de) {
      avisar(`salida:${sp.nombre}`, `la salida «${sp.nombre}» usa «${sp.variable}», que no está definida`);
      continue;
    }
    const val = aValor(valorDe(de));
    (escena.salidas ??= []).push({ id: `salida:${sp.nombre}`, de, simbolo: simbolo(sp.nombre, colores[sp.variable] ?? colores[sp.de?.split(':')[1] ?? '']), ...(val !== undefined && typeof val !== 'number' ? { valor: val } : {}) });
  }
  if (p.posiciones && Object.keys(p.posiciones).length) escena.posiciones = structuredClone(p.posiciones);

  // los valores, por id: los números (VERDADERO y FALSO valen 1 y 0 en lo que calcula un marco) y todos
  const valores: Record<string, number> = {};
  const resultados: Record<string, ValorCalculo> = {};
  for (const [id, v] of vals) {
    const interno = vive.get(id) && !nodos.has(id); // (un registro de adentro: no es un valor del programa)
    if (interno || (loDa.has(id) && !estados.get(loDa.get(id)!)!.some((x) => estadoFinal(loDa.get(id)!.id, x) === id) && !seUsa(id) && !esParaCada(loDa.get(id)!))) continue;
    resultados[id] = v;
    const deMarco = padreDe.has(id) || loDa.has(id);
    if (typeof v === 'number' || (typeof v === 'boolean' && deMarco)) valores[id] = Number(v);
    else if (!deMarco && nodos.has(id) && leidos.has(id) && valorEscrito(leidos.get(id)!) !== undefined) valores[id] = NaN;
  }
  const fuenteDe = (donde: string, x: string): string | null => {
    const nd = nodos.get(donde);
    if (nd) return fuente(nd, x);
    const [que, id] = [donde.slice(0, donde.indexOf(':')), donde.slice(donde.indexOf(':') + 1)];
    if (que === 'salida') return fuente({ id: donde }, x);
    const m = marcoPorId.get(que === 'inicial' ? id.slice(0, id.lastIndexOf(':')) : id);
    if (!m) return null;
    return que === 'condición' ? fuenteDeCondicion(m, x) : buscar(m.padre, x, m.id, m, true);
  };
  return { escena, valores, resultados, problemas, incompletos, fuenteDe };
}

/** cambia el nombre de una variable en un texto, sin tocar los números, las comillas ni las funciones */
function renombrarEnTexto(texto: string, viejo: string, nuevo: string, deLaApp: boolean): string {
  // (en las fórmulas de una app un nombre puede tener cifras, «x2»; en las del motor, «x2» es x·2)
  const nombre = deLaApp ? '[\\p{L}_][\\p{L}\\d_.]*' : 'Σ?\\p{L}(?:[\\p{L}.]*\\p{L})?(?:_[\\p{L}\\d]+)?';
  return texto.replace(new RegExp(`"[^"]*"|\\d+(?:[.,]\\d+)?(?:[eE][-+]?\\d+)?(?:[ij](?![\\p{L}\\d_]))?|${nombre}(\\s*\\()?`, 'gu'), (x) => (x === viejo ? nuevo : x));
}

/**
 * Le cambia el nombre a una entrada del programa, también en todo lo que la usa: las fórmulas, los vínculos a
 * mano, lo escrito en los marcos y las salidas. Un estado o un elemento que se llama igual no se toca: es otra
 * variable. Si con el nombre nuevo alguna fórmula pasaría a usar otra cosa, lanza ErrorFormula.
 */
export function renombrarEntrada(p: Programa, viejo: string, nuevo: string, afuera: CalculoDeAfuera = {}): Programa {
  const leer = afuera.leer ?? leerFormula;
  const [idViejo, idNuevo] = [`entrada:${viejo}`, `entrada:${nuevo}`];
  const sinCalcular: CalculoDeAfuera = { leer, calcular: () => null };
  const antes = aEscena(p, {}, FORMATO_AR, sinCalcular);
  const usa = (donde: string) => antes.fuenteDe(donde, viejo) === idViejo;
  const cambiar = (t: string) => renombrarEnTexto(t, viejo, nuevo, !!afuera.leer);
  const enTodo = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === idViejo ? idNuevo : v]));
  const r = structuredClone(p);
  r.entradas = r.entradas?.map((e) => (e.nombre === viejo ? { ...e, nombre: nuevo } : e));
  for (const nd of r.nodos) {
    if (usa(nd.id)) {
      if (nd.tramos) nd.tramos = { casos: nd.tramos.casos.map((c) => ({ valor: cambiar(c.valor), condicion: cambiar(c.condicion) })), siNo: cambiar(nd.tramos.siNo) };
      else {
        // (lo de la izquierda del «=» es el nombre del nodo: queda)
        const corte = nd.alto ? 0 : nd.texto.indexOf('=') + 1;
        nd.texto = nd.texto.slice(0, corte) + cambiar(nd.texto.slice(corte));
      }
      // una variable vinculada a mano cambia de nombre con su vínculo
      if (nd.vinculos?.[viejo]) {
        const { [viejo]: v, ...otros } = nd.vinculos;
        nd.vinculos = { ...otros, [nuevo]: v };
      }
    }
    if (nd.vinculos) nd.vinculos = enTodo(nd.vinculos);
  }
  for (const m of r.marcos ?? []) {
    if (m.condicion && usa(`condición:${m.id}`)) m.condicion = cambiar(m.condicion);
    if (m.lista && usa(`lista:${m.id}`)) m.lista = cambiar(m.lista);
    if (m.iniciales) m.iniciales = Object.fromEntries(Object.entries(m.iniciales).map(([x, t]) => [x, usa(`inicial:${m.id}:${x}`) ? cambiar(t) : t]));
    // un estado que empezaba con la entrada por llamarse igual: ahora lo dice
    const estados = antes.escena.marcos?.find((x) => x.id === m.id)?.estados ?? [];
    if (estados.some((e) => e.id === viejo) && m.iniciales?.[viejo] === undefined && usa(`inicial:${m.id}:${viejo}`)) m.iniciales = { ...m.iniciales, [viejo]: nuevo };
  }
  r.salidas = r.salidas?.map((s) => ({ ...s, ...(s.de === idViejo ? { de: idNuevo } : {}), ...(s.variable === viejo && usa(`salida:${s.nombre}`) ? { variable: nuevo } : {}) }));
  if (r.posiciones?.[idViejo]) {
    const { [idViejo]: q, ...otras } = r.posiciones;
    r.posiciones = { ...otras, [idNuevo]: q };
  }
  // todo tiene que salir de donde salía: lo que usaba la entrada, de ella; y lo demás, de lo mismo
  const despues = aEscena(r, {}, FORMATO_AR, sinCalcular);
  const choca = () => new ErrorFormula(`«${nuevo}» ya es el nombre de otra variable del programa`);
  const variables = (t: string, condicion = false) => {
    try {
      if (!condicion) return leer(t).variables;
      const c = leerCondicionPropia(t, {}, undefined, leer);
      return [...c.izq.variables, ...(c.der?.variables ?? [])];
    } catch {
      return [];
    }
  };
  const lugares: [string, string[], string[]][] = [
    ...p.nodos.map((nd, i): [string, string[], string[]] => [nd.id, variables(textoDeNodo(nd), nd.alto), variables(textoDeNodo(r.nodos[i]), nd.alto)]),
    ...(p.marcos ?? []).flatMap((m, i): [string, string[], string[]][] => {
      const n = r.marcos![i];
      return [
        ...(m.condicion ? [[`condición:${m.id}`, variables(m.condicion, true), variables(n.condicion!, true)] as [string, string[], string[]]] : []),
        ...(m.lista ? [[`lista:${m.id}`, variables(m.lista), variables(n.lista!)] as [string, string[], string[]]] : []),
        ...Object.entries(m.iniciales ?? {}).map(([x, t]): [string, string[], string[]] => [`inicial:${m.id}:${x}`, variables(t), variables(n.iniciales![x])]),
      ];
    }),
    ...(p.salidas ?? []).flatMap((s, i): [string, string[], string[]][] => (s.de ? [] : [[`salida:${s.nombre}`, [s.variable], [r.salidas![i].variable]]])),
  ];
  for (const [donde, vs, ns] of lugares) {
    if (vs.length !== ns.length) throw choca(); // (dos variables de una fórmula quedarían en una)
    vs.forEach((x, k) => {
      const era = antes.fuenteDe(donde, x);
      const es = despues.fuenteDe(donde, ns[k]);
      if (era === null || es === (era === idViejo ? idNuevo : era)) return; // (lo que no estaba conectado puede conectarse)
      // un nodo que no pudo cambiar su texto, o al que otra variable le tapa el nombre, se vincula a mano
      const nd = r.nodos.find((y) => y.id === donde);
      if (era !== idViejo || !nd || ns.filter((y) => y === ns[k]).length > 1) throw choca();
      nd.vinculos = { ...nd.vinculos, [ns[k]]: idNuevo };
    });
  }
  return r;
}

let contador = 0;
export const nuevoId = () => `n${Date.now().toString(36)}${(contador++).toString(36)}`;

/** Mostrar el valor final de un estado como «x = …» (para el título del marco). */
export const nombreDelEstado = (x: string) => nombreLegible(x);

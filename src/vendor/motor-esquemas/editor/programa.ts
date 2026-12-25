// Modelo del editor de nodos: lo que la persona escribe (datos y ecuaciones como texto, y marcos
// Iterar) y cómo se convierte en una escena del motor, con los valores calculados en vivo.
// - Un dato es «x = 3» (con unidad opcional).
// - Una ecuación es «y = 2·x + 1»: sus entradas son las variables que usa; cada una se conecta sola
//   con el nodo que se llama igual, o con el que se le haya vinculado a mano.
// - Un marco Iterar contiene ecuaciones. Una ecuación de adentro que vuelve a calcular una variable que
//   viene de afuera es un estado: «x = (x + a/x)/2» adentro, con «x = 1» afuera como valor inicial.
//   Los nodos de afuera que usan «x» toman su valor final. El marco se detiene con su condición
//   («n = 1», mirada antes de cada vuelta), cuando los estados dejan de cambiar (tolerancia) o al máximo.

import type { Color, Nodo } from '../notacion/arbol';
import { fila, rel } from '../notacion/arbol';
import { aExpr, clave, proceso, valor, type Expr } from '../calculo/pasos';
import { esValorUtil, valorGeneral, type ValorCalculo } from '../calculo/general';
import type { Valor } from '../tarjeta/valores';
import { expandir, type Elecciones } from '../notacion/convenciones';
import { FORMATO_AR, type FormatoNumero } from '../notacion/numeros';
import { asignarCapas } from '../tarjeta/capas';
import type { DatosEscena } from '../tarjeta/escena';
import { conVuelta, elementoDe, estadoActual, estadoFinal, posicionDe, resultadosDe, vueltaActual, type DatosMarco } from '../tarjeta/marco';
import { leerFormula, leerFormula as leerFormulaPropia, nombreEnTitulo, nombreLegible, simbolo, ErrorFormula, valorEscrito, type LecturaFormula } from './formula';

export interface NodoEditor {
  id: string;
  /** «x = 3» (un dato) o «y = 2·x + 1» (una ecuación) */
  texto: string;
  titulo?: string;
  unidad?: string;
  /** vínculos a mano: variable → id del nodo que la da (si no, se busca por nombre) */
  vinculos?: Record<string, string>;
  /**
   * Un nodo Alto (adentro de un marco): su texto es una condición («n = 1», «abs(x − 2) < 0,001»),
   * mirada antes de cada vuelta; si se cumple, el marco para. Varias se unen por «o».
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
  /** las ecuaciones de adentro (por id) */
  nodos: string[];
  /** se detiene cuando esto se cumple, mirado antes de cada vuelta: «n = 1», «abs(x − 2) < 0,001» */
  condicion?: string;
  /** se detiene cuando ningún estado cambia más que esto */
  tolerancia?: number | null;
  maximo?: number;
  /** Iterar (por defecto) o Para cada */
  tipo?: 'iterar' | 'paraCada';
  /** Para cada: la variable de la lista que recorre (un dato «N = [6; 7; 27]») */
  lista?: string;
  /** Para cada: el nombre del elemento de cada vuelta (por defecto, x); su posición es i */
  elemento?: string;
  /** Para cada: el nodo de adentro cuyo resultado se junta en la lista que sale */
  resultado?: string;
  /** Para cada: el nombre de la lista que sale, para usarla afuera (por defecto, el del resultado en mayúscula) */
  salida?: string;
}

/** Una salida del programa: un nombre y la variable que da su valor. */
export interface SalidaPrograma {
  nombre: string;
  variable: string;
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
const MAXIMO = 1000;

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
   * También se usa adentro de los marcos, vuelta a vuelta (ahí el resultado tiene que ser un número, o
   * VERDADERO/FALSO, que valen 1 y 0; las variables de afuera llegan con el valor que tengan).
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
}

const esLista = (x: ValorCalculo): x is number[] => Array.isArray(x) && !Array.isArray(x[0]);
/** un valor escrito, como lo muestra un dato */
const comoDato = (x: ValorCalculo): Valor => (typeof x === 'boolean' ? (x ? 'VERDADERO' : 'FALSO') : x);

/** Una condición escrita: dos expresiones y una relación. */
interface Condicion {
  izq: LecturaFormula;
  der: LecturaFormula;
  rel: string;
  nodo: Nodo;
}
const RELACIONES = ['<=', '>=', '≤', '≥', '≠', '<>', '<', '>', '='];
export function leerCondicionPropia(texto: string, colores: Record<string, string> = {}, mapa?: (nombre: string, s: Nodo, lado: 'izq' | 'der') => Nodo, leer: typeof leerFormula = leerFormula): Condicion {
  for (const r of RELACIONES) {
    const i = texto.indexOf(r);
    if (i > 0) {
      const izq = leer(texto.slice(0, i), colores, mapa);
      const der = leer(texto.slice(i + r.length), colores, mapa);
      const s = r === '<=' ? '≤' : r === '>=' ? '≥' : r === '<>' ? '≠' : r;
      return { izq, der, rel: s, nodo: fila(izq.derecha, rel(s), der.derecha) };
    }
  }
  throw new ErrorFormula('la condición necesita una relación: =, <, >, ≤, ≥ o ≠');
}

/**
 * Convierte el programa en una escena: datos, tarjetas, marcos y conexiones, con los valores calculados.
 * Si dos nodos se necesitan entre sí fuera de un marco (un ciclo), lanza ErrorFormula: para repetir un
 * cálculo está el marco Iterar.
 */
/** Lee una condición escrita: «n = 1», «abs(x − 2) < 0,001». */
export const leerCondicion = leerCondicionPropia;

export function aEscena(p0: Programa, elecciones: Elecciones = {}, formato: FormatoNumero = FORMATO_AR, afuera: CalculoDeAfuera = {}): Resultado {
  // los nodos por tramos se leen como su texto con casos
  const p: Programa = { ...p0, nodos: p0.nodos.map((nd) => (nd.tramos ? { ...nd, texto: textoDeNodo(nd) } : nd)) };
  const leerFormula = afuera.leer ?? leerFormulaPropia;
  const leerCondicion = (texto: string, colores: Record<string, string> = {}, mapa?: (nombre: string, s: Nodo, lado: 'izq' | 'der') => Nodo) => leerCondicionPropia(texto, colores, mapa, leerFormula);
  const colores = coloresDe(p, leerFormula);
  const problemas: Problema[] = [];
  const leidos = new Map<string, LecturaFormula>();
  // los nodos Alto son condiciones, no ecuaciones: se leen aparte
  const altos = new Map<string, Condicion>();
  for (const nd of p.nodos.filter((x) => x.alto)) {
    try {
      altos.set(nd.id, leerCondicion(nd.texto, colores));
    } catch (e) {
      problemas.push({ nodo: nd.id, texto: `condición de alto: ${e instanceof Error ? e.message : 'no se entiende'}` });
    }
  }
  for (const nd of p.nodos) {
    if (nd.alto) continue;
    try {
      leidos.set(nd.id, leerFormula(nd.texto, colores));
    } catch (e) {
      problemas.push({ nodo: nd.id, texto: e instanceof Error ? e.message : 'no se pudo leer' });
    }
  }
  const marcos = (p.marcos ?? []).map((m) => ({ ...m, nodos: m.nodos.filter((id) => leidos.has(id)), altos: m.nodos.filter((id) => altos.has(id)) }));
  const esParaCada = (m: { tipo?: string }) => m.tipo === 'paraCada';
  const elementoDeMarco = (m: MarcoEditor) => m.elemento ?? 'x';
  const salidaDeMarco = (m: MarcoEditor) => m.salida ?? (m.resultado ? (nombreDe(m.resultado) ?? 'R').toUpperCase() : 'R');
  const marcoDe = new Map<string, (typeof marcos)[number]>();
  marcos.forEach((m) => m.nodos.forEach((id) => marcoDe.set(id, m)));
  const nombreDe = (id: string) => leidos.get(id)?.nombre ?? null;

  // quién da cada nombre afuera de los marcos: primero las entradas del programa (sus argumentos)
  const daNombre = new Map<string, string>();
  const idEntrada = (nombre: string) => `entrada:${nombre}`;
  for (const en of p.entradas ?? []) daNombre.set(en.nombre, idEntrada(en.nombre));
  for (const nd of p.nodos) {
    const nombre = nombreDe(nd.id);
    if (!nombre || marcoDe.has(nd.id)) continue;
    if (daNombre.has(nombre)) problemas.push({ nodo: nd.id, texto: `«${nombre}» ya está definido en otro nodo: si querés que se vuelva a calcular vuelta tras vuelta, metelo en un marco Iterar (clic derecho)` });
    else daNombre.set(nombre, nd.id);
  }
  // estados de cada marco: lo que se vuelve a calcular adentro y viene de afuera
  const estados = new Map<string, string[]>();
  const estadoFinalDe = new Map<string, string>(); // nombre → marco que da su valor final
  for (const m of marcos) {
    const nombres = m.nodos.map(nombreDe).filter((x): x is string => !!x && daNombre.has(x));
    estados.set(m.id, nombres);
    if (!nombres.length && !esParaCada(m)) problemas.push({ nodo: m.id, texto: `el marco «${m.titulo ?? 'Iterar'}» no tiene estados: adentro tiene que haber una ecuación que vuelva a calcular una variable de afuera (como x = (x + a/x)/2, con x = 1 afuera)` });
    for (const x of nombres) estadoFinalDe.set(x, m.id);
  }
  const adentro = (m: (typeof marcos)[number]) => new Map(m.nodos.map((id) => [nombreDe(id), id]).filter((e): e is [string, string] => !!e[0]));

  /** De dónde sale una variable, vista desde un nodo (afuera o adentro de un marco). */
  type Fuente = { de: string; tipo: 'nodo' | 'estado' | 'final' | 'elemento' | 'posicion' | 'vuelta' | 'lista' };
  const marcoDeAlto = new Map<string, (typeof marcos)[number]>();
  marcos.forEach((m) => m.altos.forEach((id) => marcoDeAlto.set(id, m)));
  function fuente(nd: NodoEditor, variable: string): Fuente | null {
    const manual = nd.vinculos?.[variable];
    if (manual) return { de: manual, tipo: 'nodo' };
    const m = marcoDe.get(nd.id) ?? marcoDeAlto.get(nd.id);
    if (m) {
      if (estados.get(m.id)!.includes(variable)) return { de: estadoActual(m.id, variable), tipo: 'estado' };
      const interno = adentro(m).get(variable);
      if (interno && interno !== nd.id) return { de: interno, tipo: 'nodo' };
      // Para cada: el elemento y su posición; Iterar: la vuelta k (si nadie más se llama así)
      if (esParaCada(m) && variable === elementoDeMarco(m)) return { de: elementoDe(m.id), tipo: 'elemento' };
      if (esParaCada(m) && variable === 'i' && !daNombre.has('i')) return { de: posicionDe(m.id), tipo: 'posicion' };
      if (!esParaCada(m) && variable === 'k' && !daNombre.has('k')) return { de: vueltaActual(m.id), tipo: 'vuelta' };
    }
    // la lista que sale de un Para cada
    const pc = marcos.find((x) => esParaCada(x) && salidaDeMarco(x) === variable);
    if (pc && pc.id !== m?.id) return { de: resultadosDe(pc.id), tipo: 'lista' };
    const fin = estadoFinalDe.get(variable);
    if (fin && fin !== m?.id) return { de: estadoFinal(fin, variable), tipo: 'final' };
    const afuera = daNombre.get(variable);
    return afuera ? { de: afuera, tipo: 'nodo' } : null;
  }

  // unidades del orden de cálculo: los nodos de afuera y cada marco entero
  const unidadDe = (id: string) => marcoDe.get(id)?.id ?? id;
  const unidades = [...p.nodos.filter((nd) => leidos.has(nd.id) && !marcoDe.has(nd.id)).map((nd) => nd.id), ...marcos.map((m) => m.id)];
  const aristas: { de: string; a: string }[] = [];
  const agregar = (de: string, a: string) => {
    if (de !== a && unidades.includes(de)) aristas.push({ de, a });
  };
  const deFuente = (f: Fuente) => (f.tipo === 'final' || f.tipo === 'lista' ? f.de.split(':')[0] : f.tipo === 'nodo' ? unidadDe(f.de) : null);
  for (const nd of p.nodos) {
    const l = leidos.get(nd.id);
    if (!l || valorEscrito(l) !== undefined) continue;
    for (const x of l.variables) {
      const f = fuente(nd, x);
      const de = f && deFuente(f);
      if (de) agregar(de, unidadDe(nd.id));
    }
  }
  for (const m of marcos) for (const x of estados.get(m.id)!) agregar(daNombre.get(x)!, m.id);
  // un Para cada depende de su lista; un Alto, de lo que usa afuera
  for (const m of marcos) if (esParaCada(m) && m.lista && daNombre.has(m.lista)) agregar(daNombre.get(m.lista)!, m.id);
  for (const m of marcos) for (const id of m.altos) for (const x of [...altos.get(id)!.izq.variables, ...altos.get(id)!.der.variables]) {
    const f = fuente(p.nodos.find((y) => y.id === id)!, x);
    const de = f && deFuente(f);
    if (de) agregar(de, m.id);
  }
  let capa: Map<string, number>;
  try {
    capa = asignarCapas(unidades, aristas);
  } catch {
    throw new ErrorFormula('eso forma un ciclo (un nodo termina dependiendo de sí mismo): para repetir un cálculo usá un marco Iterar');
  }
  const orden = [...unidades].sort((a, b) => capa.get(a)! - capa.get(b)!);

  // cálculo: una expresión compilada por ecuación, con las variables por su clave
  const claveDe = (nombre: string) => clave(expandir(simbolo(nombre), elecciones));
  const compiladas = new Map<string, { expr: Expr; claves: Record<string, string> } | null>();
  const compilar = (id: string) => {
    if (compiladas.has(id)) return compiladas.get(id)!;
    const l = leidos.get(id)!;
    let r: { expr: Expr; claves: Record<string, string> } | null = null;
    try {
      const claves = Object.fromEntries(l.variables.map((x) => [x, claveDe(x)]));
      const secuencias = l.variables.map((x) => expandir(simbolo(x), elecciones)).filter((s): s is Extract<Nodo, { t: 'fila' }> => s.t === 'fila' && s.h.length > 1).map((s) => s.h);
      r = { expr: aExpr(expandir(l.derecha, elecciones), new Set(Object.values(claves)), secuencias), claves };
    } catch {
      r = null;
    }
    compiladas.set(id, r);
    return r;
  };
  const evaluar = (id: string, valorDe: (x: string) => number) => {
    // con el cálculo de la app, si da un número
    const nd = afuera.calcular && p.nodos.find((x) => x.id === id);
    if (nd && afuera.calcular) {
      // (una variable de afuera que no es un número llega con su valor: una lista, una matriz, un texto)
      const general = (x: string): ValorCalculo => {
        const f = fuente(nd, x);
        return f && generales[f.de] !== undefined ? generales[f.de] : valorDe(x);
      };
      const r = afuera.calcular(nd, Object.fromEntries(leidos.get(id)!.variables.map((x) => [x, general(x)])));
      if (typeof r === 'number') return r;
      if (typeof r === 'boolean') return Number(r);
      if (r === null) return NaN;
    }
    const c = compilar(id);
    if (!c) return NaN;
    const vals: Record<string, number> = {};
    for (const [x, k] of Object.entries(c.claves)) vals[k] = valorDe(x);
    try {
      return valor(c.expr, vals);
    } catch {
      return NaN;
    }
  };

  const valores: Record<string, number> = {};
  const finales: Record<string, number> = {}; // estadoFinal(m, x) → valor
  const escena: DatosEscena = { datos: [], tarjetas: [], marcos: [] };
  /** lo propio de la vuelta que corre: el elemento y su posición (Para cada) o la vuelta k (Iterar) */
  let vueltaEnCurso: { elemento?: number; posicion?: number; k?: number } = {};
  const valorFuente = (f: Fuente | null, estadosActuales?: Record<string, number>) => {
    if (!f) return NaN;
    if (f.tipo === 'estado') return estadosActuales?.[f.de.split(':')[1]] ?? NaN;
    if (f.tipo === 'final') return finales[f.de] ?? NaN;
    if (f.tipo === 'elemento') return vueltaEnCurso.elemento ?? NaN;
    if (f.tipo === 'posicion') return vueltaEnCurso.posicion ?? NaN;
    if (f.tipo === 'vuelta') return vueltaEnCurso.k ?? NaN;
    if (f.tipo === 'lista') return NaN;
    return valores[f.de] ?? NaN;
  };
  /** las listas de los datos (para recorrer con Para cada) */
  const listas: Record<string, number[]> = {};
  /** los valores que no son un número real: complejos, listas (de datos, de nodos y de un Para cada), matrices, textos y VERDADERO/FALSO */
  const generales: Record<string, ValorCalculo> = {};
  const valorGeneralDe = (f: Fuente | null): ValorCalculo => (f && generales[f.de] !== undefined ? generales[f.de] : valorFuente(f));
  /** un valor calculado, como valor de una tarjeta */
  const aValor = (x: number | null | ValorCalculo): Valor | undefined => {
    if (x === null) return undefined;
    if (typeof x === 'number') return Number.isFinite(x) ? Number(x.toPrecision(6)) : undefined;
    if (typeof x === 'string') return x;
    if (typeof x === 'boolean') return x ? 'VERDADERO' : 'FALSO';
    const corto = (y: number) => Number(y.toPrecision(6));
    if (Array.isArray(x)) return Array.isArray(x[0]) ? (x as number[][]).map((f) => f.map(corto)) : (x as number[]).map(corto);
    return { re: Number(x.re.toPrecision(6)), im: Number(x.im.toPrecision(6)) };
  };

  const tarjetaDe = (nd: NodoEditor, entradasValores: { de: string; variable: string; valor: number }[], resultado: number | null | ValorCalculo, estadosDelMarco: string[] = []) => {
    // adentro de un marco, los estados llevan su vuelta: xₖ₊₁ = (xₖ + a/xₖ)/2
    const mapa = (x: string, s: Nodo, lado: 'izq' | 'der') => (estadosDelMarco.includes(x) ? conVuelta(s, lado === 'izq') : s);
    const l = estadosDelMarco.length ? leerFormula(nd.texto, colores, mapa) : leidos.get(nd.id)!;
    const nombre = l.nombre ?? nd.id;
    const color = colores[nombre] ?? 'k';
    escena.tarjetas.push({
      id: nd.id, titulo: nd.titulo ?? (l.nombre ? `Cálculo de ${nombreEnTitulo(l.nombre)}` : 'Ecuación'), color,
      entradas: entradasValores.map((e) => ({ de: e.de, simbolo: mapa(e.variable, simbolo(e.variable, colores[e.variable]), 'der') })),
      ecuacion: l.nodo,
      resultado: { simbolo: l.nombre ? mapa(l.nombre, simbolo(l.nombre, color), 'izq') : fila(), valor: aValor(resultado), unidad: nd.unidad },
    });
  };

  // las entradas del programa: datos con su valor de prueba, en orden
  (p.entradas ?? []).forEach((en, k) => {
    const id = idEntrada(en.nombre);
    const val = en.prueba ?? NaN;
    valores[id] = typeof val === 'number' ? val : NaN;
    if (typeof val !== 'number') generales[id] = val;
    if (esLista(val)) listas[en.nombre] = val;
    escena.datos.push({ id, simbolo: simbolo(en.nombre, colores[en.nombre] ?? 'k'), valor: typeof val === 'number' && Number.isNaN(val) ? '—' : comoDato(val), unidad: en.unidad, ayuda: `Entrada ${k + 1} del programa${en.descripcion ? `: ${en.descripcion}` : ''}${en.prueba !== undefined ? ' (valor de prueba)' : ''}` });
  });

  for (const u of orden) {
    const m = marcos.find((x) => x.id === u);
    if (!m) {
      const nd = p.nodos.find((x) => x.id === u)!;
      const l = leidos.get(u)!;
      const nombre = l.nombre ?? u;
      // un dato: un número (o su valor de prueba), una lista, un complejo u otro valor que leyó la app
      const escrito = valorEscrito(l);
      if (escrito !== undefined) {
        const prueba = p.prueba?.[nombre];
        const val = prueba ?? escrito;
        valores[u] = typeof val === 'number' ? val : NaN;
        if (esLista(val)) listas[nombre] = val;
        if (typeof val !== 'number') generales[u] = val;
        escena.datos.push({ id: u, simbolo: simbolo(nombre, colores[nombre] ?? 'k'), valor: comoDato(val), unidad: nd.unidad, ...(prueba !== undefined ? { ayuda: `Valor de prueba (escrito: ${l.constante})` } : {}) });
        continue;
      }
      const fs = l.variables.map((x) => ({ variable: x, f: fuente(nd, x) }));
      for (const { variable, f } of fs) if (!f) problemas.push({ nodo: u, texto: `«${variable}» no está conectada: escribí un dato «${variable} = …» o vinculala a mano` });
      const ev = fs.map(({ variable, f }) => ({ de: f?.de ?? `libre:${variable}`, variable, valor: valorFuente(f) }));
      // el cálculo de la app, si lo hay (complejos, otros programas como funciones…)
      if (afuera.calcular) {
        const r = afuera.calcular(nd, Object.fromEntries(fs.map(({ variable, f }) => [variable, valorGeneralDe(f)])));
        if (r !== undefined) {
          if (typeof r === 'number') valores[u] = r;
          else if (r !== null) generales[u] = r;
          tarjetaDe(nd, ev, r);
          continue;
        }
      }
      // el resultado se calcula con el proceso paso a paso (el mismo que se muestra)
      const pr = proceso(l.nodo, ev.map((e) => ({ simbolo: simbolo(e.variable), valor: e.valor })), elecciones, formato);
      if (pr.resultado !== null && Number.isFinite(pr.resultado)) {
        valores[u] = pr.resultado;
        tarjetaDe(nd, ev, pr.resultado);
        continue;
      }
      // con complejos o listas: el mismo cálculo, con valores generales (sin paso a paso)
      const c = compilar(u);
      const g = c ? valorGeneral(c.expr, Object.fromEntries(Object.entries(c.claves).map(([x, k]) => [k, valorGeneralDe(fs.find((y) => y.variable === x)?.f ?? null)]))) : NaN;
      if (esValorUtil(g)) {
        generales[u] = g;
        if (typeof g === 'number') valores[u] = g;
        tarjetaDe(nd, ev, g);
        continue;
      }
      if (pr.motivo && fs.every((x) => x.f)) problemas.push({ nodo: u, texto: `la fórmula ${pr.motivo}` });
      tarjetaDe(nd, ev, pr.resultado);
      continue;
    }
    if (esParaCada(m)) {
      // Para cada: una vuelta por elemento de la lista; adentro, el elemento y su posición (desde 1)
      const lista = m.lista ? listas[m.lista] : undefined;
      if (!lista) problemas.push({ nodo: m.id, texto: m.lista ? `«${m.lista}» no es una lista: escribí un dato como «${m.lista} = [6; 7; 27]»` : 'el marco Para cada necesita una lista (clic derecho en el marco)' });
      const internosPC = [...m.nodos];
      const juntados: number[] = [];
      const trazaPC: Record<string, number>[] = [];
      const ultimosPC: Record<string, number> = {};
      (lista ?? []).forEach((x, j) => {
        vueltaEnCurso = { elemento: x, posicion: j + 1 };
        const deVuelta: Record<string, number> = {};
        for (const id of internosPC) {
          const nd = p.nodos.find((y) => y.id === id)!;
          deVuelta[id] = evaluar(id, (v) => {
            const f = fuente(nd, v);
            if (f?.tipo === 'nodo' && m.nodos.includes(f.de)) return deVuelta[f.de] ?? NaN;
            return valorFuente(f);
          });
          ultimosPC[id] = deVuelta[id];
        }
        trazaPC.push({ ...deVuelta });
        if (m.resultado) juntados.push(deVuelta[m.resultado]);
      });
      vueltaEnCurso = {};
      Object.assign(valores, ultimosPC);
      if (m.resultado) generales[resultadosDe(m.id)] = juntados;
      for (const id of internosPC) {
        const nd = p.nodos.find((y) => y.id === id)!;
        const l = leidos.get(id)!;
        tarjetaDe(nd, l.variables.map((v) => ({ de: fuente(nd, v)?.de ?? `libre:${v}`, variable: v, valor: NaN })), Number.isFinite(ultimosPC[id]) ? ultimosPC[id] : null);
      }
      const nombreLista = m.lista ?? 'L';
      escena.marcos!.push({
        id: m.id, tipo: 'paraCada', titulo: m.titulo ?? `cada ${nombreEnTitulo(elementoDeMarco(m))}`, tarjetas: internosPC, estados: [],
        lista: { de: daNombre.get(nombreLista) ?? nombreLista, simbolo: simbolo(nombreLista, colores[nombreLista]), elemento: simbolo(elementoDeMarco(m), colores[elementoDeMarco(m)]), valores: lista },
        ...(m.resultado ? { resultados: { de: m.resultado, simbolo: simbolo(salidaDeMarco(m), colores[nombreDe(m.resultado) ?? '']), valores: juntados.map((x) => Number(x.toPrecision(8))) } } : {}),
        resultado: { vueltas: lista?.length ?? 0, motivo: 'lista recorrida' },
        traza: { estados: trazaPC.map(() => ({})), tarjetas: trazaPC.map((t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Number(v.toPrecision(8))]))) },
      });
      continue;
    }
    // un marco: vueltas hasta la condición, la tolerancia o el máximo
    const nombresEstado = estados.get(m.id)!;
    const internos = [...m.nodos].sort((a, b) => {
      // adentro, en el orden en que se necesitan (los estados se leen de la vuelta anterior)
      const usa = (x: string, y: string) => leidos.get(x)!.variables.includes(nombreDe(y) ?? '') && !nombresEstado.includes(nombreDe(y) ?? '');
      return usa(a, b) ? 1 : usa(b, a) ? -1 : 0;
    });
    let actual: Record<string, number> = Object.fromEntries(nombresEstado.map((x) => [x, valores[daNombre.get(x)!] ?? NaN]));
    let cond: Condicion | null = null;
    if (m.condicion?.trim()) {
      try {
        cond = leerCondicion(m.condicion, colores);
      } catch (e) {
        problemas.push({ nodo: m.id, texto: `condición del marco: ${e instanceof Error ? e.message : 'no se entiende'}` });
      }
    }
    // las condiciones de alto (nodos Alto adentro del marco), unidas por «o» con la del marco
    const condAlto = (c: Condicion, idAlto: string, estadoVals: Record<string, number>) => {
      const nd = p.nodos.find((x) => x.id === idAlto)!;
      const lado = (l: LecturaFormula, k: string) => {
        const id = `alto:${idAlto}:${k}`;
        leidos.set(id, l);
        return evaluar(id, (x) => {
          const f = fuente(nd, x);
          return f?.tipo === 'estado' ? estadoVals[x] ?? NaN : valorFuente(f, estadoVals);
        });
      };
      const [a, b] = [lado(c.izq, 'i'), lado(c.der, 'd')];
      const r = c.rel;
      return r === '=' ? Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b)) : r === '<' ? a < b : r === '>' ? a > b : r === '≤' ? a <= b : r === '≥' ? a >= b : a !== b;
    };
    const evalCond = (estadoVals: Record<string, number>) => {
      if (m.altos.some((id) => condAlto(altos.get(id)!, id, estadoVals))) return true;
      if (!cond) return false;
      const lado = (l: LecturaFormula) => {
        const id = `cond:${m.id}:${l === cond!.izq ? 'i' : 'd'}`;
        leidos.set(id, l);
        return evaluar(id, (x) => estadoVals[x] ?? valores[daNombre.get(x) ?? ''] ?? NaN);
      };
      const [a, b] = [lado(cond.izq), lado(cond.der)];
      const r = cond.rel;
      return r === '=' ? Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(b)) : r === '<' ? a < b : r === '>' ? a > b : r === '≤' ? a <= b : r === '≥' ? a >= b : a !== b;
    };
    const maximo = Math.min(MAXIMO, Math.max(1, m.maximo ?? 100));
    const trazaEstados: Record<string, number>[] = [{ ...actual }];
    const trazaTarjetas: Record<string, number>[] = [];
    let motivo = 'máximo de vueltas';
    let vueltas = 0;
    const ultimos: Record<string, number> = {};
    while (vueltas < maximo) {
      vueltaEnCurso = { k: vueltas };
      if (evalCond(actual)) {
        motivo = 'condición cumplida';
        break;
      }
      const deVuelta: Record<string, number> = {};
      for (const id of internos) {
        const nd = p.nodos.find((x) => x.id === id)!;
        deVuelta[id] = evaluar(id, (x) => {
          const f = fuente(nd, x);
          if (f?.tipo === 'nodo' && m.nodos.includes(f.de)) return deVuelta[f.de] ?? NaN;
          return valorFuente(f, actual);
        });
        ultimos[id] = deVuelta[id];
      }
      trazaTarjetas.push({ ...deVuelta });
      const nuevo: Record<string, number> = { ...actual };
      for (const x of nombresEstado) nuevo[x] = deVuelta[adentro(m).get(x)!];
      vueltas++;
      const cambio = Math.max(0, ...nombresEstado.map((x) => Math.abs(nuevo[x] - actual[x])));
      actual = nuevo;
      trazaEstados.push({ ...actual });
      if (nombresEstado.some((x) => !Number.isFinite(actual[x]))) {
        motivo = 'error (un valor no es un número)';
        break;
      }
      if (m.tolerancia !== undefined && m.tolerancia !== null && cambio <= m.tolerancia) {
        motivo = 'convergió';
        break;
      }
    }
    vueltaEnCurso = {};
    for (const x of nombresEstado) finales[estadoFinal(m.id, x)] = actual[x];
    Object.assign(valores, ultimos);
    // la escena: el marco y sus tarjetas (con el valor de la última vuelta)
    for (const id of internos) {
      const nd = p.nodos.find((x) => x.id === id)!;
      const l = leidos.get(id)!;
      tarjetaDe(nd, l.variables.map((x) => {
        const f = fuente(nd, x);
        return { de: f?.de ?? `libre:${x}`, variable: x, valor: NaN };
      }), Number.isFinite(ultimos[id]) ? ultimos[id] : null, nombresEstado);
    }
    // los nodos Alto: tarjetas de condición adentro del marco
    for (const id of m.altos) {
      const nd = p.nodos.find((x) => x.id === id)!;
      const mapa = (x: string, s0: Nodo) => (nombresEstado.includes(x) ? conVuelta(s0, false) : s0);
      const c = leerCondicion(nd.texto, colores, mapa);
      const vars = [...new Set([...c.izq.variables, ...c.der.variables])];
      escena.tarjetas.push({
        id, titulo: nd.titulo ?? 'Alto', color: colores[vars[0]] ?? 'k', alto: { tolerancia: nd.tolerancia },
        entradas: vars.map((x) => ({ de: fuente(nd, x)?.de ?? `libre:${x}`, simbolo: mapa(x, simbolo(x, colores[x])) })), ecuacion: c.nodo,
      });
    }
    const usaK = [...m.nodos, ...m.altos].some((id) => (leidos.get(id)?.variables ?? [...(altos.get(id)?.izq.variables ?? []), ...(altos.get(id)?.der.variables ?? [])]).includes('k') && !daNombre.has('k'));
    const marco: DatosMarco = {
      id: m.id, titulo: m.titulo ?? nombresEstado.map(nombreEnTitulo).join(', '), tarjetas: [...internos, ...m.altos], vuelta: usaK ? { mostrar: true } : undefined,
      estados: nombresEstado.map((x) => ({ id: x, simbolo: simbolo(x, colores[x]), inicial: daNombre.get(x)!, nuevo: adentro(m).get(x)!, valorFinal: Number(actual[x].toPrecision(8)) })),
      condicion: cond?.nodo,
      tolerancia: m.tolerancia ?? undefined,
      maximo,
      resultado: { vueltas, motivo },
      traza: { estados: trazaEstados, tarjetas: trazaTarjetas.map((t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Number(v.toPrecision(8))]))) },
    };
    escena.marcos!.push(marco);
  }
  // las salidas del programa: una píldora por cada una, al final de su cable
  for (const sp of p.salidas ?? []) {
    const f = fuente({ id: `salida:${sp.nombre}`, texto: '' }, sp.variable);
    if (!f) {
      problemas.push({ nodo: `salida:${sp.nombre}`, texto: `la salida «${sp.nombre}» usa «${sp.variable}», que no está definida` });
      continue;
    }
    (escena.salidas ??= []).push({ id: `salida:${sp.nombre}`, de: f.de, simbolo: simbolo(sp.nombre, colores[sp.variable]) });
  }
  if (p.posiciones && Object.keys(p.posiciones).length) escena.posiciones = structuredClone(p.posiciones);
  return { escena, valores: { ...valores, ...finales }, resultados: { ...valores, ...finales, ...generales }, problemas };
}

let contador = 0;
export const nuevoId = () => `n${Date.now().toString(36)}${(contador++).toString(36)}`;

/** Mostrar el valor final de un estado como «x = …» (para el título del marco). */
export const nombreDelEstado = (x: string) => nombreLegible(x);

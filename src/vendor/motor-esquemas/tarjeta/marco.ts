// Marcos «Iterar» (y «Para cada»): un nodo que contiene otros. Lo que pasa de una vuelta a la
// siguiente viaja por los registros del borde (la misma idea que los lazos de los programas de flujo
// de datos): a la izquierda, el valor actual de cada estado (xₖ), que entra desde afuera con su valor
// inicial; a la derecha, el valor nuevo (xₖ₊₁), que sale del marco como valor final. Un valor de
// afuera que se usa adentro pasa por un túnel del borde izquierdo.

import type { Nodo } from '../notacion/arbol';
import type { RecorridoMarco } from './recorrido';
import type { Valor } from './valores';
import { fila, n, op, sub, v } from '../notacion/arbol';

/** Lo que le puede faltar a un estado para que su marco corra. */
export type FaltaDeEstado = 'inicial' | 'siguiente';

export interface EstadoMarco {
  id: string;
  /** símbolo del estado (sin índice): x, n */
  simbolo: Nodo;
  /**
   * De dónde sale su valor inicial (un dato o una tarjeta de afuera): el cable entra a su registro. Sin
   * esto, el valor inicial está escrito en el marco (`formulaInicial`).
   */
  inicial?: string;
  /** el valor inicial escrito en el marco, un número o una fórmula: el registro dice «x₀ = a/2» */
  formulaInicial?: Nodo;
  /** lo de afuera que usa `formulaInicial`: entra al marco por sus túneles */
  usaInicial?: { de: string; simbolo: Nodo }[];
  /** qué tarjeta de adentro da su valor nuevo */
  nuevo: string;
  /** valor final (lo pone la app, que es la que calcula) */
  valorFinal?: Valor;
  unidad?: string;
  /**
   * Lo que le falta (el marco se está armando): su registro va marcado como incompleto. La app pone el «?» en
   * `formulaInicial` o en `valorFinal`.
   */
  falta?: FaltaDeEstado[];
}

export interface DatosMarco {
  id: string;
  titulo: string;
  tipo?: 'iterar' | 'paraCada';
  estados: EstadoMarco[];
  /** las tarjetas que van adentro (por id) */
  tarjetas: string[];
  /** se detiene cuando esto se cumple */
  condicion?: Nodo;
  tolerancia?: number;
  maximo?: number;
  /** cómo terminó (lo pone la app). `motivo`: condición cumplida, convergió, máximo, ciclo, error… */
  resultado?: { vueltas: number; motivo: string };
  /**
   * Salidas del marco además del valor final de cada estado, cada una con su puerto en el borde derecho:
   * las vueltas que dio (`salidaMarco(m, 'vueltas')`), por qué paró (`salidaMarco(m, 'motivo')`) y el
   * historial de un estado, la lista de sus valores como vector (`historial(m, estado)`). Una salida que
   * usa alguna tarjeta se muestra aunque no esté acá.
   */
  salidas?: { vueltas?: boolean; motivo?: boolean; historial?: string[] };
  /**
   * El número de vuelta como valor de adentro (`vueltaActual(m)`), con su registro en el borde izquierdo.
   * Se muestra si alguna tarjeta lo usa, o con `mostrar`. `desde`: la primera vuelta es 0 (por defecto) o 1.
   */
  vuelta?: { simbolo?: Nodo; desde?: 0 | 1; mostrar?: boolean };
  /**
   * Para cada: la lista que entra (de un dato o una tarjeta de afuera), el elemento de cada vuelta
   * (`elementoDe(m)`) y su posición, desde 1 (`posicionDe(m)`), como registros de adentro.
   */
  lista?: {
    /** de dónde sale; sin esto, la lista está escrita en el marco (`simbolo` es su fórmula: x ∈ [1; 2; 3]) */
    de?: string;
    simbolo: Nodo;
    /** lo de afuera que usa la fórmula de la lista: entra al marco por sus túneles */
    usa?: { de: string; simbolo: Nodo }[];
    elemento: Nodo;
    posicion?: Nodo;
    /** los elementos: números, o listas si se recorre una matriz (una vuelta por fila) */
    valores?: Valor[];
  };
  /** Para cada: la tarjeta de adentro cuyo resultado se junta en la lista que sale (`resultadosDe(m)`) */
  resultados?: { de: string; simbolo: Nodo; valores?: Valor; unidad?: string };
  /**
   * Faceta «ejecución»: la traza vuelta por vuelta, para recorrerla. En la vuelta k, el valor de cada
   * estado al empezar (estados) y el resultado de cada tarjeta de adentro (tarjetas): números, complejos,
   * listas, matrices, fracciones o textos.
   */
  traza?: { estados: Record<string, Valor>[]; tarjetas?: Record<string, Valor>[] };
  /**
   * El historial de un estado, si no es la lista de números de su traza: una matriz (un estado que es una
   * lista) o un texto (estados que son complejos o textos). Por id de estado.
   */
  historiales?: Record<string, Valor>;
  /**
   * Con esto (aunque sea vacío), al lado del marco va el gráfico de su recorrido: cómo cambia un estado
   * vuelta a vuelta, o un valor contra otro. Usa la traza (en un Para cada, los resultados). Solo en los
   * marcos de afuera.
   */
  recorrido?: RecorridoMarco;
}

/** Id del valor actual de un estado (el que usan las tarjetas de adentro): «marco:estado:k». */
export const estadoActual = (marco: string, estado: string) => `${marco}:${estado}:k`;
/** Id del valor final de un estado (el que sale del marco): «marco:estado». */
export const estadoFinal = (marco: string, estado: string) => `${marco}:${estado}`;
/** Id del túnel por el que un valor de afuera entra al marco. */
export const tunel = (marco: string, origen: string) => `${marco}:túnel:${origen}`;

/** Id de una salida del marco: las vueltas que dio o por qué paró. */
export const salidaMarco = (marco: string, que: 'vueltas' | 'motivo') => `${marco}:salida:${que}`;
/** Id del historial de un estado (la lista de sus valores, vuelta por vuelta). */
export const historial = (marco: string, estado: string) => `${marco}:${estado}:historial`;
/** Id del número de vuelta k, como valor de adentro del marco. */
export const vueltaActual = (marco: string) => `${marco}:vuelta:k`;
/** Para cada: id del elemento de la vuelta y de su posición (desde 1). */
export const elementoDe = (marco: string) => `${marco}:elemento`;
export const posicionDe = (marco: string) => `${marco}:posición`;
/** Para cada: id de la lista de resultados que sale. */
export const resultadosDe = (marco: string) => `${marco}:resultados`;

/** Símbolo del valor inicial de un estado: x₀. */
export const conCero = (s: Nodo): Nodo => sub(s, n(0));
/** Lo de afuera que usa lo escrito en un marco (los valores iniciales de sus estados y su lista). */
export const usosDelMarco = (m: DatosMarco) => [...m.estados.flatMap((e) => e.usaInicial ?? []), ...(m.lista?.usa ?? [])];

/** Símbolo con índice de vuelta: xₖ o xₖ₊₁. */
export const conVuelta = (s: Nodo, siguiente: boolean): Nodo => sub(s, siguiente ? fila(v('k'), op('+'), n(1)) : v('k'));

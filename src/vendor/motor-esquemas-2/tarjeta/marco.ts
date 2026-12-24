// Marcos «Iterar» (y «Para cada»): un nodo que contiene otros. Lo que pasa de una vuelta a la
// siguiente viaja por los registros del borde (la misma idea que los lazos de los programas de flujo
// de datos): a la izquierda, el valor actual de cada estado (xₖ), que entra desde afuera con su valor
// inicial; a la derecha, el valor nuevo (xₖ₊₁), que sale del marco como valor final. Un valor de
// afuera que se usa adentro pasa por un túnel del borde izquierdo.

import type { Nodo } from '../notacion/arbol';
import { fila, n, op, sub, v } from '../notacion/arbol';

export interface EstadoMarco {
  id: string;
  /** símbolo del estado (sin índice): x, n */
  simbolo: Nodo;
  /** de dónde sale su valor inicial (un dato o una tarjeta de afuera) */
  inicial: string;
  /** qué tarjeta de adentro da su valor nuevo */
  nuevo: string;
  /** valor final (lo pone la app, que es la que calcula) */
  valorFinal?: number | string;
  unidad?: string;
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
  /** cómo terminó (lo pone la app) */
  resultado?: { vueltas: number; motivo: string };
  /**
   * Faceta «ejecución»: la traza vuelta por vuelta, para recorrerla. En la vuelta k, el valor de cada
   * estado al empezar (estados) y el resultado de cada tarjeta de adentro (tarjetas).
   */
  traza?: { estados: Record<string, number>[]; tarjetas?: Record<string, number>[] };
}

/** Id del valor actual de un estado (el que usan las tarjetas de adentro): «marco:estado:k». */
export const estadoActual = (marco: string, estado: string) => `${marco}:${estado}:k`;
/** Id del valor final de un estado (el que sale del marco): «marco:estado». */
export const estadoFinal = (marco: string, estado: string) => `${marco}:${estado}`;
/** Id del túnel por el que un valor de afuera entra al marco. */
export const tunel = (marco: string, origen: string) => `${marco}:túnel:${origen}`;

/** Símbolo con índice de vuelta: xₖ o xₖ₊₁. */
export const conVuelta = (s: Nodo, siguiente: boolean): Nodo => sub(s, siguiente ? fila(v('k'), op('+'), n(1)) : v('k'));

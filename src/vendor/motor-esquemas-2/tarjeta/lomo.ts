// Reparto de un título en renglones (o en columnas, en el lomo del modo vertical).
// Regla: si el texto no entra en el largo disponible, se agrega otra columna; nunca se corta.
// Con la cantidad mínima de columnas, se equilibran los largos para que queden parejas.

export interface Reparto {
  /** índices de palabras de cada renglón */
  lineas: number[][];
  /** largo del renglón más largo */
  largo: number;
  /** alguna palabra sola ya es más larga que lo disponible */
  desborda: boolean;
}

function codicioso(anchos: number[], espacio: number, limite: number): number[][] {
  const lineas: number[][] = [];
  let actual: number[] = [];
  let largo = 0;
  anchos.forEach((w, i) => {
    const nuevo = actual.length ? largo + espacio + w : w;
    if (actual.length && nuevo > limite + 1e-6) {
      lineas.push(actual);
      actual = [i];
      largo = w;
    } else {
      actual.push(i);
      largo = nuevo;
    }
  });
  if (actual.length) lineas.push(actual);
  return lineas;
}

const largoDe = (l: number[], anchos: number[], espacio: number) => l.reduce((s, i) => s + anchos[i], 0) + espacio * (l.length - 1);

export function repartir(anchos: number[], espacio: number, disponible: number): Reparto {
  if (!anchos.length) return { lineas: [], largo: 0, desborda: false };
  const mayor = Math.max(...anchos);
  const desborda = mayor > disponible + 1e-6;
  const tope = Math.max(disponible, mayor);
  const cantidad = codicioso(anchos, espacio, tope).length;
  // el largo más chico que mantiene la misma cantidad de renglones
  let lo = mayor;
  let hi = tope;
  for (let k = 0; k < 40 && hi - lo > 0.25; k++) {
    const m = (lo + hi) / 2;
    if (codicioso(anchos, espacio, m).length <= cantidad) hi = m;
    else lo = m;
  }
  const lineas = codicioso(anchos, espacio, hi);
  return { lineas, largo: Math.max(...lineas.map((l) => largoDe(l, anchos, espacio))), desborda };
}

/**
 * El largo más corto con el que el texto entra en `maxLineas` renglones (o columnas).
 * Sirve cuando lo disponible no alcanza: la tarjeta crece hasta ese largo en lugar de sumar columnas sin fin.
 */
export function largoMinimo(anchos: number[], espacio: number, maxLineas: number): number {
  if (!anchos.length) return 0;
  let lo = Math.max(...anchos);
  let hi = largoDe(anchos.map((_, i) => i), anchos, espacio);
  if (codicioso(anchos, espacio, lo).length <= maxLineas) return lo;
  for (let k = 0; k < 40 && hi - lo > 0.25; k++) {
    const m = (lo + hi) / 2;
    if (codicioso(anchos, espacio, m).length <= maxLineas) hi = m;
    else lo = m;
  }
  return hi;
}

export const palabras = (texto: string) => texto.trim().split(/\s+/).filter(Boolean);

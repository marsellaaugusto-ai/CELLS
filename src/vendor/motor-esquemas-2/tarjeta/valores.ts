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

import { delim, mat, n, sim, type Nodo } from '../notacion/arbol';

export type Vector = number[];
export type Matriz = number[][];
export type Valor = number | string | Vector | Matriz;

/** Hasta cuántas filas (o columnas) se escriben todas. */
export const MAXIMO_A_LA_VISTA = 6;
/** Cuando no entran: las primeras que se muestran (después van los puntos suspensivos y la última). */
const PRIMERAS = 4;

export const esArreglo = (v: Valor | undefined): v is Vector | Matriz => Array.isArray(v);
export const esMatriz = (v: Vector | Matriz): v is Matriz => v.length > 0 && Array.isArray(v[0]);

/** Las filas de un arreglo: un vector es una columna. */
export function filasDe(v: Vector | Matriz): number[][] {
  return esMatriz(v) ? v : v.map((x) => [x]);
}

/** La dimensión, para escribir al lado: «n = 3» un vector, «3×3» una matriz. */
export function textoDeDimension(v: Vector | Matriz): string {
  if (!esMatriz(v)) return `n = ${v.length}`;
  return `${v.length}×${Math.max(0, ...v.map((f) => f.length))}`;
}

/** Qué índices se muestran de un largo: todos, o los primeros, un salto (null) y el último. */
function aLaVista(largo: number): (number | null)[] {
  if (largo <= MAXIMO_A_LA_VISTA) return Array.from({ length: largo }, (_, i) => i);
  return [...Array.from({ length: PRIMERAS }, (_, i) => i), null, largo - 1];
}

/** El árbol de notación de un vector o una matriz: entre corchetes, recortado si es muy grande. */
export function arbolDeValor(v: Vector | Matriz, decimales?: number): Nodo {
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
      return x === undefined ? sim('') : n(x, decimales);
    }),
  );
  return delim('[', ']', mat(celdas, { alin: 'r' }));
}

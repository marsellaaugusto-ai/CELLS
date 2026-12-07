import type { Workbook } from '../model/types';
import { SheetDraft, workbook } from './draft';

// Linear algebra: the properties of a matrix A at a glance, and a symmetric matrix S with its
// signature. Uses the functions in engine/matrixFunctions.ts; the results spill (inverse,
// eigenvalues, Jordan form) and the matrices are drawn with brackets.

const A = [
  [3, 1, 0],
  [-1, 1, 0],
  [0, 0, 2],
];
const S = [
  [2, -1, 0],
  [-1, 2, -1],
  [0, -1, 2],
];

export function linearAlgebra(): Workbook {
  const s = new SheetDraft('Matrices');
  s.title('A1', 'Álgebra lineal · propiedades de una matriz');
  s.note('A2', 'Cambiá los números de A (celdas C6:E8): todo lo demás se recalcula. Las matrices que dan las fórmulas (inversa, autovalores, forma de Jordan) ocupan solas las celdas de al lado.');
  s.note('A3', 'Consigna: A tiene un solo autovalor (2, tres veces) y no es diagonalizable: su polinomio minimal tiene grado 2 y no 1. Cambiá el −1 de C7 por 1: ¿qué pasa con los autovalores y la forma de Jordan? ¿Y si la hacés simétrica?');

  const head = { bold: true, tint: 'blue' as const };
  const data = { tint: 'teal' as const, bold: true };
  const put = (row: number, col: string, m: number[][]) =>
    m.forEach((r, i) => r.forEach((x, j) => s.set(`${String.fromCharCode(col.charCodeAt(0) + j)}${row + i}`, x, data)));

  // The matrix A and what the functions say about it.
  s.set('C5', 'A', head);
  put(6, 'C', A);
  s.variable('C6:E8', 'A', 'La matriz que se estudia');

  const facts: [string, string][] = [
    ['Rango', '=RANGO.MATRIZ(C6:E8)'],
    ['Nulidad (dimensión del núcleo)', '=NULIDAD(C6:E8)'],
    ['Determinante', '=MDETERM(C6:E8)'],
    ['Traza (suma de los autovalores)', '=TRAZA(C6:E8)'],
    ['Norma de Frobenius', '=NORMA.MATRIZ(C6:E8)'],
    ['¿Simétrica?', '=ES.SIMETRICA(C6:E8)'],
    ['¿Invertible?', '=ES.INVERTIBLE(C6:E8)'],
    ['¿Diagonalizable?', '=ES.DIAGONALIZABLE(C6:E8)'],
    ['Polinomio característico det(A − λI)', '=POLI.CARACTERISTICO(C6:E8;VERDADERO)'],
    ['Polinomio minimal m(λ)', '=POLI.MINIMAL(C6:E8;VERDADERO)'],
  ];
  s.set('A10', 'Propiedades de A', head);
  facts.forEach(([label, f], i) => s.set(`A${11 + i}`, label).set(`B${11 + i}`, f, { bold: true }));

  // Results that are matrices: each spills into the cells beside its formula.
  const result = (col: string, title: string, formula: string, range: string, symbol: string, label: string) => {
    const [from, to] = range.split(':');
    const span = to.charCodeAt(0) - from.charCodeAt(0) + 1;
    s.set(`${col}5`, title, head).wide(`${col}5`, Math.max(2, span));
    s.set(`${col}6`, formula);
    s.matrix(range, symbol, label);
  };
  result('G', 'Autovalores', '=AUTOVALORES(C6:E8)', 'G6:G8', 'λ', 'Autovalores de A');
  result('I', 'Forma de Jordan', '=FORMA.JORDAN(C6:E8)', 'I6:K8', 'J', 'Forma de Jordan de A');
  result('M', 'Inversa', '=MINVERSA(C6:E8)', 'M6:O8', 'A_inv', 'Inversa de A');
  result('Q', 'Autovectores', '=AUTOVECTORES(C6:E8)', 'Q6:R8', 'V', 'Autovectores de A, en columnas');

  // A symmetric matrix: real eigenvalues, an orthogonal basis of eigenvectors, a signature.
  s.set('C24', 'S', head);
  put(25, 'C', S);
  s.variable('C25:E27', 'S', 'Una matriz simétrica');
  s.set('A29', 'Propiedades de S', head);
  const sFacts: [string, string][] = [
    ['¿Definida positiva?', '=ES.DEF.POSITIVA(C25:E27)'],
    ['Signatura (positivos, negativos, nulos)', '=SIGNATURA(C25:E27)'],
  ];
  sFacts.forEach(([label, f], i) => s.set(`A${30 + i}`, label).set(`B${30 + i}`, f, { bold: true }));
  // The signature spills over B:D.
  s.set('G24', 'Autovalores de S', head).wide('G24', 2);
  s.set('G25', '=AUTOVALORES(C25:E27)');
  s.matrix('G25:G27', 'μ', 'Autovalores de S');
  s.set('I24', 'Autovectores de S (ortonormales)', head).wide('I24', 4);
  s.set('I25', '=AUTOVECTORES(C25:E27)');
  s.matrix('I25:K27', 'Q', 'Autovectores de S: una base ortonormal');

  s.width('A', 'A', 260).width('B', 'B', 190).width('C', 'E', 56).width('G', 'R', 74);
  return workbook('Álgebra lineal', s);
}

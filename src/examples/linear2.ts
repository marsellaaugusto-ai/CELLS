import type { Workbook } from '../model/types';
import { newCanvas, newLayer, type CanvasSpec, type Layer } from '../canvas/types';
import { col, SheetDraft, workbook } from './draft';

// Linear algebra, second part: Gauss step by step, the LU, QR, Cholesky and SVD decompositions,
// Gram–Schmidt, least squares, vectors (dot and cross products, projections) and the dynamics
// xₖ₊₁ = A·xₖ of a Markov chain and a Leslie population. The functions are in
// engine/matrixFunctions.ts; the canvases read their matrices and parameters from the sheet.

const head = { bold: true, tint: 'blue' as const };
const data = { tint: 'teal' as const, bold: true };
const result = { bold: true };

/** Writes a matrix of numbers from a top-left cell, as data. */
function put(s: SheetDraft, top: string, m: number[][]) {
  const c0 = top.charCodeAt(0) - 65, r0 = Number(top.slice(1));
  m.forEach((r, i) => r.forEach((x, j) => s.set(`${col(c0 + j)}${r0 + i}`, x, data)));
}

/** A spilled result: its title above, the formula in the corner, and its brackets. */
function spilled(s: SheetDraft, range: string, title: string, formula: string, symbol: string, label: string) {
  const [from, to] = range.split(':');
  const above = `${from[0]}${Number(from.slice(1)) - 1}`;
  s.set(above, title, head).wide(above, Math.max(2, to.charCodeAt(0) - from.charCodeAt(0) + 1));
  s.set(from, formula);
  s.matrix(range, symbol, label);
}

function canvas(title: string, layer: Layer, place: CanvasSpec['place'] = 'card'): CanvasSpec {
  const c = newCanvas([layer], place);
  c.title = title;
  c.marks = false;
  return c;
}

function gauss(): SheetDraft {
  const s = new SheetDraft('Gauss');
  s.title('A1', 'Eliminación de Gauss paso a paso');
  s.note('A2', 'GAUSS.PASOS escribe cada operación de filas y la matriz que deja. Cambiá el paso k (B10) para ver una sola, o los números de [A | b].');
  s.set('C4', 'A | b', head).wide('C4', 4);
  s.set('A4', 'Ecuación', head);
  s.set('A5', '2x + y − z = 8').set('A6', '−3x − y + 2z = −11').set('A7', '−2x + y + 2z = −3');
  put(s, 'C5', [
    [2, 1, -1, 8],
    [-3, -1, 2, -11],
    [-2, 1, 2, -3],
  ]);
  s.variable('C5:F7', 'Ab', 'La matriz ampliada del sistema');

  s.set('A9', 'De a un paso', head);
  s.set('A10', 'paso k').set('B10', 2, data);
  s.set('A11', 'La operación k').set('B11', '=GAUSS.OPERACION(C5:F7;B10;VERDADERO)', result);
  s.set('A12', 'Total de operaciones').set('B12', '=CONTAR.SI(H5:H60;"F*")', result);
  spilled(s, 'C14:F16', 'La matriz después de k operaciones', '=GAUSS.PASO(C5:F7;B10;VERDADERO)', 'M_k', 'La matriz después de k operaciones de filas');

  s.set('A18', 'Solución', head);
  s.set('A19', 'Rouché–Frobenius').set('B19', '=CLASIFICAR.SISTEMA(C5:F7)', result).wide('B19', 6);
  spilled(s, 'B21:B23', '', '=RESOLVER.SISTEMA(C5:E7;F5:F7)', 'x', 'La solución del sistema');
  s.set('B20', 'x, y, z', head);
  s.note('A25', 'Sin el VERDADERO, GAUSS.PASOS y GAUSS.PASO se detienen en la forma escalonada (la eliminación hacia abajo); con él, siguen hasta la escalonada reducida.');

  s.set('H3', 'Todas las operaciones (Gauss–Jordan)', head).wide('H3', 5);
  s.set('H4', 'operación', head).set('I4', 'x', head).set('J4', 'y', head).set('K4', 'z', head).set('L4', 'b', head);
  s.set('H5', '=GAUSS.PASOS(C5:F7;VERDADERO)');
  s.width('A', 'A', 170).width('B', 'B', 150).width('C', 'F', 60).width('H', 'H', 170).width('I', 'L', 60);
  return s;
}

function decompositions(): SheetDraft {
  const s = new SheetDraft('Descomposiciones');
  s.title('A1', 'LU, QR, Cholesky, SVD y Gram–Schmidt');
  s.note('A2', 'Cada factor es una fórmula que ocupa las celdas de al lado. Al costado, el producto de los factores vuelve a dar la matriz.');

  s.set('B4', 'A', head);
  put(s, 'B5', [
    [2, 1, 1],
    [4, -6, 0],
    [-2, 7, 2],
  ]);
  s.variable('B5:D7', 'A', 'La matriz que se descompone');
  spilled(s, 'F5:H7', 'L (P·A = L·U)', '=LU(B5:D7)', 'L', 'L: triangular inferior con unos en la diagonal');
  spilled(s, 'J5:L7', 'U', '=LU(B5:D7;"U")', 'U', 'U: triangular superior');
  spilled(s, 'N5:P7', 'P (permutación)', '=LU(B5:D7;"P")', 'P', 'P: qué filas se intercambiaron');
  spilled(s, 'R5:T7', 'L·U', '=MMULT(F5:H7;J5:L7)', 'LU', 'L·U, que es P·A');

  spilled(s, 'F11:H13', 'Q (A = Q·R)', '=QR(B5:D7)', 'Q', 'Q: columnas ortonormales');
  spilled(s, 'J11:L13', 'R', '=QR(B5:D7;"R")', 'R', 'R: triangular superior');
  spilled(s, 'N11:P13', 'Qᵀ·Q (= I)', '=MMULT(TRANSPONER(F11:H13);F11:H13)', 'QtQ', 'Qᵀ·Q: la identidad, porque las columnas de Q son ortonormales');
  spilled(s, 'R11:T13', 'Q·R', '=MMULT(F11:H13;J11:L13)', 'QR', 'Q·R, que vuelve a ser A');

  s.set('B16', 'S (simétrica, definida positiva)', head).wide('B16', 3);
  put(s, 'B17', [
    [4, 2, 2],
    [2, 5, 3],
    [2, 3, 6],
  ]);
  s.variable('B17:D19', 'S', 'Una matriz simétrica definida positiva');
  spilled(s, 'F17:H19', 'Cholesky: L (S = L·Lᵀ)', '=CHOLESKY(B17:D19)', 'L_c', 'El factor de Cholesky de S');
  spilled(s, 'J17:L19', 'L·Lᵀ', '=MMULT(F17:H19;TRANSPONER(F17:H19))', 'LLt', 'L·Lᵀ, que vuelve a ser S');

  s.set('B22', 'W', head);
  put(s, 'B23', [
    [1, 1, 0],
    [1, 0, 1],
    [0, 1, 1],
  ]);
  s.variable('B23:D25', 'W', 'Tres columnas para ortonormalizar');
  spilled(s, 'F23:H25', 'Gram–Schmidt de las columnas de W', '=GRAM.SCHMIDT(B23:D25)', 'E', 'Una base ortonormal del espacio de las columnas de W');
  spilled(s, 'J23:L25', 'Eᵀ·E (= I)', '=MMULT(TRANSPONER(F23:H25);F23:H25)', 'EtE', 'Eᵀ·E: la identidad');

  s.set('A28', 'SVD de una matriz 2×2', head).wide('A28', 4);
  s.set('B29', 'M', head);
  put(s, 'B30', [
    [3, 0],
    [4, 5],
  ]);
  s.variable('B30:C31', 'M', 'La matriz de la SVD');
  spilled(s, 'E30:E31', 'σ', '=VALORES.SINGULARES(B30:C31)', 'σ', 'Los valores singulares de M');
  spilled(s, 'G30:H31', 'U', '=SVD(B30:C31)', 'U_s', 'U: adónde van las direcciones principales');
  spilled(s, 'J30:K31', 'Σ', '=SVD(B30:C31;"S")', 'Σ', 'Σ: los valores singulares en la diagonal');
  spilled(s, 'M30:N31', 'V', '=SVD(B30:C31;"V")', 'V_s', 'V: las direcciones que M estira más y menos');
  s.set('A33', 'paso del lienzo (0 a 3)').set('B33', 3, data);
  s.note('A34', 'El lienzo muestra M = U·Σ·Vᵀ como tres movimientos del círculo unidad: girar (Vᵀ), estirar (Σ) y girar (U). Tocá ▶ en el lienzo.');

  s.width('A', 'A', 150).width('B', 'T', 58).width('E', 'E', 70);
  s.layout.canvases = [canvas('SVD: girar, estirar, girar', newLayer('svd', 2, { params: { A: 'B30:C31', t: 'B33' } }))];
  return s;
}

function leastSquares(): SheetDraft {
  const s = new SheetDraft('Mínimos cuadrados');
  s.title('A1', 'Mínimos cuadrados: la recta (o el polinomio) que mejor ajusta');
  s.note('A2', 'A·c ≈ y no tiene solución exacta: c = MINIMOS.CUADRADOS(A; y) hace mínimo ‖A·c − y‖, y A·c es la proyección de y sobre las columnas de A.');
  const xs = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  const ys = [2.1, 1.4, 1.5, 2.2, 3.1, 4.6, 6.8, 9.1, 12.4, 15.6];
  s.set('A4', 'x', head).set('B4', 'y', head).set('D4', '1', head).set('E4', 'x', head).set('F4', 'ŷ = c₀ + c₁x', head).set('G4', 'residuo y − ŷ', head);
  xs.forEach((x, i) => {
    const r = 5 + i;
    s.set(`A${r}`, x, data).set(`B${r}`, ys[i], data).set(`D${r}`, 1).set(`E${r}`, `=A${r}`).set(`F${r}`, `=$J$5+$J$6*A${r}`).set(`G${r}`, `=B${r}-F${r}`);
  });
  s.variable('D5:E14', 'A', 'La matriz de diseño: una columna de unos y la de x');
  s.variable('B5:B14', 'y', 'Los datos');
  spilled(s, 'J5:J6', 'c (c₀, c₁)', '=MINIMOS.CUADRADOS(D5:E14;B5:B14)', 'c', 'Los coeficientes de la recta');
  s.set('I5', 'c₀').set('I6', 'c₁');
  s.set('I8', 'Σ residuos²').set('J8', '=SUMAPRODUCTO(G5:G14;G5:G14)', result);
  s.set('I9', 'Residuo · columnas (= 0)').set('J9', '=SUMAPRODUCTO(G5:G14;D5:D14)', result).set('K9', '=SUMAPRODUCTO(G5:G14;E5:E14)', result);
  spilled(s, 'M5:M14', 'proy de y sobre Col(A)', '=PROYECCION(B5:B14;D5:E14)', 'ŷ', 'La proyección de y: los valores de la recta');
  s.set('A17', 'grado').set('B17', 2, data);
  s.note('A18', 'El residuo es perpendicular a cada columna de A (J9 y K9 dan 0): son las ecuaciones normales AᵀA·c = Aᵀy. El grado del lienzo es B17: subilo: con 9 los diez puntos quedan sobre el polinomio, pero oscila.');
  s.width('A', 'B', 70).width('D', 'E', 46).width('F', 'G', 110).width('I', 'I', 170).width('J', 'K', 80).width('M', 'M', 120);
  s.layout.canvases = [canvas('Ajuste por mínimos cuadrados', newLayer('leastSquares', 0, { params: { data: 'A5:B14', n: 'B17' } }))];
  return s;
}

function vectors(): SheetDraft {
  const s = new SheetDraft('Vectores');
  s.title('A1', 'Productos escalar y vectorial, ángulos y proyecciones');
  s.note('A2', 'Mové u y v en el lienzo (o escribí sus componentes): el producto escalar, el ángulo y la proyección se recalculan.');
  s.set('B4', '1ª', head).set('C4', '2ª', head);
  s.set('A5', 'u').set('B5', 3, data).set('C5', 2, data);
  s.set('A6', 'v').set('B6', 4, data).set('C6', -1, data);
  s.set('A8', 'u·v').set('B8', '=PRODUCTO.ESCALAR(B5:C5;B6:C6)', result);
  s.set('A9', 'ángulo (grados)').set('B9', '=GRADOS(ANGULO.VECTORES(B5:C5;B6:C6))', result);
  s.set('A10', 'proyᵥ u').set('B10', '=PROYECCION(B5:C5;B6:C6)', result);
  s.set('A11', 'u − proyᵥ u (⟂ v)').set('B11', '=B5:C5-B10:C10', result);
  s.set('A12', '(u − proyᵥ u)·v').set('B12', '=PRODUCTO.ESCALAR(B11:C11;B6:C6)', result);

  s.set('A15', 'En el espacio', head);
  s.set('B15', 'x', head).set('C15', 'y', head).set('D15', 'z', head);
  s.set('A16', 'a').set('B16', 1, data).set('C16', 2, data).set('D16', 3, data);
  s.set('A17', 'b').set('B17', 4, data).set('C17', 5, data).set('D17', 6, data);
  s.set('A18', 'a × b').set('B18', '=PRODUCTO.VECTORIAL(B16:D16;B17:D17)', result);
  s.set('A19', '(a × b)·a y (a × b)·b').set('B19', '=PRODUCTO.ESCALAR(B18:D18;B16:D16)', result).set('C19', '=PRODUCTO.ESCALAR(B18:D18;B17:D17)', result);
  s.set('A20', 'área del paralelogramo |a × b|').set('B20', '=NORMA.MATRIZ(B18:D18)', result);
  s.set('A22', 'Proyección sobre un plano', head);
  s.set('F21', 'columnas del plano', head).wide('F21', 2);
  put(s, 'F22', [
    [1, 0],
    [0, 1],
    [1, 1],
  ]);
  s.variable('F22:G24', 'B', 'Dos vectores que generan un plano');
  s.set('A23', 'proyección de a sobre el plano').set('B23', '=PROYECCION(B16:D16;F22:G24)', result);
  s.note('A25', 'Proyectar sobre un plano es proyectar sobre el espacio de las columnas: lo mismo que mínimos cuadrados.');
  s.width('A', 'A', 220).width('B', 'D', 80).width('F', 'G', 60);
  s.layout.canvases = [canvas('Proyección y Gram–Schmidt', newLayer('projection', 0, { params: { ux: 'B5', uy: 'C5', vx: 'B6', vy: 'C6' } }))];
  return s;
}

function dynamics(): SheetDraft {
  const s = new SheetDraft('Dinámica');
  s.title('A1', 'xₖ₊₁ = A·xₖ: cadenas de Markov y poblaciones de Leslie');
  s.note('A2', 'ITERAR.MATRIZ escribe x₀, A·x₀, A²·x₀… una fila por paso. Al crecer k, xₖ se alinea con el autovector del autovalor más grande.');

  s.set('A4', 'Markov: el clima de mañana según el de hoy (columnas: hoy sol, nublado, lluvia)', head).wide('A4', 6);
  s.set('B5', 'sol', head).set('C5', 'nublado', head).set('D5', 'lluvia', head);
  put(s, 'B6', [
    [0.7, 0.3, 0.2],
    [0.2, 0.4, 0.3],
    [0.1, 0.3, 0.5],
  ]);
  s.set('A6', 'mañana sol').set('A7', 'mañana nublado').set('A8', 'mañana lluvia');
  s.variable('B6:D8', 'P', 'La matriz de transición: cada columna suma 1');
  s.set('F5', 'x₀', head);
  put(s, 'F6', [[1], [0], [0]]);
  s.variable('F6:F8', 'x0', 'Hoy: sol seguro');
  s.set('A10', 'pasos k').set('B10', 12, data);
  spilled(s, 'H6:H8', 'estado estacionario', '=ESTADO.ESTACIONARIO(B6:D8)', 'π', 'El estado que P deja fijo: P·π = π');
  s.set('A12', 'k', head).set('B12', 'sol', head).set('C12', 'nublado', head).set('D12', 'lluvia', head);
  s.set('A13', '=SECUENCIA(B10+1;1;0)');
  s.set('B13', '=ITERAR.MATRIZ(B6:D8;F6:F8;B10)');

  s.set('K4', 'Leslie: una población en tres edades', head).wide('K4', 5);
  s.set('K5', 'fertilidad y supervivencia', head).wide('K5', 3);
  put(s, 'K6', [
    [0, 1.5, 1.2],
    [0.6, 0, 0],
    [0, 0.8, 0],
  ]);
  s.variable('K6:M8', 'L', 'La matriz de Leslie');
  s.set('O5', 'x₀', head);
  put(s, 'O6', [[100], [50], [20]]);
  s.variable('O6:O8', 'p0', 'La población inicial por edad');
  spilled(s, 'Q6:Q8', 'autovalores', '=AUTOVALORES(K6:M8)', 'λ', 'Los autovalores de L: el mayor es la tasa de crecimiento');
  s.set('K10', 'pasos').set('L10', 20, data);
  s.note('K11', 'La primera fila son los hijos por individuo de cada edad; debajo de la diagonal, la fracción que sobrevive a la edad siguiente.', {});

  s.set('K14', 'En el plano: A 2×2', head).wide('K14', 3);
  put(s, 'K15', [
    [1.05, 0.3],
    [0.1, 0.8],
  ]);
  s.variable('K15:L16', 'A', 'Una matriz 2×2');
  put(s, 'N15', [[-2], [3]]);
  s.variable('N15:N16', 'y0', 'El punto de partida');
  s.set('K17', 'pasos').set('L17', 10, data);

  s.width('A', 'A', 120).width('B', 'D', 80).width('F', 'F', 50).width('H', 'H', 120).width('K', 'O', 60).width('Q', 'Q', 90);
  s.layout.canvases = [
    canvas('Markov', newLayer('dynamics', 0, { params: { A: 'B6:D8', x: 'F6:F8', k: 'B10' } }), 'tab'),
    canvas('Leslie', newLayer('dynamics', 1, { params: { A: 'K6:M8', x: 'O6:O8', k: 'L10' } }), 'tab'),
    canvas('Aᵏx en el plano', newLayer('dynamics', 2, { params: { A: 'K15:L16', x: 'N15:N16', k: 'L17' } }), 'tab'),
  ];
  return s;
}

export function linearAlgebra2(): Workbook {
  return workbook('Álgebra lineal II', gauss(), decompositions(), leastSquares(), vectors(), dynamics());
}

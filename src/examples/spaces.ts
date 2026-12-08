import type { Workbook } from '../model/types';
import { newCanvas, newLayer, type CanvasSpec, type Layer } from '../canvas/types';
import { SheetDraft, workbook } from './draft';

// Vector spaces drawn from the sheet: a linear combination over the grid of its vectors, a change
// of basis, the kernel and image of a matrix, the plane carried from I to A, the hunt for
// eigenvectors and Gram–Schmidt step by step. Each canvas reads its numbers from these cells, and
// the sheet's own functions (MDETERM, NUCLEO, AUTOVALORES, GRAM.SCHMIDT) say the same in numbers.

const head = { bold: true, tint: 'blue' as const };
const data = { tint: 'teal' as const, bold: true };
const result = { bold: true };

function canvas(title: string, layer: Layer): CanvasSpec {
  const c = newCanvas([layer], 'tab');
  c.title = title;
  c.marks = false;
  return c;
}

/** A row of numbers from a cell to the right: put(s, 6, [2, 1]) writes B6 and C6. */
function put(s: SheetDraft, row: number, values: number[]) {
  values.forEach((v, i) => s.set(`${'BCD'[i]}${row}`, v, data));
}

export function vectorSpaces(): Workbook {
  const s = new SheetDraft('Espacios');
  s.title('A1', 'Espacios vectoriales · combinaciones, bases, núcleo, autovectores');
  s.note('A2', 'Cada lienzo (las pestañas de abajo) lee sus números de estas celdas: cambiá una y cambia el dibujo; mové un deslizador del lienzo y cambia la celda.');
  s.note('A3', 'Consigna: en Autovectores reproducí θ (B38): ¿en qué ángulos A·x queda paralelo a x? En De I a A, ¿por qué el plano se aplasta en el camino cuando det A < 0?');

  s.set('A5', 'Combinación lineal w = a·u + b·v', head);
  s.set('A6', 'u');
  put(s, 6, [2, 1]);
  s.set('A7', 'v');
  put(s, 7, [1, 2]);
  s.set('A8', 'a').set('B8', 1.5, data);
  s.set('A9', 'b').set('B9', 1, data);
  s.slider('B8', { min: -3, max: 3, step: 0.1, mode: 'pingpong', seconds: 6 });
  s.slider('B9', { min: -3, max: 3, step: 0.1, mode: 'pingpong', seconds: 9 });
  s.set('A10', 'w = a·u + b·v').set('B10', '=B8*B6:C6+B9*B7:C7', result);
  s.set('A11', 'det [u v] (≠ 0: son una base)').set('B11', '=MDETERM(B6:C7)', result);

  s.set('A13', 'Cambio de base', head);
  s.set('A14', 'b₁');
  put(s, 14, [1, 1]);
  s.set('A15', 'b₂');
  put(s, 15, [-1, 1]);
  s.set('A16', 'p (en la base canónica)');
  put(s, 16, [3, 1]);
  s.set('A17', 'P = [b₁ b₂]').set('B17', '=TRANSPONER(B14:C15)', result);
  s.set('A19', '[p]_B = P⁻¹·p').set('B19', '=MMULT(MINVERSA(B17:C18);TRANSPONER(B16:C16))', result);

  s.set('A22', 'Núcleo e imagen', head);
  s.set('A23', 'A');
  put(s, 23, [1, 2]);
  put(s, 24, [2, 4]);
  s.set('A25', 'rango').set('B25', '=RANGO.MATRIZ(B23:C24)', result);
  s.set('A26', 'base del núcleo').set('B26', '=NUCLEO(B23:C24)', result);

  s.set('A29', 'De I a A', head);
  s.set('A30', 'A');
  put(s, 30, [1, 1]);
  put(s, 31, [0.5, -1]);
  s.set('A32', 't (0: I · 1: A)').set('B32', 1, data);
  s.slider('B32', { min: 0, max: 1, step: 0.02, mode: 'pingpong', seconds: 6 });
  s.set('A33', 'det A').set('B33', '=MDETERM(B30:C31)', result);

  s.set('A35', 'Autovectores', head);
  s.set('A36', 'A');
  put(s, 36, [2, 1]);
  put(s, 37, [1, 2]);
  s.set('A38', 'θ: x = (cos θ; sen θ)').set('B38', 0.5, data);
  s.slider('B38', { min: 0, max: 6.2832, step: 0.01, mode: 'loop', seconds: 12 });
  s.set('A39', 'autovalores').set('B39', '=AUTOVALORES(B36:C37)', result);

  s.set('A42', 'Gram–Schmidt', head);
  s.set('A43', 'v₁');
  put(s, 43, [3, 1]);
  s.set('A44', 'v₂');
  put(s, 44, [2, 2]);
  s.set('A45', 'paso (0 a 4)').set('B45', 0, data);
  s.slider('B45', { min: 0, max: 4, step: 1, mode: 'once', seconds: 6 });
  s.set('A46', 'q₁, q₂ (en columnas)').set('B46', '=GRAM.SCHMIDT(TRANSPONER(B43:C44))', result);

  s.width('A', 'A', 220).width('B', 'C', 90);
  s.layout.canvases = [
    canvas('Combinación lineal', newLayer('combination', 0, { params: { ux: 'B6', uy: 'C6', vx: 'B7', vy: 'C7', a: 'B8', b: 'B9' } })),
    canvas('Cambio de base', newLayer('changeBasis', 1, { params: { b1x: 'B14', b1y: 'C14', b2x: 'B15', b2y: 'C15', px: 'B16', py: 'C16' } })),
    canvas('Núcleo e imagen', newLayer('kernel', 2, { params: { A: 'B23:C24', x1: '2', x2: '1' } })),
    canvas('De I a A', newLayer('morph', 3, { params: { A: 'B30:C31', t: 'B32' } })),
    canvas('Autovectores', newLayer('eigen', 4, { params: { A: 'B36:C37', theta: 'B38' } })),
    canvas('Gram–Schmidt', newLayer('gramSchmidt', 5, { params: { v1x: 'B43', v1y: 'C43', v2x: 'B44', v2y: 'C44', step: 'B45' } })),
  ];
  return workbook('Espacios vectoriales', s);
}

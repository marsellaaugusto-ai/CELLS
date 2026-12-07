import type { Workbook } from '../model/types';
import { newCanvas, newLayer } from '../canvas/types';
import { SheetDraft, workbook } from './draft';

// The function canvas: a parabola with its tangent (drag the point), the conic of a 3×3 matrix,
// the column vectors of a 2×2 matrix and a polar rose. One canvas in each place it can live:
// floating, as a card, in the right panel and in its own tab.

export function functionCanvas(): Workbook {
  const s = new SheetDraft('Lienzo');
  s.title('A1', 'Lienzo de funciones · cálculo y álgebra lineal');
  s.note('A2', 'Cambiá los números de la hoja y mirá los lienzos. Arrastrá el punto de la parábola: escribe en B9 y la recta tangente lo sigue. Clic derecho en un lienzo para llevarlo a otro lugar.');
  const head = { bold: true, tint: 'blue' as const };
  const data = { tint: 'teal' as const, bold: true };

  s.set('A4', 'Parábola y recta tangente', head);
  s.set('A5', 'a').set('B5', 1, data);
  s.set('A6', 'b').set('B6', -2, data);
  s.set('A7', 'c').set('B7', -3, data);
  s.set('A9', 'Punto de tangencia (x₀, f(x₀))').set('B9', 2.5, data).set('C9', '=B5*B9^2+B6*B9+B7');
  s.set('A10', "Pendiente f'(x₀) = 2a·x₀ + b").set('B10', '=2*B5*B9+B6');

  s.set('A13', 'Cónica: [x y 1]·M·[x y 1]ᵀ = 0', head);
  const M = [[5, -3, 0], [-3, 5, 0], [0, 0, -8]];
  M.forEach((row, i) => row.forEach((v, j) => s.set(`${'BCD'[j]}${14 + i}`, v, data)));
  s.set('A14', 'M (5x² − 6xy + 5y² = 8)');
  s.matrix('B14:D16', 'M', 'Matriz de la cónica');

  s.set('A19', 'Vectores: las columnas de A', head);
  [[2, 1], [1, 3]].forEach((row, i) => row.forEach((v, j) => s.set(`${'BC'[j]}${20 + i}`, v, data)));
  s.set('A20', 'A');
  s.matrix('B20:C21', 'A', 'Dos vectores del plano');
  s.set('A23', 'det A (área del paralelogramo)').set('B23', '=MDETERM(B20:C21)');

  s.set('A26', 'Rosa polar r = cos(k·θ)', head);
  s.set('A27', 'k (pétalos: k si es impar, 2k si es par)').set('B27', 3, data);

  s.width('A', 'A', 250).width('B', 'D', 70);

  const tangent = newCanvas([
    newLayer('function', 0, { expr: 'B5*x^2 + B6*x + B7' }),
    newLayer('function', 1, { expr: 'B10*(x - B9) + C9' }),
    newLayer('points', 1, { range: 'B9:C9' }),
  ], 'float');
  tangent.title = 'Parábola y tangente';
  const conic = newCanvas([newLayer('conic', 2, { range: 'B14:D16' })], 'card');
  conic.title = 'Cónica de M';
  const vectors = newCanvas([newLayer('vectors', 0, { range: 'B20:C21' })], 'panel');
  vectors.title = 'Columnas de A';
  const rose = newCanvas([newLayer('polar', 4, { expr: 'cos(B27*θ)' })], 'tab');
  rose.title = 'Rosa polar';
  rose.axes = 'polar';
  s.layout.canvases = [tangent, conic, vectors, rose];
  return workbook('Lienzo de funciones', s);
}

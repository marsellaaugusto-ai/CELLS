import type { Workbook } from '../model/types';
import { newCanvas, newLayer } from '../canvas/types';
import { SheetDraft, workbook } from './draft';

// The function canvas: a parabola with its tangent (drag the point), the conic of a 3×3 matrix,
// the map a 2×2 matrix makes of the plane, a polar rose and a system of two lines. One canvas in each place it can live:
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
  s.set('F14', 'Tipo').set('G14', '=TIPO.CONICA(B14:D16)', { bold: true });
  s.set('F15', 'Centro (x; y)').set('G15', '=CENTRO.CONICA(B14:D16)');
  s.set('F16', 'Ecuación reducida').set('G16', '=CONICA.REDUCIDA(B14:D16)', { bold: true });

  s.set('A19', 'Transformación: A manda î y ĵ a sus columnas', head);
  [[2, 1], [1, 3]].forEach((row, i) => row.forEach((v, j) => s.set(`${'BC'[j]}${20 + i}`, v, data)));
  s.set('A20', 'A');
  s.matrix('B20:C21', 'A', 'Dos vectores del plano');
  s.set('A23', 'det A (área del paralelogramo)').set('B23', '=MDETERM(B20:C21)');
  s.set('A24', '¿Invertible?').set('B24', '=ES.INVERTIBLE(B20:C21)');

  s.set('A27', 'Rosa polar r = cos(k·θ)', head);
  s.set('A28', 'k (pétalos: k si es impar, 2k si es par)').set('B28', 3, data);

  s.set('A31', 'Sistema: a·x + b·y = c', head);
  s.set('B31', 'a', head).set('C31', 'b', head).set('D31', 'c', head);
  [[2, 1, 5], [1, -1, 1]].forEach((row, i) => row.forEach((v, j) => s.set(`${'BCD'[j]}${32 + i}`, v, data)));
  s.set('A32', 'Ecuación 1').set('A33', 'Ecuación 2');
  s.set('A35', 'Rouché–Frobenius').set('B35', '=CLASIFICAR.SISTEMA(B32:C33;D32:D33)', { bold: true });
  s.set('A36', 'Solución (x; y)').set('B36', '=RESOLVER.SISTEMA(B32:C33;D32:D33)');
  s.note('A38', 'Probá con 4 y 2 en la ecuación 2 (el doble de la 1): las rectas coinciden. Y con 4, 2 y 7: son paralelas.');

  s.set('A40', 'Coordenadas parabólicas (σ, τ)', head);
  s.note('A41', 'x = σ·τ, y = (τ² − σ²)/2. El lienzo busca el σ y el τ de cada punto y dibuja las dos parábolas que pasan por él.');
  s.set('B42', 'x', head).set('C42', 'y', head).set('D42', 'σ', head).set('E42', 'τ', head);
  [[3, 2], [-2, 1], [1, -1.5]].forEach(([x, y], i) => s.set(`B${43 + i}`, x, data).set(`C${43 + i}`, y, data));
  s.note('A47', '«Escribir los resultados en la hoja» (en Capas y datos) completa σ y τ en D43:E45.');

  s.width('A', 'A', 250).width('B', 'D', 70).width('B', 'B', 100).width('F', 'F', 120).width('G', 'G', 200);

  const tangent = newCanvas([
    newLayer('function', 0, { expr: 'B5*x^2 + B6*x + B7' }),
    newLayer('function', 1, { expr: 'B10*(x - B9) + C9' }),
    newLayer('points', 1, { range: 'B9:C9' }),
  ], 'float');
  tangent.title = 'Parábola y tangente';
  const conic = newCanvas([newLayer('conic', 2, { range: 'B14:D16' })], 'card');
  conic.title = 'Cónica de M';
  const vectors = newCanvas([newLayer('transform', 0, { range: 'B20:C21' })], 'panel');
  vectors.title = 'Transformación A';
  const rose = newCanvas([newLayer('polar', 4, { expr: 'cos(B28*θ)' })], 'tab');
  rose.title = 'Rosa polar';
  rose.axes = 'polar';
  const system = newCanvas([newLayer('system', 5, { range: 'B32:D33' })], 'tab');
  system.title = 'Sistema 2×2';
  const parabolic = newCanvas([newLayer('map', 6, { preset: 'parabolic', data: 'B43:C45', inverse: true })], 'tab');
  parabolic.title = 'Coordenadas parabólicas';
  s.layout.canvases = [tangent, conic, vectors, rose, system, parabolic];
  return workbook('Lienzo de funciones', s);
}

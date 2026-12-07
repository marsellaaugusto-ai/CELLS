import type { Workbook } from '../model/types';
import { newCanvas, newLayer } from '../canvas/types';
import { SheetDraft, workbook } from './draft';

// Complex numbers: two numbers z₁ and z₂ with their sum, product, quotient, modulus, argument,
// polar form and CCR, drawn on the Argand plane; and the n-th roots of a number, which form a
// regular polygon. Drag a z on the plane and every result follows.

export function complexNumbers(): Workbook {
  const s = new SheetDraft('Complejos');
  s.title('A1', 'Números complejos · el plano de Argand');
  s.note('A2', 'Los complejos se escriben como en Excel: 3+2i, 1-i, -i. Arrastrá z₁ o z₂ en el plano: la celda cambia y todos los resultados la siguen.');
  s.note('A3', 'CCR (coeficiente conjunto real): CCR(a+bi) = a + (bi)/i = a + b. Por ejemplo, CCR(3+2i) = 5.');
  const head = { bold: true, tint: 'blue' as const };
  const data = { tint: 'teal' as const, bold: true };

  s.set('A5', 'z₁').set('B5', '3+2i', data);
  s.set('A6', 'z₂').set('B6', '1-i', data);

  s.set('A8', 'Operaciones', head);
  const ops: [string, string][] = [
    ['z₁ + z₂', '=IM.SUM(B5;B6)'],
    ['z₁ · z₂', '=IM.PRODUCT(B5;B6)'],
    ['z₁ / z₂', '=IM.DIV(B5;B6)'],
    ['Conjugado de z₁', '=IM.CONJUGADA(B5)'],
  ];
  ops.forEach(([label, f], i) => s.set(`A${9 + i}`, label).set(`B${9 + i}`, f, { bold: true }));

  s.set('A14', 'Propiedades de z₁', head);
  const props: [string, string][] = [
    ['Parte real · imaginaria', '=IM.REAL(B5)'],
    ['Módulo |z₁|', '=IM.ABS(B5)'],
    ['Argumento (grados)', '=GRADOS(IM.ANGULO(B5))'],
    ['Forma polar r∠θ', '=IM.POLAR(B5)'],
    ['CCR(z₁) = a + b', '=CCR(B5)'],
    ['CCR(z₂)', '=CCR(B6)'],
  ];
  props.forEach(([label, f], i) => s.set(`A${15 + i}`, label).set(`B${15 + i}`, f, { bold: true }));
  s.set('C15', '=IMAGINARIO(B5)', { bold: true });

  s.set('A23', 'Raíces n-ésimas', head);
  s.set('A24', 'w').set('B24', '8i', data);
  s.set('A25', 'n').set('B25', 5, data);
  s.set('A26', 'Las n raíces de w (desbordan hacia abajo)').set('B26', '=IM.RAICES(B24;B25)');
  s.note('D24', 'Cambiá n: las raíces son los vértices de un polígono regular de n lados, centrado en 0.');

  s.set('E4', 'z ↦ z² y las ternas pitagóricas', head);
  s.set('E5', 'z (entero de Gauss)', head).set('F5', 'z²', head).set('G5', '|z²|', head);
  ['2+i', '3+2i', '4+i', '5+2i'].forEach((z, i) => {
    s.set(`E${6 + i}`, z, data).set(`F${6 + i}`, `=IM.POT(E${6 + i};2)`, { bold: true }).set(`G${6 + i}`, `=IM.ABS(F${6 + i})`, { bold: true });
  });
  s.note('E11', 'Si z = a+bi, z² = (a²−b²) + 2ab·i y |z²| = a² + b²: los catetos y la hipotenusa son enteros. (2+i)² = 3+4i da 3² + 4² = 5².');

  s.width('A', 'A', 250).width('B', 'B', 170).width('C', 'C', 90).width('E', 'E', 150).width('F', 'G', 90);

  const ops1 = newCanvas([newLayer('complex', 0, { range: 'B5:B6' }), newLayer('complex', 1, { range: 'B9:B11' })], 'float');
  ops1.title = 'z₁, z₂ y sus operaciones';
  ops1.axes = 'polar';
  const roots = newCanvas([newLayer('complex', 4, { range: 'B26:B45' })], 'card');
  roots.title = 'Raíces n-ésimas de w';
  roots.axes = 'polar';
  const square = newCanvas([newLayer('map', 0, { preset: 'square', data: 'E6:E9', triangles: true })], 'tab');
  square.title = 'z ↦ z²';
  s.layout.canvases = [ops1, roots, square];
  return workbook('Números complejos', s);
}

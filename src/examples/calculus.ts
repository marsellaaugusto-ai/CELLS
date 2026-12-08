import type { Workbook } from '../model/types';
import { newCanvas, newLayer } from '../canvas/types';
import { SheetDraft, workbook } from './draft';

// Calculus on the canvas, with its parameters in the sheet: the secant that becomes the tangent
// as h → 0, Riemann sums and their error, Taylor polynomials term by term, Euler's method next to
// the exact solution, and an area in polar coordinates. Each canvas reads its parameters from
// these cells: moving a slider writes the cell, and the sheet's own formulas follow.

export function calculus(): Workbook {
  const s = new SheetDraft('Cálculo');
  s.title('A1', 'Cálculo · límites, integrales, series y ecuaciones diferenciales');
  s.note('A2', 'Los parámetros de los lienzos son las celdas celestes: mové un deslizador del lienzo y cambia la celda (o escribí en la celda y cambia el lienzo).');
  const head = { bold: true, tint: 'blue' as const };
  const data = { tint: 'teal' as const, bold: true };
  const result = { bold: true };

  s.set('A4', 'Secante → tangente de f(x) = sen(x) + x/2', head);
  s.set('A5', 'x₀').set('B5', 1, data);
  s.set('A6', 'h').set('B6', 0.5, data);
  s.set('A7', 'Pendiente de la secante').set('B7', '=(SENO(B5+B6)+(B5+B6)/2-(SENO(B5)+B5/2))/B6', result);
  s.set('A8', "Pendiente de la tangente f'(x₀) = cos x₀ + ½").set('B8', '=COS(B5)+1/2', result);
  s.set('A9', 'Diferencia (→ 0 cuando h → 0)').set('B9', '=B7-B8', result);

  s.set('A11', 'Sumas de Riemann de 1 + sen(x)', head);
  s.set('A12', 'desde a').set('B12', 0, data);
  s.set('A13', 'hasta b').set('B13', 3, data);
  s.set('A14', 'n').set('B14', 6, data);
  s.set('A15', 'Δx = (b − a)/n').set('B15', '=(B13-B12)/B14', result);
  s.set('A16', 'Integral exacta (b − a) − cos b + cos a').set('B16', '=(B13-B12)-COS(B13)+COS(B12)', result);
  s.set('A17', 'Suma del punto medio').set('B17', '=(B13-B12)+B15*SENO((B13-B12)/2)*SENO((B12+B13)/2)/SENO(B15/2)', result);
  s.set('A18', 'Error').set('B18', '=B17-B16', result);
  s.note('A19', 'La suma del punto medio de sen tiene forma cerrada: Σ sen(a + (k − ½)Δx) = sen(nΔx/2)·sen(a + nΔx/2) / sen(Δx/2).');

  s.set('A21', 'Taylor de sen(x)', head);
  s.set('A22', 'centro a').set('B22', 0, data);
  s.set('A23', 'grado n').set('B23', 3, data);
  s.set('A24', 'x').set('B24', 1, data);
  s.set('A25', 'sen(x)').set('B25', '=SENO(B24)', result);
  s.set('A26', 'Pₙ(x): la suma de los términos').set('B26', '=SUMA(F22:F31)', result);
  s.set('A27', 'Error |sen(x) − Pₙ(x)|').set('B27', '=ABS(B25-B26)', result);
  s.set('E21', 'k', head).set('F21', 'sen⁽ᵏ⁾(a)/k! · (x − a)ᵏ', head);
  for (let k = 0; k < 10; k++) {
    const r = 22 + k;
    s.set(`E${r}`, k).set(`F${r}`, `=SI(E${r}<=$B$23;SENO($B$22+E${r}*PI()/2)/FACT(E${r})*($B$24-$B$22)^E${r};0)`);
  }
  s.note('E34', 'Las derivadas de sen se repiten cada cuatro: sen⁽ᵏ⁾(a) = sen(a + k·π/2).');

  s.set('A29', "Euler: y' = x − y", head);
  s.set('A30', 'x₀').set('B30', -2, data);
  s.set('A31', 'y₀').set('B31', 1, data);
  s.set('A32', 'paso h').set('B32', 0.5, data);
  s.set('A33', 'hasta x').set('B33', 3, data);
  s.set('A34', 'Solución exacta en x: x − 1 + (y₀ − x₀ + 1)·e^(x₀ − x)').set('B34', '=B33-1+(B31-B30+1)*EXP(B30-B33)', result);
  s.set('H21', 'k', head).set('I21', 'xₖ', head).set('J21', 'yₖ (Euler)', head);
  s.set('H22', 0).set('I22', '=B30').set('J22', '=B31');
  for (let k = 1; k <= 10; k++) {
    const r = 22 + k;
    s.set(`H${r}`, k).set(`I${r}`, `=I${r - 1}+$B$32`).set(`J${r}`, `=J${r - 1}+$B$32*(I${r - 1}-J${r - 1})`);
  }
  s.note('H33', 'Cada paso sigue la pendiente del punto donde está: yₖ₊₁ = yₖ + h·(xₖ − yₖ).');

  s.set('A36', 'Área en polares de r = 1 + cos θ', head);
  s.set('A37', 'θ hasta β').set('B37', 1.5708, data);
  s.set('A38', 'Área de 0 a β: ½(3β/2 + 2 sen β + sen 2β / 4)').set('B38', '=(3*B37/2+2*SENO(B37)+SENO(2*B37)/4)/2', result);
  s.set('A39', 'La vuelta entera: 3π/2').set('B39', '=3*PI()/2', result);

  s.width('A', 'A', 330).width('B', 'B', 110).width('E', 'E', 40).width('F', 'F', 190).width('H', 'H', 40).width('I', 'J', 90);

  const secant = newCanvas([newLayer('secant', 0, { params: { x0: 'B5', h: 'B6' } })], 'card');
  secant.title = 'Secante y tangente';
  const sums = newCanvas([newLayer('riemann', 1, { expr: '1 + sen(x)', params: { a: 'B12', b: 'B13', n: 'B14', rule: 'mid' } })], 'tab');
  sums.title = 'Sumas de Riemann';
  const taylor = newCanvas([newLayer('taylor', 2, { expr: 'sen(x)', params: { a: 'B22', n: 'B23' } })], 'tab');
  taylor.title = 'Taylor';
  const euler = newCanvas([newLayer('slope', 3, { expr: 'x - y', params: { x0: 'B30', y0: 'B31', h: 'B32', xf: 'B33' } })], 'tab');
  euler.title = 'Euler';
  const polar = newCanvas([newLayer('polarArea', 4, { expr: '1 + cos(θ)', params: { a: '0', b: 'B37', n: '8' } })], 'tab');
  polar.title = 'Área polar';
  polar.axes = 'polar';
  s.layout.canvases = [secant, sums, taylor, euler, polar];
  return workbook('Cálculo', s);
}

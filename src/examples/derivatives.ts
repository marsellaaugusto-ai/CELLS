import type { Workbook } from '../model/types';
import { newCanvas, newLayer } from '../canvas/types';
import { SheetDraft, workbook } from './draft';

// DERIVAR, DERIVADA, INTEGRAR and EVALUAR on a few functions, the nice ones and the ones with a
// catch: a corner, a jump, an asymptote, an integral that diverges and one that converges even
// though f blows up. Each catch leaves a note on its cell (the amber corner). The canvas draws f,
// f′ and ∫f for the function in B4, from a in B5, measured at x₀ in B6.

export function derivatives(): Workbook {
  const s = new SheetDraft('Derivadas');
  s.title('A1', 'Derivadas e integrales · con números y con símbolos');
  s.note('A2', 'La función va entre comillas. Pasá el mouse por una celda con la esquina ámbar para ver qué pasa ahí (también aparece abajo al elegirla).');
  s.width('A', 'A', 230);
  s.width('B', 'B', 210);
  s.width('C', 'C', 120);
  const head = { bold: true, tint: 'blue' as const };
  const data = { tint: 'teal' as const, bold: true };
  const result = { bold: true };

  s.set('A3', 'Una función y sus derivadas', head);
  s.set('A4', 'f(x)').set('B4', 'x sen(x)', data);
  s.set('A5', 'a (la primitiva empieza acá)').set('B5', 0, data);
  s.set('A6', 'x₀').set('B6', 2, data);
  s.set('A7', "f'(x), con símbolos").set('B7', '=DERIVADA(B4)', result);
  s.set('A8', "f''(x)").set('B8', '=DERIVADA(B4; 2)', result);
  s.set('A9', "f'(x₀), con números").set('B9', '=DERIVAR(B4; B6)', result);
  s.set('A10', "f'(x₀), de la fórmula de B7").set('B10', '=EVALUAR(B7; B6)', result);
  s.set('A11', '∫ de a a x₀').set('B11', '=INTEGRAR(B4; B5; B6)', result);
  s.set('A12', 'Primitiva: sen x − x cos x, en x₀').set('B12', '=SENO(B6)-B6*COS(B6)-(SENO(B5)-B5*COS(B5))', result);

  s.set('A14', 'Integrales conocidas', head);
  s.set('A15', '∫ e^(−x²) en toda la recta = √π').set('B15', '=INTEGRAR("e^(-x^2)"; "-inf"; "inf")', result).set('C15', '=RAIZ(PI())');
  s.set('A16', '∫ 1/(1 + x²) de 0 a ∞ = π/2').set('B16', '=INTEGRAR("1/(1+x^2)"; 0; "inf")', result).set('C16', '=PI()/2');
  s.set('A17', '∫ 1/√x de 0 a 1 = 2 (f se dispara en 0)').set('B17', '=INTEGRAR("1/raiz(x)"; 0; 1)', result);
  s.set('A18', '∫ ln x de 0 a 1 = −1').set('B18', '=INTEGRAR("ln(x)"; 0; 1)', result);

  s.set('A20', 'Donde no hay derivada o la integral no existe', head);
  s.set('A21', '|x| en 0: un pico').set('B21', '=DERIVAR("abs(x)"; 0)', result);
  s.set('A22', '∛x en 0: tangente vertical').set('B22', '=DERIVAR("cbrt(x)"; 0)', result);
  s.set('A23', '1/x en 0: asíntota').set('B23', '=DERIVAR("1/x"; 0)', result);
  s.set('A24', 'signo(x) en 0: un salto').set('B24', '=DERIVAR("signo(x)"; 0)', result);
  s.set('A25', 'sen(x)/x en 0: un hueco').set('B25', '=DERIVAR("sen(x)/x"; 0)', result);
  s.set('A26', '∫ 1/x de 0 a 1: diverge').set('B26', '=INTEGRAR("1/x"; 0; 1)', result);
  s.set('A27', '∫ 1/x de 1 a ∞: diverge').set('B27', '=INTEGRAR("1/x"; 1; "inf")', result);

  s.set('A29', 'Con una celda en la función', head);
  s.set('A30', 'k').set('B30', 3, data);
  s.set('A31', 'd/dx de k·x²').set('B31', '=DERIVADA("B30·x^2")', result);
  s.set('A32', 'en x = 1').set('B32', '=DERIVAR("B30·x^2"; 1)', result);

  const canvas = newCanvas([newLayer('derivInt', 0, { expr: 'x sen(x)', params: { a: 'B5', x0: 'B6' } })], 'card');
  canvas.title = 'f, f′ y ∫f';
  s.layout.canvases = [canvas];
  return workbook('Derivadas e integrales', s);
}

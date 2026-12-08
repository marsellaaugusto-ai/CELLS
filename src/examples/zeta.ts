import type { Workbook } from '../model/types';
import { newCanvas, newLayer } from '../canvas/types';
import type { View3DSpec } from '../view3d/types';
import { SheetDraft, workbook } from './draft';

// Riemann's ζ: the relief of ζ(s) over the complex plane (the pole at 1, the trivial zeros on the
// negative axis, the nontrivial ones on Re s = ½), the critical line through Hardy's Z(t), and
// Euler's product over the primes next to the series, with Dirichlet's L(s, χ₄) beside them.

/** The first nontrivial zeros: ζ(½ + it) = 0 at these t. */
const ZEROS = [14.134725142, 21.022039639, 25.010857580, 30.424876126, 32.935061588];

/** Rows of the series' table. */
const N = 200;

export function riemannZeta(): Workbook {
  const s = new SheetDraft('Zeta');
  s.title('A1', 'La función zeta de Riemann · ζ(s) = Σ 1/nˢ = Π 1/(1 − p⁻ˢ)');
  s.note('A2', 'ζ(s) suma 1/nˢ para Re s > 1 y se extiende a todo el plano complejo salvo s = 1, donde tiene un polo. Sus ceros no triviales parecen estar todos sobre Re s = ½: es la hipótesis de Riemann.');
  s.note('A3', 'Consigna: reproducí t (B6) y mirá |ζ(s)| caer a 0 en cada cero. Cambiá σ (B5) fuera de ½: ¿siguen apareciendo ceros? Abajo, subí N y compará la serie, el producto sobre los primos y ζ(s). En el relieve 3D los ceros son pozos y el polo en s = 1, una torre.');
  const head = { bold: true, tint: 'blue' as const };
  const data = { tint: 'teal' as const, bold: true };
  const result = { bold: true, numFmtCode: '0.000000' };

  s.set('A5', 'σ = Re s').set('B5', 0.5, data);
  s.slider('B5', { min: -1, max: 2, step: 0.05, mode: 'pingpong', seconds: 8 });
  s.set('A6', 't = Im s').set('B6', 14.134725142, data);
  s.slider('B6', { min: 0, max: 40, step: 0.02, mode: 'loop', seconds: 30 });
  s.variable('B5', 'σ', 'Parte real de s');
  s.variable('B6', 't', 'Parte imaginaria de s');
  s.set('A7', 's = σ + it').set('B7', '=COMPLEJO(B5;B6)', { bold: true });
  s.set('A8', 'ζ(s)').set('B8', '=ZETA(B7)', { bold: true });
  s.set('A9', '|ζ(s)|').set('B9', '=IM.ABS(B8)', result);
  s.set('A10', 'Z(t) de Hardy (en σ = ½, |Z| = |ζ|)').set('B10', '=Z.HARDY(B6)', result);
  s.set('A11', 'ζ(2) = π²/6').set('B11', '=ZETA(2)', result);

  s.set('A13', 'Ceros no triviales: t', head).set('B13', '|ζ(½ + it)|', head);
  ZEROS.forEach((t, i) => {
    s.set(`A${14 + i}`, t, { numFmtCode: '0.000000', align: 'left' });
    s.set(`B${14 + i}`, `=IM.ABS(ZETA(COMPLEJO(0,5;A${14 + i})))`, { numFmtCode: '0.0E+00' });
  });
  s.note('A19', 'Ceros triviales: −2, −4, −6… =ZETA(-2) da 0.');

  // Euler's product, the series and Dirichlet's L, for a real s > 1 and N terms.
  s.set('A21', 'Serie y producto de Euler', head);
  s.set('A22', 's (real, mayor que 1)').set('B22', 2, data);
  s.slider('B22', { min: 1.05, max: 4, step: 0.05, mode: 'pingpong', seconds: 8 });
  s.set('A23', 'N: hasta dónde se suma').set('B23', 20, data);
  s.slider('B23', { min: 1, max: N, step: 1, mode: 'once', seconds: 10 });
  s.variable('B22', 's', 'Exponente real');
  s.variable('B23', 'N', 'Cantidad de términos');
  const last = 21 + N;
  s.set('A24', 'Serie Σ 1/nˢ, n ≤ N').set('B24', `=SUMA(E22:E${last})`, result);
  s.set('A25', 'Producto Π 1/(1 − p⁻ˢ), p ≤ N primo').set('B25', `=PRODUCTO(F22:F${last})`, result);
  s.set('A26', 'ζ(s)').set('B26', '=ZETA(B22)', result);
  s.set('A27', 'Error de la serie').set('B27', '=B26-B24', { numFmtCode: '0.0E+00' });
  s.set('A28', 'Error del producto').set('B28', '=B26-B25', { numFmtCode: '0.0E+00' });
  s.set('A30', 'L(s, χ₄) = 1 − 1/3ˢ + 1/5ˢ − 1/7ˢ + …', head);
  s.set('A31', 'Suma hasta N').set('B31', `=SUMA(G22:G${last})`, result);
  s.set('A32', 'L(s, χ₄)').set('B32', '=L.DIRICHLET(B22;-4)', result);
  s.set('A33', 'L(1, χ₄) = π/4 (Leibniz)').set('B33', '=L.DIRICHLET(1;-4)', result);
  s.set('A34', 'π/4').set('B34', '=PI()/4', result);
  s.note('A35', 'χ₄(n) es 1, 0, −1, 0, … según n mod 4. =L.DIRICHLET(s; d) usa el carácter (d/n); también acepta un rango con χ(1)…χ(q).');

  s.set('D21', 'n', head).set('E21', '1/nˢ', head).set('F21', 'Factor de Euler', head).set('G21', 'χ₄(n)/nˢ', head);
  for (let n = 1; n <= N; n++) {
    const r = 21 + n;
    s.set(`D${r}`, n);
    s.set(`E${r}`, `=SI(D${r}<=$B$23;D${r}^(-$B$22);0)`, { numFmtCode: '0.000000' });
    s.set(`F${r}`, `=SI(Y(ES.PRIMO(D${r});D${r}<=$B$23);1/(1-D${r}^(-$B$22));1)`, { numFmtCode: '0.000000' });
    s.set(`G${r}`, `=SI(Y(ES.IMPAR(D${r});D${r}<=$B$23);(-1)^((D${r}-1)/2)/D${r}^$B$22;0)`, { numFmtCode: '0.000000' });
  }
  s.width('A', 'A', 230).width('B', 'B', 160).width('D', 'D', 130).width('E', 'G', 120);

  const critical = newCanvas([
    newLayer('function', 0, { expr: 'hardy(x)' }),
    newLayer('points', 1, { range: 'A14:B18' }),
  ], 'tab');
  critical.title = 'La recta crítica: Z(t)';
  s.layout.canvases = [critical];

  const views: View3DSpec[] = [
    { id: `${s.id}-zeta`, kind: 'complex', title: 'ζ(s): altura ln|ζ|, color arg ζ', expr: 'zeta(z)', x0: '-1', x1: '2', y0: '-1', y1: '35', n: 120 },
    { id: `${s.id}-ceros`, kind: 'complex', title: 'Los primeros ceros, de cerca', expr: 'zeta(z)', x0: '0', x1: '1', y0: '12', y1: '27', n: 100, closed: true },
  ];
  s.layout.views3d = views;
  return workbook('Zeta de Riemann', s);
}

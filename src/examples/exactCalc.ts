import type { Workbook } from '../model/types';
import { SheetDraft, at, col, workbook } from './draft';

// Exact calculation with fractions (BigInt): where the sheet's decimals (doubles) round, and what
// the exact functions give instead. 0,1 + 0,2; Heron's method with every digit; the Hilbert
// matrix, whose inverse in doubles goes wrong; and numbers with hundreds of digits.

/** The Hilbert matrix's size and where its blocks go on the "Hilbert" sheet (0-based rows). */
export const HILB = (() => {
  const n = 9;
  const h0 = 4; // H with decimals
  const i0 = h0 + n + 1; // MINVERSA(H)
  const e0 = i0 + n; // distance of H·H⁻¹ to the identity
  const x0 = e0 + 3; // H with fractions
  const xi0 = x0 + n + 1; // MINVERSA.EXACTA(H)
  const d0 = xi0 + n + 1; // det, distance, H·H⁻¹ exact
  return { n, h0, i0, e0, x0, xi0, d0 } as const;
})();

/** A section header: bold, merged across so it shows whole. */
const header = (s: SheetDraft, key: string, text: string) => s.set(key, text, { bold: true }).wide(key);

export function exactCalc(): Workbook {
  const s = new SheetDraft('Exacto');
  s.title('A1', 'Cálculo exacto con fracciones');
  s.note('A2', 'La hoja calcula con decimales binarios de 15–17 cifras: casi siempre alcanza, pero a veces no. Las funciones exactas trabajan con fracciones de las cifras que hagan falta. Dan fracciones como texto («1/3») que las otras funciones exactas leen sin perder nada.');
  s.note('A3', 'En la hoja «Hilbert»: una matriz cuya inversa con decimales sale mal, y la inversa exacta.');

  // 1. 0,1 + 0,2.
  header(s, 'A4', '1. ¿0,1 + 0,2 = 0,3?');
  s.set('A5', 'Con decimales').set('B5', '=0,1+0,2-0,3', { numFmtCode: '0.00E+00' }).set('C5', '=0,1+0,2=0,3');
  s.set('A6', 'Exacto').set('B6', '=EXACTO("0,1 + 0,2 - 0,3")').set('C6', '=EXACTO("0,1+0,2")');

  // 2. Heron: x ← (x + 2/x)/2, every digit kept.
  header(s, 'A8', '2. Herón para √2, con todas las cifras');
  s.set('A9', 'Paso', { bold: true }).set('B9', 'Exacto (fracción)', { bold: true }).set('C9', '30 decimales', { bold: true }).set('D9', 'Con decimales', { bold: true }).set('E9', 'Cifras del denominador', { bold: true });
  s.set('A10', 0).set('B10', 1).set('C10', '=DECIMAL.EXACTO(B10; 30)').set('D10', 1, { numFmtCode: '0.000000000000000' }).set('E10', 1);
  for (let k = 1; k <= 6; k++) {
    const r = 10 + k;
    s.set(`A${r}`, k);
    s.set(`B${r}`, `=EXACTO("(x + 2/x)/2"; "x"; B${r - 1})`);
    s.set(`C${r}`, `=DECIMAL.EXACTO(B${r}; 30)`);
    s.set(`D${r}`, `=(D${r - 1}+2/D${r - 1})/2`, { numFmtCode: '0.000000000000000' });
    s.set(`E${r}`, `=LARGO(EXTRAE(B${r}; HALLAR("/"; B${r}&"/")+1; 1000))`);
  }
  s.note('A17', 'Cada paso duplica las cifras correctas y también las del denominador. La columna con decimales se queda quieta después del paso 4: ya no le quedan cifras.');

  // 3. Big numbers and periods.
  const b0 = 18;
  header(s, at(b0, 0), '3. Números grandes y decimales periódicos');
  const rows: [string, string][] = [
    ['30!', '=FACT.EXACTO(30)'],
    ['30! con decimales', '=FACT(30)'],
    ['2^100', '=POTENCIA.EXACTA(2; 100)'],
    ['Combinaciones de 100 en 50', '=COMBINAT.EXACTO(100; 50)'],
    ['1/7 como decimal', '=DECIMAL.EXACTO("1/7")'],
    ['Cifras que se repiten en 1/97', '=PERIODO("1/97")'],
    ['1/6 + 1/10 + 1/15', '=SUMA.EXACTA("1/6"; "1/10"; "1/15")'],
    ['22/7 como número mixto', '=FRACCION.MIXTA("22/7")'],
  ];
  rows.forEach(([label, f], i) => s.set(at(b0 + 1 + i, 0), label).set(at(b0 + 1 + i, 2), f, { align: 'right' }));
  s.style(at(b0 + 2, 2), { numFmtCode: '0' });

  // 4. A system solved exactly.
  const s0 = b0 + rows.length + 2;
  header(s, at(s0, 0), '4. Un sistema A·x = b, exacto');
  const A = [[3, 2, -1], [2, -2, 4], [-1, 0.5, -1]];
  const b = [1, -2, 0];
  s.set(at(s0 + 1, 0), 'A', { bold: true }).set(at(s0 + 1, 4), 'b', { bold: true }).set(at(s0 + 1, 6), 'x', { bold: true });
  A.forEach((row, i) => {
    row.forEach((v, j) => s.set(at(s0 + 2 + i, j), v));
    s.set(at(s0 + 2 + i, 4), b[i]);
  });
  s.set(at(s0 + 2, 6), `=RESOLVER.EXACTO(${at(s0 + 2, 0)}:${at(s0 + 4, 2)};${at(s0 + 2, 4)}:${at(s0 + 4, 4)})`, { align: 'right' });
  s.width('A', 'A', 210).width('B', 'B', 450).width('C', 'C', 290).width('D', 'D', 150).width('E', 'E', 150);

  return workbook('Cálculo exacto', s, hilbert());
}

/** H(i, j) = 1/(i + j − 1): with decimals MINVERSA goes wrong, with fractions it gives whole numbers. */
function hilbert(): SheetDraft {
  const { n, h0, i0, e0, x0, xi0, d0 } = HILB;
  const h = new SheetDraft('Hilbert');
  h.title('A1', `La matriz de Hilbert ${n}×${n}: H(i, j) = 1/(i + j − 1)`);
  h.note('A2', 'Arriba, H con decimales y su inversa con MINVERSA; abajo, H con fracciones y MINVERSA.EXACTA, que da enteros exactos. H·H⁻¹ con decimales parece la identidad, pero los números de MINVERSA están lejos de los verdaderos.');
  const block = (r: number) => `${at(r, 0)}:${at(r + n - 1, n - 1)}`;

  header(h, at(h0 - 1, 0), 'H con decimales');
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) h.set(at(h0 + i, j), `=1/${i + j + 1}`, { numFmtCode: '0.0000' });
  header(h, at(i0 - 1, 0), 'MINVERSA(H), con decimales');
  h.set(at(i0, 0), `=MINVERSA(${block(h0)})`);
  h.style(block(i0), { numFmtCode: '#,##0.00' });
  h.set(at(e0, 0), 'Distancia de H·H⁻¹ a la identidad:', { bold: true }).wide(at(e0, 0), 3);
  h.set(at(e0, 3), `=RAIZ(SUMAXMENOSY2(MMULT(${block(h0)};${block(i0)});MUNIT(${n})))`, { numFmtCode: '0.0E+00', bold: true });

  header(h, at(x0 - 1, 0), 'H con fracciones');
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) h.set(at(x0 + i, j), `=EXACTO("1/${i + j + 1}")`, { align: 'right' });
  header(h, at(xi0 - 1, 0), 'MINVERSA.EXACTA(H): enteros exactos');
  h.set(at(xi0, 0), `=MINVERSA.EXACTA(${block(x0)})`);
  h.style(block(xi0), { numFmtCode: '#,##0' });

  h.set(at(d0, 0), 'det(H) exacto', { bold: true }).wide(at(d0, 0), 2);
  h.set(at(d0, 2), `=MDETERM.EXACTO(${block(x0)})`, { bold: true }).wide(at(d0, 2), 5);
  h.set(at(d0 + 1, 0), 'Distancia entre MINVERSA y la inversa exacta (√ de la suma de las diferencias²):', { bold: true }).wide(at(d0 + 1, 0), 5);
  h.set(at(d0 + 1, 5), `=RAIZ(SUMAXMENOSY2(${block(i0)};${block(xi0)}))`, { numFmtCode: '#,##0', bold: true });
  header(h, at(d0 + 3, 0), 'H·H⁻¹ exacto: la identidad');
  h.set(at(d0 + 4, 0), `=MMULT.EXACTO(${block(x0)};${block(xi0)})`);
  h.width('A', col(n - 1), 134);
  return h;
}

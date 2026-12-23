import type { Workbook } from '../model/types';
import { SheetDraft, workbook } from './draft';

// A continuous beam over three supports, solved with the stiffness method, with every matrix
// assembled cell by cell: each element's 4 × 4 stiffness matrix has its own entries (12EI/L³,
// 6EI/L², 4EI/L, 2EI/L), the global 6 × 6 matrix K adds them where the elements share a node,
// and the free rows and columns are picked out into K_ff before solving K_ff·θ = F_f. Every
// matrix is a block of separate formulas that other formulas then read whole (MINVERSA, MMULT):
// the case of «a matrix made of many cells» for the equation diagram.
//
// Layout (1-based rows): data 5–10 · element matrices 13–16 · K and F 20–25 · reduced system
// 29–31 · displacements and reactions 35–40 · checks 43–45.

/** The entries of a beam element's stiffness matrix, as formulas, for the span in `L`. */
function elementMatrix(L: string): string[][] {
  const EI = '$C$5*$C$6';
  const a = `12*${EI}/${L}^3`, b = `6*${EI}/${L}^2`, c = `4*${EI}/${L}`, d = `2*${EI}/${L}`;
  return [
    [`=${a}`, `=${b}`, `=-${a}`, `=${b}`],
    [`=${b}`, `=${c}`, `=-${b}`, `=${d}`],
    [`=-${a}`, `=-${b}`, `=${a}`, `=-${b}`],
    [`=${b}`, `=${d}`, `=-${b}`, `=${c}`],
  ];
}

const COLS = 'ABCDEFGHIJKLMNOP';

export function continuousBeam(): Workbook {
  const s = new SheetDraft('Viga');
  s.title('A1', 'Viga continua de dos tramos · método de rigidez');
  s.note('A2', 'Tres apoyos y dos tramos con carga repartida. Cada tramo tiene su matriz de rigidez k (4 × 4); la matriz K de la viga (6 × 6) se arma sumando sus entradas donde los tramos comparten el nodo 2; después se quedan las filas y columnas de los giros libres y se resuelve K_ff·θ = F_f.');
  s.note('A3', 'Consigna: elegí en la hoja toda la matriz K (E20:J25) y después una sola celda, por ejemplo G22, y mirá el esquema: de qué entradas de k₁ y k₂ sale. Mové q₁ o L₂ y fijate que los controles de abajo sigan verificando.');

  const head = { bold: true, tint: 'blue' as const };
  const data = { tint: 'teal' as const, bold: true };
  const rows: [string, string, number, string][] = [
    ['Módulo de elasticidad E (kN/m²)', 'E', 210000000, 'Módulo de elasticidad (kN/m²)'],
    ['Momento de inercia I (m⁴)', 'I', 0.0002, 'Momento de inercia de la sección (m⁴)'],
    ['Luz del tramo 1, L₁ (m)', 'L_1', 6, 'Luz del tramo 1 (m)'],
    ['Luz del tramo 2, L₂ (m)', 'L_2', 4, 'Luz del tramo 2 (m)'],
    ['Carga del tramo 1, q₁ (kN/m)', 'q_1', 10, 'Carga repartida del tramo 1 (kN/m)'],
    ['Carga del tramo 2, q₂ (kN/m)', 'q_2', 15, 'Carga repartida del tramo 2 (kN/m)'],
  ];
  rows.forEach(([label, symbol, value, long], i) => {
    s.set(`A${5 + i}`, label).set(`C${5 + i}`, value, data);
    s.variable(`C${5 + i}`, symbol, long);
  });
  s.slider('C9', { min: 0, max: 30, step: 1, mode: 'pingpong', seconds: 8 });
  s.slider('C8', { min: 2, max: 10, step: 0.5, mode: 'pingpong', seconds: 10 });

  // Element matrices: k₁ in E13:H16 (degrees of freedom v₁ θ₁ v₂ θ₂), k₂ in J13:M16 (v₂ θ₂ v₃ θ₃).
  const dofs = ['v₁', 'θ₁', 'v₂', 'θ₂', 'v₃', 'θ₃'];
  const put = (m: string[][], r0: number, c0: number) => m.forEach((row, i) => row.forEach((f, j) => s.set(`${COLS[c0 + j]}${r0 + i}`, f, { numFmtCode: '0' })));
  s.set('D12', 'k₁', head).set('I12', 'k₂', head);
  dofs.slice(0, 4).forEach((d, j) => s.set(`${COLS[4 + j]}12`, d, { ...head, align: 'center' }));
  dofs.slice(2, 6).forEach((d, j) => s.set(`${COLS[9 + j]}12`, d, { ...head, align: 'center' }));
  put(elementMatrix('$C$7'), 13, 4);
  put(elementMatrix('$C$8'), 13, 9);
  s.matrix('E13:H16', 'k_1', 'Rigidez del tramo 1 (kN, kN·m)');
  s.matrix('J13:M16', 'k_2', 'Rigidez del tramo 2 (kN, kN·m)');

  // The global K, entry by entry: k₁ fills the top-left 4 × 4, k₂ the bottom-right 4 × 4, and the
  // middle 2 × 2 (node 2) gets the sum of both.
  s.set('D19', 'K', head).set('L19', 'F (kN, kN·m)', head);
  dofs.forEach((d, j) => {
    s.set(`${COLS[4 + j]}19`, d, { ...head, align: 'center' });
    s.set(`D${20 + j}`, d, head);
  });
  for (let a = 0; a < 6; a++)
    for (let b = 0; b < 6; b++) {
      const parts: string[] = [];
      if (a < 4 && b < 4) parts.push(`${COLS[4 + b]}${13 + a}`);
      if (a >= 2 && b >= 2) parts.push(`${COLS[9 + b - 2]}${13 + a - 2}`);
      s.set(`${COLS[4 + b]}${20 + a}`, parts.length ? `=${parts.join('+')}` : 0, { numFmtCode: '0' });
    }
  s.matrix('E20:J25', 'K', 'Matriz de rigidez de la viga (kN, kN·m)');

  // Loads on the nodes that stand for the distributed loads (downward: negative forces; the
  // end moments of a loaded span are ∓qL²/12).
  const F = [
    '=-$C$9*$C$7/2',
    '=-$C$9*$C$7^2/12',
    '=-$C$9*$C$7/2-$C$10*$C$8/2',
    '=$C$9*$C$7^2/12-$C$10*$C$8^2/12',
    '=-$C$10*$C$8/2',
    '=$C$10*$C$8^2/12',
  ];
  F.forEach((f, i) => s.set(`L${20 + i}`, f, { numFmtCode: '0.00' }));
  s.matrix('L20:L25', 'F', 'Cargas equivalentes en los nodos (kN, kN·m)');

  // The three supports hold the vertical displacements: the free degrees of freedom are the
  // rotations θ₁, θ₂, θ₃ (rows and columns 2, 4 and 6 of K).
  s.set('A28', 'Sistema reducido (giros libres)', { bold: true });
  s.set('D28', 'K_ff', head).set('I28', 'F_f', head).set('K28', 'θ (rad)', head);
  const free = [1, 3, 5];
  free.forEach((a, i) => {
    free.forEach((b, j) => s.set(`${COLS[4 + j]}${29 + i}`, `=${COLS[4 + b]}${20 + a}`, { numFmtCode: '0' }));
    s.set(`I${29 + i}`, `=L${20 + a}`, { numFmtCode: '0.00' });
  });
  s.matrix('E29:G31', 'K_ff', 'Rigidez de los giros libres');
  s.matrix('I29:I31', 'F_f', 'Momentos en los giros libres (kN·m)');
  s.set('K29', '=MMULT(MINVERSA(E29:G31);I29:I31)', { numFmtCode: '0.000000' });
  s.style('K30', { numFmtCode: '0.000000' }).style('K31', { numFmtCode: '0.000000' });
  s.matrix('K29:K31', 'θ', 'Giros en los apoyos (rad)');

  // All six displacements (zero where a support holds the beam), and the reactions R = K·d − F.
  s.set('D34', 'd', head).set('F34', 'K·d', head).set('H34', 'R = K·d − F', head);
  const d = ['0', '=K29', '0', '=K30', '0', '=K31'];
  d.forEach((x, i) => {
    s.set(`D${35 + i}`, dofs[i], head);
    s.set(`E${35 + i}`, x === '0' ? 0 : x, { numFmtCode: '0.000000' });
    s.set(`H${35 + i}`, `=F${35 + i}-L${20 + i}`, { numFmtCode: '0.00', bold: true });
  });
  s.set('F35', '=MMULT(E20:J25;E35:E40)', { numFmtCode: '0.00' });
  s.matrix('E35:E40', 'd', 'Desplazamientos y giros (m, rad)');
  s.matrix('H35:H40', 'R', 'Reacciones (kN) y momentos que quedan (≈ 0 donde gira libre)');

  // Checks: the reactions carry the whole load, and the moment over the middle support matches
  // the three-moment equation, −(q₁L₁³ + q₂L₂³) / (8(L₁ + L₂)).
  s.set('A42', 'Controles', { bold: true });
  s.set('A43', 'Suma de reacciones = carga total (kN)').set('C43', '=H35+H37+H39', { numFmtCode: '0.00' }).set('D43', '=C9*C7+C10*C8', { numFmtCode: '0.00' });
  s.set('E43', '=SI(ABS(C43-D43)<0.000001;"verifica";"no verifica")', { bold: true });
  s.set('A44', 'Momento en el apoyo 2 (kN·m)').set('C44', '=MMULT(J14:M14;E37:E40)+C10*C8^2/12', { numFmtCode: '0.00' });
  s.set('D44', '=-(C9*C7^3+C10*C8^3)/(8*(C7+C8))', { numFmtCode: '0.00' });
  s.set('E44', '=SI(ABS(ABS(C44)-ABS(D44))<0.000001;"verifica";"no verifica")', { bold: true });
  s.note('A45', 'C44: el momento en el apoyo 2 sale de la fila de θ₂ de k₂ por los desplazamientos del tramo 2, más el momento de empotramiento q₂L₂²/12. D44: la ecuación de los tres momentos.');
  s.variable('C43', 'ΣR', 'Suma de reacciones (kN)');
  s.variable('D43', 'Q', 'Carga total (kN)');
  s.variable('C44', 'M_2', 'Momento en el apoyo 2 por rigidez (kN·m)');
  s.variable('D44', 'M_2,3m', 'Momento en el apoyo 2 por tres momentos (kN·m)');

  s.width('A', 'A', 250).width('B', 'B', 20).width('C', 'C', 110).width('D', 'D', 60).width('E', 'M', 92);
  return workbook('Viga continua', s);
}

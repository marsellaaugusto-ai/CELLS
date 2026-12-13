import type { Workbook } from '../model/types';
import { SheetDraft, at, col, workbook } from './draft';

// A steel truss bridge solved with the stiffness method (the basis of finite elements):
// K·u = F, where K is assembled bar by bar from k = EA/L and each bar's direction.
//
// Layout (1-based rows):
//   9–13   nodes: x, y, load, supports
//   17–23  bars: ends a and b, length, direction (c, s), stiffness, and the row b of matrix B
//   27–36  K (10 × 10) and F
//   38–39  displacements u = K⁻¹·F
//   bars' axial force N = k · (b · u): positive pulls (tension), negative squashes (compression)

const NODES: [number, number][] = [[0, 0], [6, 0], [12, 0], [3, 3], [9, 3]];
/** Support: fixed in x, fixed in y. Node 1 is a pin, node 3 a roller. */
const FIXED: [number, number][] = [[1, 1], [0, 0], [0, 1], [0, 0], [0, 0]];
/** A number format that shows nothing (the cell keeps its value and its color). */
const HIDDEN = ';;;';
const BARS: [number, number][] = [[1, 2], [2, 3], [4, 5], [1, 4], [4, 2], [2, 5], [5, 3]];

export function trussBridge(): Workbook {
  const s = new SheetDraft('Puente');
  s.title('A1', 'Puente reticulado · método de rigidez');
  s.note('A2', 'Barras de acero articuladas en los nodos. Se arma la matriz de rigidez K barra por barra y se resuelve K·u = F: desplazamientos y esfuerzos.');
  s.note('A3', 'Consigna: ¿qué barras quedan traccionadas y cuáles comprimidas? Mové los deslizadores de la carga P y del nodo cargado (▶ los recorre solos) y mirá cómo cambian los colores de la cercha, o cambiá la geometría (columnas B y C).');
  s.set('A5', 'EA (kN)').set('C5', 500000, { tint: 'teal', bold: true });
  s.set('A6', 'P, carga (kN)').set('C6', 200, { tint: 'teal', bold: true });
  s.variable('C5', 'EA', 'Rigidez axial (kN)');
  s.variable('C6', 'P', 'Carga (kN)');
  s.set('A7', 'Nodo con la carga').set('C7', 2, { tint: 'teal', bold: true });
  // Sliders: the load goes up and down, and it can be moved along the nodes; the truss follows.
  s.slider('C6', { min: 0, max: 400, step: 10, mode: 'pingpong', seconds: 8 });
  s.slider('C7', { min: 1, max: NODES.length, step: 1, mode: 'loop', seconds: 10 });

  const head = { bold: true, tint: 'blue' as const };
  ['Nodo', 'x (m)', 'y (m)', 'Fx (kN)', 'Fy (kN)', 'Fijo en x', 'Fijo en y'].forEach((h, c) => s.set(at(7, c), h, head));
  NODES.forEach(([x, y], i) => {
    const r = 8 + i;
    s.set(at(r, 0), i + 1).set(at(r, 1), x).set(at(r, 2), y);
    s.set(at(r, 3), 0).set(at(r, 4), `=SI($A${r + 1}=$C$7;-$C$6;0)`);
    s.set(at(r, 5), FIXED[i][0]).set(at(r, 6), FIXED[i][1]);
  });

  // Bars, and the row of matrix B for each: how much each node's movement stretches the bar.
  const b0 = 16, bars = BARS.length, dof = NODES.length * 2;
  const bCol = (j: number) => col(7 + j); // H … Q
  ['Barra', 'a', 'b', 'L (m)', 'c = cos θ', 's = sen θ', 'k = EA/L'].forEach((h, c) => s.set(at(b0 - 1, c), h, head));
  for (let j = 0; j < dof; j++) {
    s.set(at(b0 - 2, 7 + j), Math.floor(j / 2) + 1, { align: 'center', color: '#8a8f98' });
    s.set(at(b0 - 1, 7 + j), j % 2 ? 'y' : 'x', { ...head, align: 'center' });
  }
  s.note(at(b0 - 3, 7), 'Matriz B: nodo (fila de arriba) y dirección');
  s.set(at(b0 - 1, 17), 'N (kN)', head).set(at(b0 - 1, 18), 'Estado', head);
  const xs = '$B$9:$B$13', ys = '$C$9:$C$13';
  BARS.forEach(([a, b], i) => {
    const r = b0 + i, R = r + 1;
    s.set(at(r, 0), i + 1).set(at(r, 1), a).set(at(r, 2), b);
    s.set(at(r, 3), `=RAIZ((INDICE(${xs};C${R})-INDICE(${xs};B${R}))^2+(INDICE(${ys};C${R})-INDICE(${ys};B${R}))^2)`, { numFmtCode: '0.00' });
    s.set(at(r, 4), `=(INDICE(${xs};C${R})-INDICE(${xs};B${R}))/D${R}`, { numFmtCode: '0.000' });
    s.set(at(r, 5), `=(INDICE(${ys};C${R})-INDICE(${ys};B${R}))/D${R}`, { numFmtCode: '0.000' });
    s.set(at(r, 6), `=$C$5/D${R}`, { numFmtCode: '0' });
    for (let j = 0; j < dof; j++) {
      const c = bCol(j);
      s.set(at(r, 7 + j), `=(($C${R}=${c}$15)-($B${R}=${c}$15))*SI(${c}$16="x";$E${R};$F${R})`, { numFmtCode: '0.000' });
    }
  });
  s.variable(`H${b0 + 1}:Q${b0 + bars}`, 'B', 'Matriz B: cuánto estira cada barra un desplazamiento de un nodo');
  s.variable(`D${b0 + 1}:D${b0 + bars}`, 'L', 'Largo de la barra (m)');
  s.variable(`G${b0 + 1}:G${b0 + bars}`, 'k', 'Rigidez de la barra (kN/m)');

  // K = Bᵀ·diag(k)·B, with the supports' rows and columns replaced by the identity. One formula
  // copied over the whole matrix: entry (i, j) multiplies columns i and j of B, weighted by k.
  // Row 24 and column E number the degrees of freedom; row 25 and column F say which are fixed.
  const k0 = 28;
  s.note(at(k0 - 4, 7), 'Matriz de rigidez K = Bᵀ·diag(k)·B (kN/m). Los grados de libertad fijos quedan como identidad.');
  s.set(at(k0 - 1, 4), 'Número', head).set(at(k0 - 1, 5), 'Apoyo', head).set(at(k0 - 1, 6), 'gdl', head).set(at(k0 - 1, 18), 'F (kN)', head);
  s.set(at(k0 - 3, 6), 'Número', { color: '#8a8f98' }).set(at(k0 - 2, 6), 'Apoyo', { color: '#8a8f98' });
  for (let j = 0; j < dof; j++) {
    const node = Math.floor(j / 2), dir = j % 2;
    const fixedRef = `$${col(5 + dir)}$${9 + node}`;
    s.set(at(k0 - 3, 7 + j), j + 1, { color: '#8a8f98', align: 'center' });
    s.set(at(k0 - 2, 7 + j), `=${fixedRef}`, { color: '#8a8f98', align: 'center' });
    s.set(at(k0 - 1, 7 + j), `${node + 1}${dir ? 'y' : 'x'}`, { ...head, align: 'center' });
    s.set(at(k0 + j, 4), j + 1, { color: '#8a8f98' });
    s.set(at(k0 + j, 5), `=${fixedRef}`, { color: '#8a8f98' });
    s.set(at(k0 + j, 6), `${node + 1}${dir ? 'y' : 'x'}`, head);
    s.set(at(k0 + j, 18), `=SI($F${k0 + j + 1}=1;0;$${col(3 + dir)}$${9 + node})`);
  }
  const B = `$H$${b0 + 1}:$Q$${b0 + bars}`, kCol = `$G$${b0 + 1}:$G$${b0 + bars}`;
  for (let i = 0; i < dof; i++)
    for (let j = 0; j < dof; j++) {
      const c = bCol(j), R = k0 + i + 1;
      s.set(
        at(k0 + i, 7 + j),
        `=SI(O(${c}$${k0 - 1}=1;$F${R}=1);SI(${c}$${k0 - 2}=$E${R};1;0);SUMAPRODUCTO(${kCol};INDICE(${B};0;$E${R});INDICE(${B};0;${c}$${k0 - 2})))`,
        { numFmtCode: '0' },
      );
    }
  s.variable(`H${k0 - 2}:Q${k0 - 2}`, 'n_gdl', 'Número de grado de libertad');
  s.variable(`H${k0 - 1}:Q${k0 - 1}`, 'apoyo', '1 si el grado de libertad está fijo (apoyo)');
  s.variable(`H${b0 - 1}:Q${b0 - 1}`, 'n_nodo', 'Nodo de cada columna de B');
  s.variable(`H${b0}:Q${b0}`, 'dirección', 'Dirección de cada columna de B (x o y)');
  const K = `$H$${k0 + 1}:$Q$${k0 + dof}`, F = `$S$${k0 + 1}:$S$${k0 + dof}`;
  s.variable(`H${k0 + 1}:Q${k0 + dof}`, 'K', 'Matriz de rigidez (kN/m)');
  s.matrix(`S${k0 + 1}:S${k0 + dof}`, 'F', 'Cargas en cada grado de libertad (kN)');

  // u = (K⁻¹·F)ᵀ: one formula whose result spills over the row (a row, to multiply by each
  // bar's row of B). The row in mm spills too.
  const u0 = k0 + dof + 1;
  const uRow = `H${u0 + 1}:Q${u0 + 1}`;
  s.set(at(u0, 6), 'u (m)', head).set(at(u0 + 1, 6), 'u (mm)', head);
  s.set(at(u0, 7), `=TRANSPONER(MMULT(MINVERSA(${K});${F}))`, { numFmtCode: '0.00000' });
  s.set(at(u0 + 1, 7), `=${uRow}*1000`, { numFmtCode: '0.00' });
  for (let j = 1; j < dof; j++) {
    s.style(at(u0, 7 + j), { numFmtCode: '0.00000' });
    s.style(at(u0 + 1, 7 + j), { numFmtCode: '0.00' });
  }
  s.matrix(uRow, 'u', 'Desplazamientos (m)');
  s.matrix(`H${u0 + 2}:Q${u0 + 2}`, 'u_mm', 'Desplazamientos (mm)');

  // Each bar's force, and whether it's pulled or squashed.
  BARS.forEach((_, i) => {
    const R = b0 + i + 1;
    s.set(at(R - 1, 17), `=$G${R}*SUMAPRODUCTO(H${R}:Q${R};$H$${u0 + 1}:$Q$${u0 + 1})`, { numFmtCode: '0.0', bold: true });
    s.set(at(R - 1, 18), `=SI(R${R}>0.001;"Tracción";SI(R${R}<-0.001;"Compresión";"Sin esfuerzo"))`);
  });
  s.variable(`R${b0 + 1}:R${b0 + bars}`, 'N', 'Esfuerzo axial (kN)');
  const forceScale = {
    type: 'colorScale',
    cfvo: [{ type: 'num', value: -200 }, { type: 'num', value: 0 }, { type: 'num', value: 200 }],
    color: [{ argb: 'FF2C7BB6' }, { argb: 'FFFFFFFF' }, { argb: 'FFD7191C' }],
  };
  s.conditional(`R${b0 + 1}:R${b0 + bars}`, forceScale);

  // The bridge drawn with square cells at the right of the matrices, 2 cells per metre: each bar's
  // cells take its force's color (red pulls, blue squashes) and the middle one shows the number.
  // The nodes carry their number; under a support its mark, over a load an arrow (both follow the
  // table of nodes).
  const D = { r: b0 - 2, c: 20, per: 2, size: 32 }; // from column U, beside the bars and B
  const cellOf = ([x, y]: [number, number]) => ({ r: D.r + 1 + (3 - y) * D.per, c: D.c + 1 + x * D.per });
  s.note(at(D.r - 2, D.c), 'La cercha: rojo = tracción, azul = compresión; en el medio de cada barra, N (kN).');
  BARS.forEach(([a, b], i) => {
    const p = cellOf(NODES[a - 1]), q = cellOf(NODES[b - 1]);
    const steps = Math.max(Math.abs(q.r - p.r), Math.abs(q.c - p.c));
    const mid = Math.round(steps / 2);
    for (let t = 1; t < steps; t++) {
      const r = Math.round(p.r + ((q.r - p.r) * t) / steps), c = Math.round(p.c + ((q.c - p.c) * t) / steps);
      // Only the middle cell writes the number; the others hide it and keep the color.
      s.set(at(r, c), `=$R$${b0 + i + 1}`, { numFmtCode: t === mid ? '0' : HIDDEN, align: 'center', bold: t === mid });
    }
  });
  NODES.forEach((xy, i) => {
    const { r, c } = cellOf(xy), R = 9 + i;
    s.set(at(r, c), i + 1, { align: 'center', bold: true, fill: '#3b4250', color: '#ffffff' });
    s.set(at(r + 1, c), `=SI(Y($F${R}=1;$G${R}=1);"▲";SI(O($F${R}=1;$G${R}=1);"○";""))`, { align: 'center', color: '#8a8f98' });
    s.set(at(r - 1, c), `=SI(O($D${R}<>0;$E${R}<>0);"↓";"")`, { align: 'center', bold: true, color: '#e8743b' });
  });
  const last = cellOf([12, 0]);
  s.conditional(`${at(D.r, D.c)}:${at(last.r + 1, last.c + 1)}`, forceScale);
  s.width(col(D.c), col(last.c + 1), D.size);
  s.width('T', 'T', 28);
  s.height(D.r + 1, last.r + 2, D.size);
  s.width('H', 'Q', 58);
  s.width('C', 'G', 70);
  return workbook('Puente reticulado', s);
}

import type { Workbook } from '../model/types';
import { FIELD, HEAT_SCALE, SheetDraft, at, col, workbook } from './draft';

// Steady heat conduction: Laplace's equation ∂²T/∂x² + ∂²T/∂y² = 0, solved with finite
// differences. Each inside cell is the average of its four neighbours, so the cells depend on
// one another in a loop: Cells settles them with iterative calculation.

/** Laplace's 5-point stencil for the cell at (r, c), 0-based. */
const stencil = (r: number, c: number) => `=(${at(r, c - 1)}+${at(r, c + 1)}+${at(r - 1, c)}+${at(r + 1, c)})/4`;

/** A rectangular plate with each edge held at its own temperature. */
export function heatPlate(): Workbook {
  const s = new SheetDraft('Placa');
  s.title('A1', 'Placa con calor · ecuación de Laplace');
  s.note('A2', 'Régimen permanente: ∂²T/∂x² + ∂²T/∂y² = 0. Con diferencias finitas, cada temperatura interior es el promedio de sus cuatro vecinas.');
  s.note('A3', 'Consigna: cambiá las temperaturas de los bordes (C5 a C8). ¿Dónde está el punto más caliente? ¿Cuánto vale el centro? ¿Qué pasa si los cuatro bordes son iguales?');

  const edges: [string, string, number][] = [
    ['Borde superior (°C)', 'T_sup', 100],
    ['Borde inferior (°C)', 'T_inf', 0],
    ['Borde izquierdo (°C)', 'T_izq', 75],
    ['Borde derecho (°C)', 'T_der', 50],
  ];
  edges.forEach(([label, symbol, v], i) => {
    s.set(at(4 + i, 0), label).set(at(4 + i, 2), v, { tint: 'teal', bold: true });
    s.variable(at(4 + i, 2), symbol, label);
  });

  // The plate: rows 10–25, columns C–X. The ring around it is the border.
  const r0 = 9, r1 = 24, c0 = 2, c1 = 23;
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const raw =
        r === r0 ? '=$C$5' : r === r1 ? '=$C$6' : c === c0 ? '=$C$7' : c === c1 ? '=$C$8' : stencil(r, c);
      s.set(at(r, c), raw, FIELD);
    }
  const inside = `${at(r0 + 1, c0 + 1)}:${at(r1 - 1, c1 - 1)}`;
  s.variable(inside, 'T', 'Temperatura de la placa (°C)');
  s.conditional(`${at(r0, c0)}:${at(r1, c1)}`, HEAT_SCALE);
  s.width(col(c0), col(c1), 40);

  s.set(at(r1 + 2, 0), 'Temperatura media (°C)').set(at(r1 + 2, 4), `=PROMEDIO(${inside})`, { numFmtCode: '0.00', bold: true });
  s.set(at(r1 + 3, 0), 'Temperatura en el centro (°C)').set(at(r1 + 3, 4), `=${at((r0 + r1) >> 1, (c0 + c1) >> 1)}`, { numFmtCode: '0.00', bold: true });
  s.set(at(r1 + 4, 0), 'Máxima interior (°C)').set(at(r1 + 4, 4), `=MAX(${inside})`, { numFmtCode: '0.00', bold: true });
  return workbook('Placa con calor', s);
}

/** A square duct with a hot pipe inside: heat flows from the pipe to the cold outer wall. */
export function hotDuct(): Workbook {
  const s = new SheetDraft('Conducto');
  s.title('A1', 'Conducto aislado con un caño caliente');
  s.note('A2', 'El caño (rojo) está a temperatura fija y la pared exterior también. En el aislante vale Laplace: cada celda es el promedio de sus vecinas.');
  s.note('A3', 'Consigna: ¿cómo cambian las isotermas si movés el caño? Probá escribir =$C$6 en otras celdas para agrandarlo o ponerlo en otro lugar.');
  s.set('A5', 'Pared exterior (°C)').set('C5', 20, { tint: 'teal', bold: true });
  s.set('A6', 'Caño (°C)').set('C6', 150, { tint: 'red', bold: true });
  s.variable('C5', 'T_ext', 'Temperatura de la pared exterior (°C)');
  s.variable('C6', 'T_caño', 'Temperatura del caño (°C)');

  const r0 = 8, n = 24, c0 = 2;
  const r1 = r0 + n - 1, c1 = c0 + n - 1;
  // The pipe: a disc off the centre, so the field isn't symmetric.
  const pr = r0 + 9.5, pc = c0 + 13.5, radius = 4.2;
  const inPipe = (r: number, c: number) => (r - pr) ** 2 + (c - pc) ** 2 <= radius ** 2;
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const wall = r === r0 || r === r1 || c === c0 || c === c1;
      if (wall) s.set(at(r, c), '=$C$5', FIELD);
      else if (inPipe(r, c)) s.set(at(r, c), '=$C$6', { ...FIELD, bold: true });
      else s.set(at(r, c), stencil(r, c), FIELD);
    }
  s.variable(`${at(r0 + 1, c0 + 1)}:${at(r1 - 1, c1 - 1)}`, 'T', 'Temperatura del aislante (°C)');
  s.conditional(`${at(r0, c0)}:${at(r1, c1)}`, HEAT_SCALE);
  s.width(col(c0), col(c1), 34);
  return workbook('Conducto con caño caliente', s);
}

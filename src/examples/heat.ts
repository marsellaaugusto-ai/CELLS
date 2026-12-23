import type { Workbook } from '../model/types';
import type { View3DSpec } from '../view3d/types';
import { FIELD, HEAT_SCALE, SheetDraft, at, col, heatScaleBetween, workbook } from './draft';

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
  s.note('A3', 'Consigna: el borde superior (B5) es un deslizador: reproducilo (Explorar → Deslizadores, o clic derecho) y mirá cómo la placa sigue al borde. Cambiá los otros bordes (B6 a B8): ¿dónde está el punto más caliente? ¿Cuánto vale el centro? Abajo hay una placa B con sus propios bordes (D5 a D8): en el panel 3D se ven las dos juntas (la B en azul, transparente) o su diferencia.');
  s.set('B4', 'Placa A', { bold: true }).set('D4', 'B', { bold: true });

  const edges: [string, string, number][] = [
    ['Borde superior (°C)', 'T_sup', 100],
    ['Borde inferior (°C)', 'T_inf', 0],
    ['Borde izquierdo (°C)', 'T_izq', 75],
    ['Borde derecho (°C)', 'T_der', 50],
  ];
  edges.forEach(([label, symbol, v], i) => {
    s.set(at(4 + i, 0), label).set(at(4 + i, 1), v, { tint: 'teal', bold: true });
    s.variable(at(4 + i, 1), symbol, label);
  });

  // The plate: rows 10–25, columns C–X. The ring around it is the border.
  // The top edge is a slider: played, it heats from 0 to 100 °C and the plate follows it (each
  // step waits for the plate to settle: what is seen is the plate in balance with that edge).
  s.slider('B5', { min: 0, max: 100, step: 1, mode: 'once', seconds: 8, wait: true });

  const r0 = 9, r1 = 24, c0 = 2, c1 = 23;
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const raw =
        r === r0 ? '=$B$5' : r === r1 ? '=$B$6' : c === c0 ? '=$B$7' : c === c1 ? '=$B$8' : stencil(r, c);
      s.set(at(r, c), raw, FIELD);
    }
  const inside = `${at(r0 + 1, c0 + 1)}:${at(r1 - 1, c1 - 1)}`;
  s.variable(inside, 'T', 'Temperatura de la placa (°C)');
  s.conditional(`${at(r0, c0)}:${at(r1, c1)}`, heatScaleBetween('$B$5:$B$8'));
  s.width('B', 'B', 110).width(col(c0), col(c1), 46);

  s.set(at(r1 + 2, 0), 'Temperatura media (°C)').set(at(r1 + 2, 4), `=PROMEDIO(${inside})`, { numFmtCode: '0.00', bold: true });
  s.set(at(r1 + 3, 0), 'Temperatura en el centro (°C)').set(at(r1 + 3, 4), `=${at((r0 + r1) >> 1, (c0 + c1) >> 1)}`, { numFmtCode: '0.00', bold: true });
  s.set(at(r1 + 4, 0), 'Máxima interior (°C)').set(at(r1 + 4, 4), `=MAX(${inside})`, { numFmtCode: '0.00', bold: true });

  // Plate B, the same size, with its own edges (D5:D8): to compare with plate A in 3D.
  const edgesB = [100, 100, 0, 0];
  edgesB.forEach((v, i) => s.set(at(4 + i, 3), v, { tint: 'teal', bold: true }));
  const b0 = r1 + 7, b1 = b0 + (r1 - r0);
  s.set(at(b0 - 1, 0), 'Placa B (bordes en D5:D8)', { bold: true });
  for (let r = b0; r <= b1; r++)
    for (let c = c0; c <= c1; c++) {
      const raw = r === b0 ? '=$D$5' : r === b1 ? '=$D$6' : c === c0 ? '=$D$7' : c === c1 ? '=$D$8' : stencil(r, c);
      s.set(at(r, c), raw, FIELD);
    }
  const plateA = `${at(r0, c0)}:${at(r1, c1)}`, plateB = `${at(b0, c0)}:${at(b1, c1)}`;
  s.conditional(plateB, heatScaleBetween('$D$5:$D$8'));
  s.set(at(r1 + 2, 6), `=PROMEDIO(${at(b0 + 1, c0 + 1)}:${at(b1 - 1, c1 - 1)})`, { numFmtCode: '0.00', bold: true });
  s.set(at(r1 + 1, 4), 'A', { bold: true }).set(at(r1 + 1, 6), 'B', { bold: true });
  const views: View3DSpec[] = [
    { id: `${s.id}-ab`, kind: 'table', title: 'Placa A y placa B (azul)', range: plateA, compare: plateB },
    { id: `${s.id}-dif`, kind: 'table', title: 'Diferencia A − B', range: plateA, compare: plateB, compareMode: 'diff', closed: true },
  ];
  s.layout.views3d = views;
  return workbook('Placa con calor', s);
}

/** A square duct with a hot pipe inside: heat flows from the pipe to the cold outer wall. */
export function hotDuct(): Workbook {
  const s = new SheetDraft('Conducto');
  s.title('A1', 'Conducto aislado con un caño caliente');
  s.note('A2', 'El caño (rojo) está a temperatura fija y la pared exterior también. En el aislante vale Laplace: cada celda es el promedio de sus vecinas.');
  s.note('A3', 'Consigna: ¿cómo cambian las isotermas si movés el caño? Probá escribir =$B$6 en otras celdas para agrandarlo o ponerlo en otro lugar.');
  s.set('A5', 'Pared exterior (°C)').set('B5', 20, { tint: 'teal', bold: true });
  s.set('A6', 'Caño (°C)').set('B6', 150, { tint: 'red', bold: true });
  s.variable('B5', 'T_ext', 'Temperatura de la pared exterior (°C)');
  s.variable('B6', 'T_caño', 'Temperatura del caño (°C)');

  const r0 = 8, n = 24, c0 = 2;
  const r1 = r0 + n - 1, c1 = c0 + n - 1;
  // The pipe: a disc off the centre, so the field isn't symmetric.
  const pr = r0 + 9.5, pc = c0 + 13.5, radius = 4.2;
  const inPipe = (r: number, c: number) => (r - pr) ** 2 + (c - pc) ** 2 <= radius ** 2;
  for (let r = r0; r <= r1; r++)
    for (let c = c0; c <= c1; c++) {
      const wall = r === r0 || r === r1 || c === c0 || c === c1;
      if (wall) s.set(at(r, c), '=$B$5', FIELD);
      else if (inPipe(r, c)) s.set(at(r, c), '=$B$6', { ...FIELD, bold: true });
      else s.set(at(r, c), stencil(r, c), FIELD);
    }
  s.variable(`${at(r0 + 1, c0 + 1)}:${at(r1 - 1, c1 - 1)}`, 'T', 'Temperatura del aislante (°C)');
  s.conditional(`${at(r0, c0)}:${at(r1, c1)}`, heatScaleBetween('$B$5:$B$6'));
  s.width('B', 'B', 110).width(col(c0), col(c1), 48);
  return workbook('Conducto con caño caliente', s);
}

/**
 * A bar heating up over time: the heat equation ∂T/∂t = α ∂²T/∂x² stepped explicitly, one row per
 * time step. Unlike the plate (a balance), this shows the heat travelling. Three sliders: the hot
 * end (back and forth), the number r = α·Δt/Δx² (stable up to 0.5), and the step shown in the profile.
 */
export function heatingBar(): Workbook {
  const s = new SheetDraft('Barra');
  s.title('A1', 'Una barra que se calienta · ecuación del calor en el tiempo');
  s.note('A2', 'Cada fila es un paso de tiempo: T(i, n+1) = T(i, n) + r·(T(i−1, n) − 2·T(i, n) + T(i+1, n)), con r = α·Δt/Δx². El calor entra por la izquierda y avanza fila a fila.');
  s.note('A3', 'Consigna: reproducí los deslizadores (Explorar → Deslizadores). ¿Qué pasa si r pasa de 0,5? ¿Cuántos pasos tarda el centro en llegar a la mitad?');
  const params: [string, string, number, string][] = [
    ['Extremo izquierdo (°C)', 'T_izq', 100, 'teal'],
    ['Extremo derecho (°C)', 'T_der', 20, 'teal'],
    ['Temperatura inicial (°C)', 'T_0', 20, 'teal'],
    ['r = α·Δt/Δx² (estable si ≤ 0,5)', 'r', 0.4, 'teal'],
    ['Paso de tiempo del perfil', 'n', 30, 'teal'],
  ];
  params.forEach(([label, symbol, v], i) => {
    s.set(at(4 + i, 0), label).set(at(4 + i, 2), v, { tint: 'teal', bold: true });
    s.variable(at(4 + i, 2), symbol, label);
  });
  s.slider('C5', { min: 0, max: 100, step: 1, mode: 'pingpong', seconds: 6 });
  s.slider('C8', { min: 0.05, max: 0.6, step: 0.01, mode: 'once', seconds: 6 });
  s.slider('C9', { min: 0, max: 60, step: 1, mode: 'loop', seconds: 6 });

  // Positions across (D…X, 21 nodes), time steps down (rows 12–72, n = 0…60).
  const c0 = 3, c1 = 23, r0 = 11, steps = 60;
  s.set(at(r0 - 1, 2), 'n \\ x', { bold: true, align: 'center' });
  for (let c = c0; c <= c1; c++) s.set(at(r0 - 1, c), c - c0, { bold: true, align: 'center' });
  for (let n = 0; n <= steps; n++) {
    const r = r0 + n;
    s.set(at(r, 2), n, { align: 'center' });
    for (let c = c0; c <= c1; c++) {
      const raw = c === c0 ? '=$C$5' : c === c1 ? '=$C$6' : n === 0 ? '=$C$7' : `=${at(r - 1, c)}+$C$8*(${at(r - 1, c - 1)}-2*${at(r - 1, c)}+${at(r - 1, c + 1)})`;
      s.set(at(r, c), raw, FIELD);
    }
  }
  s.variable(`${at(r0 + 1, c0 + 1)}:${at(r0 + steps, c1 - 1)}`, 'T', 'Temperatura de la barra (°C)');
  s.conditional(`${at(r0, c0)}:${at(r0 + steps, c1)}`, HEAT_SCALE);
  s.width(col(c0), col(c1), 44);

  // The profile at the step the slider shows.
  const pr = r0 + steps + 2;
  s.set(at(pr, 0), 'Perfil en el paso n (°C)', { bold: true });
  for (let c = c0; c <= c1; c++) s.set(at(pr, c), `=INDICE(${at(r0, c)}:${at(r0 + steps, c)};$C$9+1)`, FIELD);
  s.conditional(`${at(pr, c0)}:${at(pr, c1)}`, HEAT_SCALE);
  return workbook('Barra que se calienta', s);
}

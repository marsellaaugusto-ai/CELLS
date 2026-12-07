import type { Workbook } from '../model/types';
import { FIELD, HEAT_SCALE, SheetDraft, at, col, workbook } from './draft';

// Fluid flow with finite differences, small enough for a modest computer.

/** Potential flow over a car: the stream function ψ obeys Laplace, ∇²ψ = 0. */
export function carFlow(): Workbook {
  const s = new SheetDraft('Auto');
  s.title('A1', 'Flujo de aire sobre un auto · función de corriente');
  s.note('A2', 'Flujo potencial: la función de corriente ψ cumple ∇²ψ = 0. Las líneas de corriente son las curvas de ψ constante: seguí un color y vas a ver cómo el aire rodea el auto.');
  s.note('A3', 'Bordes: entrada ψ = U·y, techo ψ = U·H, ruta y auto ψ = 0 (el aire no los atraviesa), salida ∂ψ/∂x = 0. Consigna: cambiá la forma del auto escribiendo 0 en otras celdas.');
  s.set('A5', 'U, velocidad del aire (m/s)').set('C5', 3, { tint: 'teal', bold: true });
  s.set('A6', 'h, tamaño de la celda (m)').set('C6', 0.1, { tint: 'teal', bold: true });
  s.variable('C5', 'U', 'Velocidad del aire (m/s)');
  s.variable('C6', 'h', 'Tamaño de la celda (m)');

  // Field: rows 9–28, columns D (entrance) to AQ (exit). Column B holds the height y of each row.
  const top = 8, road = 27, inlet = 3, outlet = 42;
  s.set(at(top - 1, 1), 'y (m)', { bold: true });
  s.set(at(road, 1), 0, { numFmtCode: '0.0' });
  for (let r = road - 1; r >= top; r--) s.set(at(r, 1), `=${at(r + 1, 1)}+$C$6`, { numFmtCode: '0.0' });
  s.variable(`${at(top, 1)}:${at(road, 1)}`, 'y', 'Altura (m)');

  // The car, drawn as pixels: body, cabin and wheels (columns from the entrance).
  const car = new Map<string, 'body' | 'glass' | 'wheel'>();
  const paint = (r0: number, r1: number, c0: number, c1: number, part: 'body' | 'glass' | 'wheel') => {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) car.set(at(r, c), part);
  };
  paint(road - 4, road - 2, inlet + 15, inlet + 29, 'body');
  paint(road - 6, road - 5, inlet + 19, inlet + 25, 'body');
  paint(road - 5, road - 5, inlet + 20, inlet + 24, 'glass');
  paint(road - 1, road - 1, inlet + 17, inlet + 19, 'wheel');
  paint(road - 1, road - 1, inlet + 25, inlet + 27, 'wheel');
  const look = { body: '#d62828', glass: '#a8c5da', wheel: '#1b1b1b' };

  for (let r = top; r <= road; r++)
    for (let c = inlet; c <= outlet; c++) {
      const key = at(r, c);
      const part = car.get(key);
      if (part) s.set(key, 0, { ...FIELD, fill: look[part], color: look[part] });
      else if (r === road) s.set(key, 0, FIELD);
      else if (c === inlet) s.set(key, `=$C$5*$${at(r, 1)}`, FIELD);
      else if (r === top) s.set(key, `=$C$5*$B$${top + 1}`, FIELD);
      else if (c === outlet) s.set(key, `=${at(r, c - 1)}`, FIELD);
      else s.set(key, `=(${at(r, c - 1)}+${at(r, c + 1)}+${at(r - 1, c)}+${at(r + 1, c)})/4`, FIELD);
    }
  s.variable(`${at(top + 1, inlet + 1)}:${at(road - 1, outlet - 1)}`, 'ψ', 'Función de corriente (m²/s)');
  s.conditional(`${at(top, inlet)}:${at(road, outlet)}`, HEAT_SCALE);
  s.width(col(inlet), col(outlet), 36);
  s.set(at(road + 1, inlet + 18), 'RUTA (ψ = 0)', { color: '#8a8f98', fontSize: 9 });
  return workbook('Flujo sobre un auto', s);
}

/**
 * Navier–Stokes in a square cavity whose lid slides to the right, in stream function and
 * vorticity: ∇²ψ = −ω and u·∂ω/∂x + v·∂ω/∂y = (1/Re)·∇²ω. A classic first CFD problem.
 */
export function lidCavity(): Workbook {
  const s = new SheetDraft('Cavidad');
  s.title('A1', 'Cavidad con tapa móvil · Navier–Stokes');
  s.note('A2', 'La tapa se desliza hacia la derecha y arrastra el fluido: se forma un remolino. Se resuelven ψ (función de corriente) y ω (vorticidad), acopladas.');
  s.note('A3', '∇²ψ = −ω  ·  u ∂ω/∂x + v ∂ω/∂y = (1/Re) ∇²ω  ·  en las paredes ψ = 0 y ω por la fórmula de Thom. Consigna: subí Re de a poco (10, 20, 40) y mirá cómo se corre el centro del remolino.');
  s.set('A5', 'Re, número de Reynolds').set('C5', 10, { tint: 'teal', bold: true });
  s.set('A6', 'U, velocidad de la tapa').set('C6', 1, { tint: 'teal', bold: true });
  s.set('A7', 'h, tamaño de la celda').set('C7', '=1/14', { numFmtCode: '0.0000' });
  s.variable('C5', 'Re', 'Número de Reynolds');
  s.variable('C6', 'U', 'Velocidad de la tapa');
  s.variable('C7', 'h', 'Tamaño de la celda');

  const n = 15, r0 = 10;
  const psi = 3, omega = psi + n + 1; // first column of each field (D and T)
  s.set(at(r0 - 1, psi), 'ψ · función de corriente', { bold: true }).wide(at(r0 - 1, psi), n);
  s.set(at(r0 - 1, omega), 'ω · vorticidad', { bold: true }).wide(at(r0 - 1, omega), n);
  const P = (r: number, c: number) => at(r0 + r, psi + c);
  const W = (r: number, c: number) => at(r0 + r, omega + c);
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      const edge = r === 0 || r === n - 1 || c === 0 || c === n - 1;
      const corner = (r === 0 || r === n - 1) && (c === 0 || c === n - 1);
      s.set(P(r, c), edge ? 0 : `=(${P(r, c - 1)}+${P(r, c + 1)}+${P(r - 1, c)}+${P(r + 1, c)}+$C$7^2*${W(r, c)})/4`, { ...FIELD, numFmtCode: '0.000' });
      let w: string;
      if (corner) w = '0';
      else if (r === 0) w = `=-2*${P(1, c)}/$C$7^2-2*$C$6/$C$7`; // the moving lid
      else if (r === n - 1) w = `=-2*${P(n - 2, c)}/$C$7^2`;
      else if (c === 0) w = `=-2*${P(r, 1)}/$C$7^2`;
      else if (c === n - 1) w = `=-2*${P(r, n - 2)}/$C$7^2`;
      else
        w = `=(${W(r, c - 1)}+${W(r, c + 1)}+${W(r - 1, c)}+${W(r + 1, c)})/4-$C$5/16*((${P(r - 1, c)}-${P(r + 1, c)})*(${W(r, c + 1)}-${W(r, c - 1)})-(${P(r, c + 1)}-${P(r, c - 1)})*(${W(r - 1, c)}-${W(r + 1, c)}))`;
      s.set(W(r, c), w, { ...FIELD, numFmtCode: '0.0' });
    }
  s.variable(`${P(1, 1)}:${P(n - 2, n - 2)}`, 'ψ', 'Función de corriente');
  s.variable(`${W(1, 1)}:${W(n - 2, n - 2)}`, 'ω', 'Vorticidad');
  s.conditional(`${P(0, 0)}:${P(n - 1, n - 1)}`, { ...HEAT_SCALE, color: [...HEAT_SCALE.color].reverse() });
  s.conditional(`${W(1, 1)}:${W(n - 2, n - 2)}`, HEAT_SCALE);
  s.width(col(psi), col(omega + n - 1), 52);
  s.set(at(r0 + n + 1, 0), 'Centro del remolino: ψ mínima').set(at(r0 + n + 1, 5), `=MIN(${P(1, 1)}:${P(n - 2, n - 2)})`, { numFmtCode: '0.0000', bold: true });
  return workbook('Cavidad (Navier–Stokes)', s);
}

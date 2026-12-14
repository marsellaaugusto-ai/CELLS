import type { Workbook } from '../model/types';
import type { View3DSpec } from '../view3d/types';
import { FIELD, HEAT_SCALE, SheetDraft, at, col, workbook } from './draft';

// A bar cooling down: the heat equation ∂T/∂t = α ∂²T/∂x², stepped explicitly (FTCS) one row per
// time step, and then checked with the derivatives the sheet takes of its own block:
// DERIVADA.PARCIAL along t and along x, which should agree. A sensor with noise shows why
// derivatives of measured data need SUAVIZAR first.

/** The grid's place on the sheet (0-based): positions across, time steps down. */
export const BAR = { c0: 3, nodes: 21, r0: 11, steps: 40 } as const;

/** A small fixed "noise" for the sensor, the same every time (no random numbers in the sheet). */
const noise = (n: number) => +(0.6 * Math.sin(12.9898 * n + 4.1) + 0.4 * Math.sin(78.233 * n)).toFixed(2);

export function coolingBar(): Workbook {
  const s = new SheetDraft('Barra');
  s.title('A1', 'Una barra que se enfría · derivadas de un bloque de la hoja');
  s.note('A2', 'La barra arranca con un perfil caliente 100·sen(πx/L) y sus extremos quedan a 0 °C. Cada fila es un paso de tiempo: T(i, n+1) = T(i, n) + r·(T(i−1, n) − 2·T(i, n) + T(i+1, n)), con r = α·Δt/Δx².');
  s.note('A3', 'Consigna: abajo, DERIVADA.PARCIAL calcula ∂T/∂t y α·∂²T/∂x² del bloque: ¿se parecen? (en 3D está su diferencia). Subí Δt a 3 s: ESTABILIDAD.CALOR avisa que r pasa de ½. El perfil liso tarda en mostrarlo: escribí 0 en H12 (un pozo frío) y mirá cómo el error crece y oscila fila a fila. A la derecha, un sensor con ruido: compará su derivada antes y después de SUAVIZAR.');

  const params: [string, string, number | string, string][] = [
    ['Difusividad α (cm²/s)', 'α', 0.2, 'teal'],
    ['Δx (cm)', 'dx', 1, 'teal'],
    ['Δt (s)', 'dt', 2, 'teal'],
    ['Temperatura inicial máxima (°C)', 'T_max', 100, 'teal'],
  ];
  params.forEach(([label, symbol, v], i) => {
    s.set(at(4 + i, 0), label).set(at(4 + i, 2), v, { tint: 'teal', bold: true });
    s.variable(at(4 + i, 2), symbol, label);
  });
  s.set('A9', 'r = α·Δt/Δx² (ESTABILIDAD.CALOR)').set('C9', '=ESTABILIDAD.CALOR(C5;C7;C6)', { bold: true, numFmtCode: '0.000' });

  const { c0, nodes, r0, steps } = BAR;
  const c1 = c0 + nodes - 1, r1 = r0 + steps;
  const L = nodes - 1;
  // Header row: the position x (cm). Column C: the time t (s).
  s.set(at(r0 - 1, 1), 'n', { bold: true, align: 'center' }).set(at(r0 - 1, 2), 't (s) \\ x (cm)', { bold: true, align: 'center' });
  for (let c = c0; c <= c1; c++) s.set(at(r0 - 1, c), `=${c - c0}*$C$6`, { bold: true, align: 'center', numFmtCode: '0' });
  for (let n = 0; n <= steps; n++) {
    const r = r0 + n;
    s.set(at(r, 1), n, { align: 'center' }).set(at(r, 2), `=${n}*$C$7`, { align: 'center', numFmtCode: '0' });
    for (let c = c0; c <= c1; c++) {
      const raw =
        c === c0 || c === c1
          ? '0'
          : n === 0
            ? `=$C$8*SENO(PI()*${c - c0}/${L})`
            : `=${at(r - 1, c)}+$C$9*(${at(r - 1, c - 1)}-2*${at(r - 1, c)}+${at(r - 1, c + 1)})`;
      s.set(at(r, c), raw, FIELD);
    }
  }
  const bar = `${at(r0, c0)}:${at(r1, c1)}`;
  s.variable(bar, 'T', 'Temperatura de la barra (°C)');
  s.conditional(bar, HEAT_SCALE);
  s.width('A', 'A', 210).width(col(c0), col(c1), 44);

  // The check against the exact solution T = T_max·sen(πx/L)·e^(−α(π/L)²t), at the centre.
  const mid = at(r1, c0 + (L >> 1));
  const check = r1 + 2;
  s.set(at(check, 0), 'Centro al final (hoja)').set(at(check, 2), `=${mid}`, { numFmtCode: '0.00', bold: true });
  s.set(at(check + 1, 0), 'Centro al final (exacta)').set(at(check + 1, 2), `=C8*EXP(-C5*(PI()/(${L}*C6))^2*${steps}*C7)`, { numFmtCode: '0.00', bold: true });
  s.set(at(check + 2, 0), 'Calor total al inicio (∫T dx)').set(at(check + 2, 2), `=INTEGRAR.DATOS(${at(r0, c0)}:${at(r0, c1)};${at(r0 - 1, c0)}:${at(r0 - 1, c1)})`, { numFmtCode: '0.0', bold: true });
  s.set(at(check + 3, 0), 'Calor total al final (∫T dx)').set(at(check + 3, 2), `=INTEGRAR.DATOS(${at(r1, c0)}:${at(r1, c1)};${at(r0 - 1, c0)}:${at(r0 - 1, c1)})`, { numFmtCode: '0.0', bold: true });

  // ∂T/∂t and α·∂²T/∂x² of the whole block, each spilled from one formula.
  const d0 = check + 6, d1 = d0 + steps;
  s.set(at(d0 - 1, 0), '∂T/∂t (°C/s) · DERIVADA.PARCIAL(…; "t"; 1; Δx; Δt)', { bold: true });
  s.set(at(d0, c0), `=DERIVADA.PARCIAL(${bar};"t";1;C6;C7)`, FIELD);
  const e0 = d1 + 3, e1 = e0 + steps;
  s.set(at(e0 - 1, 0), 'α·∂²T/∂x² (°C/s) · C5*DERIVADA.PARCIAL(…; "x"; 2; Δx)', { bold: true });
  s.set(at(e0, c0), `=C5*DERIVADA.PARCIAL(${bar};"x";2;C6)`, FIELD);
  const dt = `${at(d0, c0)}:${at(d1, c1)}`, xx = `${at(e0, c0)}:${at(e1, c1)}`;
  s.style(dt, { ...FIELD, numFmtCode: '0.000' }).style(xx, { ...FIELD, numFmtCode: '0.000' });
  // Blue where the bar loses heat fastest, white where it barely changes.
  const COOL = { type: 'colorScale', cfvo: [{ type: 'min' }, { type: 'max' }], color: [{ argb: 'FF2C7BB6' }, { argb: 'FFF7F7F7' }] };
  s.conditional(dt, COOL).conditional(xx, COOL);
  s.set(at(e1 + 2, 0), 'Mayor diferencia entre los dos').set(at(e1 + 2, 2), `=MAX(ABS(${dt}-${xx}))`, { numFmtCode: '0.000', bold: true });

  // A sensor in the middle of the bar, read with a little noise.
  const sc = c1 + 2; // Z
  const tCol = col(sc), rawCol = col(sc + 1), dRaw = col(sc + 2), smooth = col(sc + 3), dSmooth = col(sc + 4);
  s.set(at(r0 - 2, sc), 'Sensor con ruido', { bold: true });
  [['t (s)', sc], ['T medida', sc + 1], ['dT/dt cruda', sc + 2], ['T suavizada', sc + 3], ['dT/dt suavizada', sc + 4]].forEach(([h, c]) =>
    s.set(at(r0 - 1, c as number), h as string, { bold: true, align: 'center' }),
  );
  for (let n = 0; n <= steps; n++) {
    const r = r0 + n;
    s.set(at(r, sc), `=${at(r, 2)}`, { align: 'center', numFmtCode: '0' });
    s.set(at(r, sc + 1), `=${at(r, c0 + (L >> 1))}+${noise(n)}`, { numFmtCode: '0.00' });
  }
  const ts = `${tCol}${r0 + 1}:${tCol}${r1 + 1}`, measured = `${rawCol}${r0 + 1}:${rawCol}${r1 + 1}`;
  s.set(`${dRaw}${r0 + 1}`, `=DERIVADA.DATOS(${measured};${ts};1)`, { numFmtCode: '0.00' });
  s.set(`${smooth}${r0 + 1}`, `=SUAVIZAR(${measured};9;2;${ts})`, { numFmtCode: '0.00' });
  s.set(`${dSmooth}${r0 + 1}`, `=DERIVADA.DATOS(${smooth}${r0 + 1}:${smooth}${r1 + 1};${ts};1)`, { numFmtCode: '0.00' });
  // Spilled cells take the format of the cells they land on.
  s.style(`${dRaw}${r0 + 1}:${dSmooth}${r1 + 1}`, { numFmtCode: '0.00' });
  s.width(tCol, dSmooth, 92);

  const views: View3DSpec[] = [
    { id: `${s.id}-T`, kind: 'table', title: 'T(x, t): la barra que se enfría', range: bar },
    { id: `${s.id}-dif`, kind: 'table', title: '∂T/∂t − α·∂²T/∂x²', range: dt, compare: xx, compareMode: 'diff', closed: true },
  ];
  s.layout.views3d = views;
  return workbook('Barra que se enfría', s);
}

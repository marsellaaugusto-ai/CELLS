import FormulaParser from 'fast-formula-parser';
import * as g from './gridCalculus';
import { calcNote } from './calcContext';
import { block, given, number, series, word, type Arg } from './fnArgs';

// The sheet's functions for calculus on data (gridCalculus.ts). Results spill with the shape of
// the data: a column for a column, a row for a row, a block for a block.
//   =DERIVADA.DATOS(B2:B50; A2:A50; [orden])        dy/dx of measured values (x may be uneven)
//   =DERIVADA.PARCIAL(C5:X30; "x"; [orden]; [dx]; [dy])   ∂/∂x across columns, ∂/∂y or ∂/∂t down rows
//   =LAPLACIANO(C5:X30; [dx]; [dy])                 ∂²/∂x² + ∂²/∂y²
//   =GRADIENTE(C5:X30; [dx]; [dy]; ["modulo"|"angulo"|"x"|"y"])
//   =INTEGRAR.DATOS(B2:B50; A2:A50; ["acumulada"])  trapezoids
//   =SUAVIZAR(B2:B50; [ventana]; [grado]; [x])      Savitzky–Golay
//   =ESTABILIDAD.CALOR(α; dt; dx; [dy])             r = α·dt/dx², with a note past ½
// Spanish names are in translate.ts.

const { FormulaError } = FormulaParser;

/** Runs the math, turning its errors into the sheet's with the message as a note. */
function run<T>(f: () => T): T {
  try {
    return f();
  } catch (e) {
    if (e instanceof g.GridError) {
      calcNote(e.message);
      throw new FormulaError(e.code);
    }
    throw e;
  }
}

const xsOf = (arg: Arg | undefined, n: number): number[] | null => {
  if (!given(arg)) return null;
  const x = series(arg).v;
  if (x.length !== n) {
    calcNote('Los valores y las x tienen que tener el mismo largo.');
    throw new FormulaError('#VALUE!');
  }
  return x;
};

export const GRID_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  DATADERIV: (ys, xs, order) => {
    const { v, shape } = series(ys);
    const x = xsOf(xs, v.length);
    const k = number(order, 1);
    return run(() => {
      const d = g.derivData(v, x, k);
      const n = g.noiseNote(v, x, k, d);
      if (n) calcNote(n);
      return shape(d);
    });
  },
  PARTIALDERIV: (b, axis, order, dx, dy) => {
    const a = word(axis) || 'x';
    if (a !== 'x' && a !== 'y' && a !== 't') {
      calcNote('La dirección es "x" (a lo largo de las columnas), "y" o "t" (hacia abajo, por filas).');
      throw new FormulaError('#VALUE!');
    }
    const data = block(b);
    const k = number(order, 1);
    return run(() => {
      const out = g.partial(data, a, k, number(dx, 1), number(dy, 1));
      // Noise: judged on the middle line along the derivative's direction.
      const line = a === 'x' ? data[data.length >> 1] : data.map((r) => r[r.length >> 1]);
      const dLine = a === 'x' ? out[data.length >> 1] : out.map((r) => r[r.length >> 1]);
      const n = line.length >= 8 ? g.noiseNote(line, null, k, dLine) : null;
      if (n) calcNote(n);
      return out;
    });
  },
  LAPLACIAN: (b, dx, dy) => {
    const data = block(b);
    return run(() => g.laplacian(data, number(dx, 1), number(dy, 1)));
  },
  GRIDGRADIENT: (b, dx, dy, what) => {
    const data = block(b);
    const w = word(what) || 'modulo';
    if (!['modulo', 'angulo', 'x', 'y'].includes(w)) {
      calcNote('Lo que se pide es "modulo", "angulo", "x" o "y".');
      throw new FormulaError('#VALUE!');
    }
    return run(() => g.gradient(data, number(dx, 1), number(dy, 1), w as 'modulo'));
  },
  DATAINTEGRAL: (ys, xs, mode) => {
    const { v, shape } = series(ys);
    const x = xsOf(xs, v.length);
    const cumulative = word(mode).startsWith('acum');
    return run(() => {
      const out = g.integrateData(v, x, cumulative);
      return cumulative ? shape(out) : out[0];
    });
  },
  SGSMOOTH: (ys, window, degree, xs) => {
    const { v, shape } = series(ys);
    const x = xsOf(xs, v.length);
    return run(() => shape(g.smooth(v, x, number(window, 5), number(degree, 2))));
  },
  HEATSTABILITY: (alpha, dt, dx, dy) =>
    run(() => {
      const r = g.heatNumber(number(alpha, NaN), number(dt, NaN), number(dx, NaN), given(dy) ? number(dy, NaN) : undefined);
      if (r.note) calcNote(r.note);
      return r.r;
    }),
};

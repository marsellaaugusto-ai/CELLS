import FormulaParser from 'fast-formula-parser';
import * as g from './gridCalculus';
import { calcNote } from './calcContext';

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

interface Arg {
  value: unknown;
  omitted?: boolean;
}

const given = (a: Arg | undefined) => !!a && !a.omitted && a.value !== null && a.value !== undefined && a.value !== '';

/** A block of numbers; an empty or text cell is #VALUE! with a note saying which. */
function block(arg: Arg | undefined): number[][] {
  if (!arg) throw new FormulaError('#VALUE!');
  const v = arg.value;
  const rows = Array.isArray(v) ? (v as unknown[][]) : [[v]];
  return rows.map((row, i) =>
    row.map((x, j) => {
      if (x instanceof FormulaError) throw x;
      if (typeof x !== 'number') {
        calcNote(`Hay una celda ${x === null || x === undefined || x === '' ? 'vacía' : 'con texto'} en el bloque (fila ${i + 1}, columna ${j + 1}): todas tienen que ser números.`);
        throw new FormulaError('#VALUE!');
      }
      return x;
    }),
  );
}

/** A row or a column of numbers, and how to give a result back in the same shape. */
function series(arg: Arg | undefined): { v: number[]; shape: (out: number[]) => number[][] } {
  const b = block(arg);
  if (b.length === 1) return { v: b[0], shape: (out) => [out] };
  if (b[0].length === 1) return { v: b.map((r) => r[0]), shape: (out) => out.map((x) => [x]) };
  calcNote('Los datos tienen que ser una sola fila o una sola columna. Para un bloque usá DERIVADA.PARCIAL.');
  throw new FormulaError('#VALUE!');
}

function number(arg: Arg | undefined, fallback: number): number {
  if (!given(arg)) return fallback;
  const v = Array.isArray(arg!.value) ? (arg!.value as unknown[][])[0]?.[0] : arg!.value;
  if (v instanceof FormulaError) throw v;
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v);
  if (!Number.isFinite(n)) throw new FormulaError('#VALUE!');
  return n;
}

function word(arg: Arg | undefined): string {
  if (!given(arg)) return '';
  const v = Array.isArray(arg!.value) ? (arg!.value as unknown[][])[0]?.[0] : arg!.value;
  return String(v).trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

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

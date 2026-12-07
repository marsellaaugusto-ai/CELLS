// A canvas layer, made ready to draw: its expressions compiled against the sheet's current
// values, its ranges read, or the message that says why it can't be drawn.

import type { Workbook, Value } from '../model/types';
import type { Spills } from '../engine/spill';
import { buildDag } from '../equations/dag';
import { constant, tryCompile } from './expr';
import { cellRef, conicInfo, isRegularPolygon, readComplex, readMatrix, readPoints, type ComplexPoint, type ConicInfo, type SheetPoint } from './analysis';
import { conicForm } from './plane';
import { classify, type SystemInfo } from '../engine/systems';
import type { Layer } from './types';
import { tryCompileComplex } from './complexExpr';
import { matrixMap, preimage, presetOf, type GridValues, type MapMode, type PlaneFn, type Pt } from './maps';
import { complexLabel, parseComplex } from '../engine/complex';
import { prepareCalc, type CalcReady } from './calcLayers';
import { isCalc } from './calcTools';

/** A point of the sheet carried by a map: where it starts (u, v) and where it lands (x, y). */
export interface MapPoint {
  /** The cells it was read from (kx = ky for a+bi in one cell), to drag it. */
  kx: string;
  ky: string;
  /** Read as a complex number (a+bi) or as a pair (x, y). */
  complex: boolean;
  src: Pt | null;
  img: Pt | null;
}

export type Ready =
  | { kind: 'graph'; layer: Layer; f: (x: number) => number; /** Sampled sparsely: each value recalculates the sheet. */ costly?: boolean }
  | { kind: 'curve'; layer: Layer; fx: (t: number) => number; fy: (t: number) => number; t0: number; t1: number }
  | { kind: 'implicit'; layer: Layer; F: (x: number, y: number) => number; conic?: ConicInfo }
  | { kind: 'points'; layer: Layer; points: SheetPoint[]; vectors: boolean }
  /** Complex numbers on the Argand plane; `polygon` when they are the vertices of a regular n-gon (roots). */
  | { kind: 'complex'; layer: Layer; points: ComplexPoint[]; polygon: boolean }
  /** A 2×2 matrix acting on the plane; `columns` are A·e₁ and A·e₂ with their cells. */
  | { kind: 'transform'; layer: Layer; m: number[][]; columns: SheetPoint[] }
  /** Lines a·x + b·y = c, one per row, and what Rouché–Frobenius says about them. */
  | { kind: 'lines'; layer: Layer; rows: number[][]; info: SystemInfo }
  /** A map of the plane: its grid's image is drawn; `points` are the sheet's data it carries (or reads back). */
  | { kind: 'map'; layer: Layer; F: PlaneFn; mode: MapMode; grid: GridValues; matrix?: number[][]; points: MapPoint[]; dataError?: string }
  /** A calculus tool: secant and tangent, Riemann sums, Taylor, Euler, polar areas. */
  | CalcReady
  | { kind: 'error'; layer: Layer; message: string };

export interface Context {
  wb: Workbook;
  sheetId: string;
  values: Record<string, Value>;
  computed: Record<string, Record<string, Value>>;
  spills?: Spills;
}

const cellNumber = (values: Record<string, Value>) => (ref: string) => {
  const v = values[ref];
  return typeof v === 'number' ? v : typeof v === 'boolean' ? +v : NaN;
};

/** "La hoja es la función": y is what the output cell gives when the input cell is x. */
function sheetFunction(ctx: Context, layer: Layer): Ready {
  const input = cellRef(layer.input), output = cellRef(layer.output);
  if (!input || !output) return { kind: 'error', layer, message: 'Elegí la celda que hace de x y la celda que da y.' };
  const dag = buildDag(ctx.wb, ctx.computed, { sheetId: ctx.sheetId, key: output }, { depth: 40, maxFormulas: 200, spills: ctx.spills });
  if (!dag) return { kind: 'error', layer, message: `${output} no tiene una fórmula.` };
  const param = Object.entries(dag.paramCell).find(([, c]) => c.sheetId === ctx.sheetId && c.key === input)?.[0];
  if (!param) return { kind: 'error', layer, message: `${output} no depende de ${input} (o la cadena de fórmulas es demasiado larga).` };
  const out = Object.entries(dag.formulaCell).find(([, c]) => c.sheetId === ctx.sheetId && c.key === output)?.[0];
  if (!out) return { kind: 'error', layer, message: `No encuentro la fórmula de ${output}.` };
  const base = dag.state.values as Record<string, number>;
  const memo = new Map<number, number>();
  const f = (x: number) => {
    let y = memo.get(x);
    if (y === undefined) {
      const r = dag.recompute({ ...base, [param]: x }).outputs[out];
      y = r === null || r === undefined ? NaN : r;
      if (memo.size > 4000) memo.clear();
      memo.set(x, y);
    }
    return y;
  };
  return { kind: 'graph', layer, f, costly: true };
}

export function prepare(ctx: Context, layer: Layer): Ready {
  const cell = cellNumber(ctx.values);
  if (isCalc(layer.kind)) {
    const r = prepareCalc(layer as Layer & { kind: typeof layer.kind }, cell, ctx.values);
    return 'error' in r ? { kind: 'error', layer, message: r.error } : r;
  }
  const compiled = (src: string | undefined, vars: string[]) => tryCompile(src, vars, cell);
  switch (layer.kind) {
    case 'function': {
      const r = compiled(layer.expr, ['x']);
      return 'error' in r ? { kind: 'error', layer, message: r.error } : { kind: 'graph', layer, f: (x) => r.f({ x }) };
    }
    case 'polar': {
      const r = compiled(layer.expr, ['t']);
      if ('error' in r) return { kind: 'error', layer, message: r.error };
      const rho = (t: number) => r.f({ t });
      return { kind: 'curve', layer, fx: (t) => rho(t) * Math.cos(t), fy: (t) => rho(t) * Math.sin(t), t0: constant(layer.from, 0, cell), t1: constant(layer.to, 2 * Math.PI, cell) };
    }
    case 'parametric': {
      const x = compiled(layer.expr, ['t']), y = compiled(layer.expr2, ['t']);
      if ('error' in x) return { kind: 'error', layer, message: `x(t): ${x.error}` };
      if ('error' in y) return { kind: 'error', layer, message: `y(t): ${y.error}` };
      return { kind: 'curve', layer, fx: (t) => x.f({ t }), fy: (t) => y.f({ t }), t0: constant(layer.from, 0, cell), t1: constant(layer.to, 2 * Math.PI, cell) };
    }
    case 'implicit': {
      const r = compiled(layer.expr, ['x', 'y']);
      return 'error' in r ? { kind: 'error', layer, message: r.error } : { kind: 'implicit', layer, F: (x, y) => r.f({ x, y }) };
    }
    case 'conic': {
      const m = readMatrix(ctx.values, layer.range);
      if (!m) return { kind: 'error', layer, message: 'Elegí la matriz de la cónica: un rango de 3×3.' };
      if (m.length !== 3 || m[0].length !== 3) return { kind: 'error', layer, message: `La matriz de una cónica es de 3×3 (${layer.range} es de ${m.length}×${m[0].length}).` };
      if (!m.flat().every(Number.isFinite)) return { kind: 'error', layer, message: `Hay celdas sin número en ${layer.range}.` };
      return { kind: 'implicit', layer, F: conicForm(m), conic: conicInfo(m) };
    }
    case 'transform': {
      const m = readMatrix(ctx.values, layer.range);
      if (!m) return { kind: 'error', layer, message: 'Elegí una matriz de 2×2: sus columnas son adónde van î y ĵ.' };
      if (m.length !== 2 || m[0].length !== 2) return { kind: 'error', layer, message: `Una transformación del plano es una matriz de 2×2 (${layer.range} es de ${m.length}×${m[0].length}).` };
      if (!m.flat().every(Number.isFinite)) return { kind: 'error', layer, message: `Hay celdas sin número en ${layer.range}.` };
      return { kind: 'transform', layer, m, columns: readPoints(ctx.values, layer.range, true) };
    }
    case 'system': {
      const m = readMatrix(ctx.values, layer.range);
      if (!m) return { kind: 'error', layer, message: 'Elegí las ecuaciones: una fila por ecuación, con a, b y c de a·x + b·y = c.' };
      if (m[0].length !== 3) return { kind: 'error', layer, message: `Para dibujarlo cada fila tiene tres números, a·x + b·y = c (${layer.range} tiene ${m[0].length} columnas).` };
      if (!m.flat().every(Number.isFinite)) return { kind: 'error', layer, message: `Hay celdas sin número en ${layer.range}.` };
      return { kind: 'lines', layer, rows: m, info: classify(m) };
    }
    case 'complex': {
      if (!layer.range) return { kind: 'error', layer, message: 'Elegí un rango con números complejos: 3+2i, -i, 4…' };
      const points = readComplex(ctx.values, layer.range);
      return points.length ? { kind: 'complex', layer, points, polygon: isRegularPolygon(points) } : { kind: 'error', layer, message: `No hay números complejos en ${layer.range} (se escriben como 3+2i).` };
    }
    case 'points':
    case 'vectors': {
      if (!layer.range) return { kind: 'error', layer, message: layer.kind === 'points' ? 'Elegí un rango con las coordenadas (x, y).' : 'Elegí una matriz de dos filas: cada columna es un vector.' };
      const points = readPoints(ctx.values, layer.range, layer.kind === 'vectors');
      return points.length ? { kind: 'points', layer, points, vectors: layer.kind === 'vectors' } : { kind: 'error', layer, message: `No hay pares de números en ${layer.range}.` };
    }
    case 'map':
      return planeMap(ctx, layer);
    case 'sheet':
      return sheetFunction(ctx, layer);
  }
}

/** The data of a map layer: pairs (x, y) in two columns or rows, or complex numbers a+bi. */
function readData(values: Record<string, Value>, range: string): { kx: string; ky: string; x: number; y: number; complex: boolean }[] {
  const pairs = readPoints(values, range, false);
  if (pairs.length) return pairs.map((p) => ({ ...p, complex: false }));
  return readComplex(values, range).map((p) => ({ ...p, complex: true }));
}

function planeMap(ctx: Context, layer: Layer): Ready {
  const cell = cellNumber(ctx.values);
  const mode = layer.mode ?? presetOf(layer.preset)?.mode ?? 'complex';
  const gs = layer.grid ?? presetOf(layer.preset)?.grid ?? presetOf('square')!.grid;
  const grid: GridValues = {
    u0: constant(gs.u0, -4, cell), u1: constant(gs.u1, 4, cell), du: constant(gs.du, 1, cell),
    v0: constant(gs.v0, -4, cell), v1: constant(gs.v1, 4, cell), dv: constant(gs.dv, 1, cell),
  };
  if (grid.u1 <= grid.u0 || grid.v1 <= grid.v0) return { kind: 'error', layer, message: 'En la cuadrícula, el «hasta» tiene que ser mayor que el «desde».' };
  let F: PlaneFn;
  let matrix: number[][] | undefined;
  if (mode === 'complex') {
    const r = tryCompileComplex(layer.expr, (ref) => parseComplex(ctx.values[ref]));
    if ('error' in r) return { kind: 'error', layer, message: r.error };
    F = (u, v) => {
      const w = r.f({ re: u, im: v });
      return [w.re, w.im];
    };
  } else if (mode === 'coords') {
    const x = tryCompile(layer.expr, ['u', 'v'], cell), y = tryCompile(layer.expr2, ['u', 'v'], cell);
    if ('error' in x) return { kind: 'error', layer, message: `x(u, v): ${x.error}` };
    if ('error' in y) return { kind: 'error', layer, message: `y(u, v): ${y.error}` };
    F = (u, v) => [x.f({ u, v }), y.f({ u, v })];
  } else {
    const m = readMatrix(ctx.values, layer.range);
    if (!m) return { kind: 'error', layer, message: 'Elegí la matriz: 2×2 (lineal) o 3×3 (en coordenadas homogéneas).' };
    if (!((m.length === 2 && m[0].length === 2) || (m.length === 3 && m[0].length === 3))) return { kind: 'error', layer, message: `La matriz tiene que ser de 2×2 o de 3×3 (${layer.range} es de ${m.length}×${m[0].length}).` };
    if (!m.flat().every(Number.isFinite)) return { kind: 'error', layer, message: `Hay celdas sin número en ${layer.range}.` };
    matrix = m;
    F = matrixMap(m);
  }
  const points: MapPoint[] = [];
  let dataError: string | undefined;
  if (layer.data?.trim()) {
    const data = readData(ctx.values, layer.data.toUpperCase().replace(/\$/g, ''));
    if (!data.length) dataError = `No hay puntos en ${layer.data}: pares (x, y) en dos columnas o números como 3+2i.`;
    for (const d of data.slice(0, 200)) {
      const p: Pt = [d.x, d.y];
      if (layer.inverse) points.push({ kx: d.kx, ky: d.ky, complex: d.complex, img: p, src: preimage(F, d.x, d.y, grid) });
      else {
        const img = F(d.x, d.y);
        points.push({ kx: d.kx, ky: d.ky, complex: d.complex, src: p, img: img.every(Number.isFinite) ? img : null });
      }
    }
  }
  return { kind: 'map', layer, F, mode, grid, matrix, points, dataError };
}

/** A point as the map's own plane writes it: a+bi for f(z), (x; y) otherwise. */
export function pointText(p: Pt, complex: boolean): string {
  return complex ? complexLabel({ re: p[0], im: p[1] }) : `(${complexLabel({ re: p[0], im: 0 })}; ${complexLabel({ re: p[1], im: 0 })})`;
}

import type { Value } from '../model/types';
import { constant, tryCompile, type Compiled } from '../canvas/expr';
import { cellRef, readMatrix } from '../canvas/analysis';
import { toKey } from '../model/address';
import { parseRange } from '../model/charts';
import { tryCompileComplex } from '../canvas/complexExpr';
import { abs, arg, parseComplex } from '../engine/complex';
import type { View3DSpec } from './types';

// From a 3D view and the sheet's values to plain numbers ready to draw: a grid of points (the
// surfaces), a cloud of points or a block of bars, with their bounds. No three.js here, so it is
// tested on its own and the drawing (View3DScene) only turns numbers into meshes.

export type Range = [number, number];

export interface Bounds {
  x: Range;
  y: Range;
  z: Range;
}

/** A surface: nu × nv points (row-major, u fastest), NaN where it isn't defined. */
export interface GridShape {
  kind: 'grid';
  nu: number;
  nv: number;
  x: Float64Array;
  y: Float64Array;
  z: Float64Array;
  /** The number each point is colored by (the height, unless said otherwise). */
  tone: Float64Array;
  /** The tone is an angle from −π to π, colored around the color wheel (the argument of f(z)). */
  phase?: boolean;
  /** A second surface over the same points (a block compared with the first), drawn see-through. */
  second?: Float64Array;
}

export interface PointsShape {
  kind: 'points';
  x: number[];
  y: number[];
  z: number[];
  /** Colored by this when given, else by z. */
  tone: number[];
  /** A scale for each point's radius, 1 when not given. */
  size: number[];
  /** How many points there are before the time filter. */
  total: number;
  /** What the color and the size stand for: the header above their columns. */
  toneName?: string;
  sizeName?: string;
}

export interface BarsShape {
  kind: 'bars';
  rows: number;
  cols: number;
  /** rows × cols heights, NaN for an empty cell. */
  heights: number[];
  /** The x and y each column and row stand for (their headers, or 1, 2, 3…). */
  xs: number[];
  ys: number[];
  heat: boolean;
  /** The texts next to the block, when there are: above each column and left of each row. */
  colNames?: string[];
  rowNames?: string[];
}

export type Shape = (GridShape | PointsShape | BarsShape) & { bounds: Bounds; tones: Range; labels: [string, string, string] };
export type Built = Shape | { kind: 'error'; message: string };

const MAX_N = 120;

export function cellNumber(values: Record<string, Value>) {
  return (ref: string) => {
    const v = values[ref.replace(/\$/g, '').toUpperCase()];
    return typeof v === 'number' ? v : typeof v === 'boolean' ? +v : NaN;
  };
}

function range(values: Iterable<number>): Range {
  let a = Infinity, b = -Infinity;
  for (const v of values) {
    if (!Number.isFinite(v)) continue;
    if (v < a) a = v;
    if (v > b) b = v;
  }
  if (a === Infinity) return [0, 1];
  // A flat range still needs some height to be drawn.
  return a === b ? [a - 0.5, b + 0.5] : [a, b];
}

export function buildView(spec: View3DSpec, values: Record<string, Value>): Built {
  switch (spec.kind) {
    case 'surface':
    case 'parametric':
      return formulaGrid(spec, values);
    case 'complex':
      return complexGrid(spec, values);
    case 'table':
      return tableGrid(spec, values);
    case 'bars':
      return bars(spec, values);
    case 'scatter':
      return scatter(spec, values);
  }
}

function formulaGrid(spec: View3DSpec, values: Record<string, Value>): Built {
  const cell = cellNumber(values);
  const param = spec.kind === 'parametric';
  const vars = param ? ['u', 'v'] : ['x', 'y'];
  const fx = tryCompile(spec.expr, vars, cell);
  if ('error' in fx) return { kind: 'error', message: `${param ? 'x(u, v)' : 'z(x, y)'}: ${fx.error}` };
  let fy: Compiled = () => NaN, fz: Compiled = () => NaN;
  if (param) {
    const cy = tryCompile(spec.exprY, vars, cell), cz = tryCompile(spec.exprZ, vars, cell);
    if ('error' in cy) return { kind: 'error', message: `y(u, v): ${cy.error}` };
    if ('error' in cz) return { kind: 'error', message: `z(u, v): ${cz.error}` };
    fy = cy.f;
    fz = cz.f;
  }
  const a0 = constant(spec.x0, -1, cell), a1 = constant(spec.x1, 1, cell);
  const b0 = constant(spec.y0, -1, cell), b1 = constant(spec.y1, 1, cell);
  if (a0 === a1 || b0 === b1) return { kind: 'error', message: 'Los intervalos no pueden empezar y terminar en el mismo número.' };
  const n = Math.max(2, Math.min(MAX_N, Math.round(spec.n ?? 40)));
  const size = n * n;
  const x = new Float64Array(size), y = new Float64Array(size), z = new Float64Array(size);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const a = a0 + ((a1 - a0) * i) / (n - 1), b = b0 + ((b1 - b0) * j) / (n - 1);
      const k = j * n + i;
      if (param) {
        const env = { u: a, v: b };
        x[k] = fx.f(env);
        y[k] = fy(env);
        z[k] = fz(env);
      } else {
        x[k] = a;
        y[k] = b;
        z[k] = fx.f({ x: a, y: b });
      }
    }
  for (let k = 0; k < size; k++) if (!Number.isFinite(z[k]) || !Number.isFinite(x[k]) || !Number.isFinite(y[k])) z[k] = NaN;
  const bounds = { x: range(x), y: range(y), z: range(z) };
  if (![...z].some(Number.isFinite)) return { kind: 'error', message: 'La superficie no tiene ningún punto definido en esos intervalos.' };
  return { kind: 'grid', nu: n, nv: n, x, y, z, tone: z, bounds, tones: bounds.z, labels: ['x', 'y', 'z'] };
}

/** Heights of ln|f| are kept within ±LOG_CAP, so a pole is a tall tower and a zero a deep pit. */
const LOG_CAP = 5;

/**
 * f(z) over a rectangle of the complex plane (x = Re z, y = Im z): the height is ln|f(z)| (or
 * |f(z)|) and the color its argument, so a zero is a pit with every color around it once, and a
 * pole a tower with the colors the other way.
 */
function complexGrid(spec: View3DSpec, values: Record<string, Value>): Built {
  const cell = cellNumber(values);
  const f = tryCompileComplex(spec.expr, (ref) => parseComplex(values[ref.replace(/\$/g, '').toUpperCase()] ?? null));
  if ('error' in f) return { kind: 'error', message: `f(z): ${f.error}` };
  const a0 = constant(spec.x0, -2, cell), a1 = constant(spec.x1, 2, cell);
  const b0 = constant(spec.y0, -2, cell), b1 = constant(spec.y1, 2, cell);
  if (a0 === a1 || b0 === b1) return { kind: 'error', message: 'Los intervalos no pueden empezar y terminar en el mismo número.' };
  const n = Math.max(2, Math.min(MAX_N, Math.round(spec.n ?? 80)));
  const size = n * n;
  const x = new Float64Array(size), y = new Float64Array(size), z = new Float64Array(size), tone = new Float64Array(size);
  const heights: number[] = [];
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = j * n + i;
      x[k] = a0 + ((a1 - a0) * i) / (n - 1);
      y[k] = b0 + ((b1 - b0) * j) / (n - 1);
      const w = f.f({ re: x[k], im: y[k] });
      const m = abs(w);
      if (!Number.isFinite(w.re) || !Number.isFinite(w.im)) {
        // A pole hit right on the grid: as tall as the drawing goes.
        z[k] = spec.modulus ? Infinity : LOG_CAP;
        tone[k] = 0;
        continue;
      }
      z[k] = spec.modulus ? m : Math.max(-LOG_CAP, Math.min(LOG_CAP, Math.log(m)));
      tone[k] = m === 0 ? 0 : arg(w);
      if (Number.isFinite(z[k])) heights.push(z[k]);
    }
  if (!heights.length) return { kind: 'error', message: 'f(z) no está definida en ese rectángulo.' };
  if (spec.modulus) {
    // |f| near a pole has no top: cut it where most of the surface already is.
    heights.sort((p, q) => p - q);
    const cap = Math.max(heights[Math.floor(0.95 * (heights.length - 1))] * 1.5, 1e-9);
    for (let k = 0; k < size; k++) z[k] = Math.min(z[k], cap);
  }
  const bounds = { x: range(x), y: range(y), z: range(z) };
  return { kind: 'grid', nu: n, nv: n, x, y, z, tone, phase: true, bounds, tones: [-Math.PI, Math.PI], labels: ['Re z', 'Im z', spec.modulus ? '|f(z)|' : 'ln|f(z)|'] };
}

/** The argument's color: red at 0, then yellow, green (2π/3), cyan, blue (−2π/3), magenta. */
export function phaseColor(angle: number): [number, number, number] {
  const h = ((((Number.isFinite(angle) ? angle : 0) / (2 * Math.PI)) % 1) + 1) % 1 * 6;
  const c = 0.85, m = 0.1;
  const x = c * (1 - Math.abs((h % 2) - 1));
  const [r, g, b] = h < 1 ? [c, x, 0] : h < 2 ? [x, c, 0] : h < 3 ? [0, c, x] : h < 4 ? [0, x, c] : h < 5 ? [x, 0, c] : [c, 0, x];
  return [r + m, g + m, b + m];
}

/**
 * A block of numbers, with its headers when it has them: a first row and a first column of
 * numbers whose corner is empty are the x and y of the rest (as in a table of z(x, y)).
 */
export function readBlock(values: Record<string, Value>, ref: string | undefined): { z: number[][]; xs: number[]; ys: number[] } | null {
  const m = readMatrix(values, ref?.replace(/\$/g, ''));
  if (!m || !m.length || !m[0].length) return null;
  const headed =
    m.length > 2 && m[0].length > 2 && !Number.isFinite(m[0][0]) &&
    m[0].slice(1).every(Number.isFinite) && m.slice(1).every((row) => Number.isFinite(row[0]));
  if (headed) return { z: m.slice(1).map((row) => row.slice(1)), xs: m[0].slice(1), ys: m.slice(1).map((row) => row[0]) };
  // Without headers, the first row of the sheet is at the back of the drawing (the largest y).
  return { z: m, xs: m[0].map((_, i) => i + 1), ys: m.map((_, j) => m.length - j) };
}

function tableGrid(spec: View3DSpec, values: Record<string, Value>): Built {
  const grid = blockGrid(values, spec.range);
  if (grid.kind === 'error' || !spec.compare?.trim()) return grid;
  // Compared with a second block: the same size, read point by point.
  const other = blockGrid(values, spec.compare);
  if (other.kind === 'error') return { kind: 'error', message: `Para comparar: ${other.message}` };
  if (other.kind !== 'grid' || grid.kind !== 'grid' || other.nu !== grid.nu || other.nv !== grid.nv)
    return { kind: 'error', message: `Los dos bloques tienen que tener el mismo tamaño (${grid.kind === 'grid' ? `${grid.nu} × ${grid.nv}` : ''}).` };
  if (spec.compareMode === 'diff') {
    const z = grid.z.map((a, k) => a - other.z[k]);
    if (![...z].some(Number.isFinite)) return { kind: 'error', message: 'Los bloques no tienen números en los mismos lugares.' };
    // Symmetric around 0, so the color of «no difference» is always the middle one.
    const big = Math.max(1e-12, ...[...z].filter(Number.isFinite).map(Math.abs));
    const bounds = { ...grid.bounds, z: [-big, big] as Range };
    return { ...grid, z, tone: z, bounds, tones: [-big, big], labels: ['columna', 'fila', 'A − B'] };
  }
  const both = range([...grid.z, ...other.z]);
  return { ...grid, second: other.z, bounds: { ...grid.bounds, z: both }, tones: both };
}

function blockGrid(values: Record<string, Value>, ref: string | undefined): Built {
  const block = readBlock(values, ref);
  if (!block) return { kind: 'error', message: 'Elegí un bloque de celdas con números (por ejemplo D11:W24).' };
  const nv = block.z.length, nu = block.z[0].length;
  if (nu < 2 || nv < 2) return { kind: 'error', message: 'El bloque necesita al menos 2 filas y 2 columnas.' };
  const x = new Float64Array(nu * nv), y = new Float64Array(nu * nv), z = new Float64Array(nu * nv);
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      const k = j * nu + i;
      x[k] = block.xs[i];
      y[k] = block.ys[j];
      z[k] = block.z[j][i];
    }
  if (![...z].some(Number.isFinite)) return { kind: 'error', message: 'El bloque no tiene números.' };
  const bounds = { x: range(x), y: range(y), z: range(z) };
  return { kind: 'grid', nu, nv, x, y, z, tone: z, bounds, tones: bounds.z, labels: ['columna', 'fila', 'valor'] };
}

/** Both ends of a range with the same decimals (−2,17 … 2,11, not −2,174 … 2,11). */
export function rangeText(r: Range) {
  const big = Math.max(Math.abs(r[0]), Math.abs(r[1]));
  const d = big === 0 || !Number.isFinite(big) ? 0 : Math.max(0, Math.min(4, 2 - Math.floor(Math.log10(big))));
  // Ends that are whole numbers at that precision go without decimals (-1 … 2, not -1,00 … 2,00).
  const whole = r.every((v) => Math.abs(v - Math.round(v)) < 0.5 * 10 ** -d);
  const f = new Intl.NumberFormat('es-AR', { minimumFractionDigits: whole ? 0 : d, maximumFractionDigits: d });
  return `${f.format(r[0])} … ${f.format(r[1])}`;
}

/** A cell's text, or '' (a number or an empty cell is no name). */
const textAt = (values: Record<string, Value>, r: number, c: number) => {
  if (r < 0 || c < 0) return '';
  const v = values[toKey(r, c)];
  return typeof v === 'string' ? v.trim() : '';
};

/** The names around a block: the row above it and the column left of it, when they hold text. */
export function blockNames(values: Record<string, Value>, ref: string | undefined) {
  const rect = ref ? parseRange(ref.replace(/\$/g, '')) : null;
  if (!rect) return {};
  const cols = Array.from({ length: rect.c1 - rect.c0 + 1 }, (_, i) => textAt(values, rect.r0 - 1, rect.c0 + i));
  const rows = Array.from({ length: rect.r1 - rect.r0 + 1 }, (_, j) => textAt(values, rect.r0 + j, rect.c0 - 1));
  return { colNames: cols.some(Boolean) ? cols : undefined, rowNames: rows.some(Boolean) ? rows : undefined };
}

/** The header of a column of data: the text in the cell above its first cell. */
export function headerOf(values: Record<string, Value>, ref: string | undefined) {
  const rect = ref ? parseRange(ref.replace(/\$/g, '')) : null;
  return rect ? textAt(values, rect.r0 - 1, rect.c0) || undefined : undefined;
}

function bars(spec: View3DSpec, values: Record<string, Value>): Built {
  const block = readBlock(values, spec.range);
  if (!block) return { kind: 'error', message: 'Elegí un bloque de celdas con números: una barra por celda.' };
  const rows = block.z.length, cols = block.z[0].length;
  if (rows * cols > 4000) return { kind: 'error', message: 'Son demasiadas barras (más de 4000): elegí un bloque más chico.' };
  const heights = block.z.flat();
  const z = range([0, ...heights]);
  const bounds = { x: [0.5, cols + 0.5] as Range, y: [0.5, rows + 0.5] as Range, z };
  return { kind: 'bars', rows, cols, heights, xs: block.xs, ys: block.ys, heat: spec.heat !== false, ...blockNames(values, spec.range), bounds, tones: range(heights), labels: ['columna', 'fila', 'valor'] };
}

function column(values: Record<string, Value>, ref: string | undefined): number[] | null {
  if (!ref?.trim()) return null;
  const m = readMatrix(values, ref.replace(/\$/g, ''));
  if (!m) return null;
  // A column, or a row: read along whichever is longer.
  return m.length >= (m[0]?.length ?? 0) ? m.map((row) => row[0]) : m[0];
}

function scatter(spec: View3DSpec, values: Record<string, Value>): Built {
  const c = spec.cols ?? {};
  const xs = column(values, c.x), ys = column(values, c.y);
  if (!xs || !ys) return { kind: 'error', message: 'Elegí al menos las columnas de x y de y (por ejemplo A2:A50 y B2:B50).' };
  const zs = column(values, c.z), tones = column(values, c.color), sizes = column(values, c.size), times = column(values, c.time);
  const timeAt = spec.timeCell && cellRef(spec.timeCell) ? cellNumber(values)(cellRef(spec.timeCell)!) : NaN;
  const n = Math.min(xs.length, ys.length, ...[zs, tones, sizes, times].filter((a): a is number[] => !!a).map((a) => a.length));
  const sizeRange = sizes ? range(sizes) : null;
  const out: PointsShape = { kind: 'points', x: [], y: [], z: [], tone: [], size: [], total: 0 };
  const all = { x: [] as number[], y: [] as number[], z: [] as number[], tone: [] as number[] };
  for (let i = 0; i < n; i++) {
    const x = xs[i], y = ys[i], z = zs ? zs[i] : 0;
    if (![x, y, z].every(Number.isFinite)) continue;
    const tone = tones ? tones[i] : times ? times[i] : z;
    all.x.push(x);
    all.y.push(y);
    all.z.push(z);
    all.tone.push(tone);
    out.total++;
    // The time column with a time cell: the points up to that time (a slider in that cell plays them).
    if (times && Number.isFinite(timeAt) && !(times[i] <= timeAt)) continue;
    out.x.push(x);
    out.y.push(y);
    out.z.push(z);
    out.tone.push(tone);
    const s = sizes && sizeRange ? sizes[i] : NaN;
    out.size.push(Number.isFinite(s) ? 0.5 + (1.5 * (s - sizeRange![0])) / (sizeRange![1] - sizeRange![0]) : 1);
  }
  if (!out.total) return { kind: 'error', message: 'Las columnas no tienen puntos con números.' };
  // The bounds are those of all the points, so the box stays still while the time plays.
  const bounds = { x: range(all.x), y: range(all.y), z: zs ? range(all.z) : ([-1, 1] as Range) };
  const toneName = tones ? headerOf(values, c.color) ?? 'color' : times ? headerOf(values, c.time) ?? 'tiempo' : undefined;
  const sizeName = sizes ? headerOf(values, c.size) ?? 'tamaño' : undefined;
  return { ...out, toneName, sizeName, bounds, tones: range(all.tone), labels: [headerOf(values, c.x) ?? 'x', headerOf(values, c.y) ?? 'y', zs ? headerOf(values, c.z) ?? 'z' : ''] };
}

/** Blue, light yellow, red: Excel's three-color scale, as the sheet's color scales use. */
export function heatColor(t: number): [number, number, number] {
  const stops: [number, number, number][] = [
    [0x2c / 255, 0x7b / 255, 0xb6 / 255],
    [1, 1, 0xbf / 255],
    [0xd7 / 255, 0x19 / 255, 0x1c / 255],
  ];
  const s = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0)) * 2;
  const i = Math.min(1, Math.floor(s)), f = s - i;
  const a = stops[i], b = stops[i + 1];
  return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
}

/** Where a value falls in a range, from 0 to 1. */
export const unit = (v: number, [a, b]: Range) => (b === a ? 0.5 : (v - a) / (b - a));

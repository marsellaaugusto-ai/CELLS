// A "lienzo": a plane where functions, curves, conics, points and vectors read from the sheet are
// drawn, and maps that carry the whole plane. Its layers are saved in the sheet's layout (like charts), so they travel with the book.

/**
 * Where the canvas is shown: in the right panel or floating over the sheet. 'card' and 'tab' are
 * older places, saved in books from before the right panel: they show in the panel too.
 */
export type CanvasPlace = 'float' | 'card' | 'panel' | 'tab';

export const CANVAS_PLACES: { id: 'panel' | 'float'; label: string }[] = [
  { id: 'panel', label: 'En el panel derecho' },
  { id: 'float', label: 'Flotando sobre la hoja' },
];

/** Where a canvas shows now: floating, or in the right panel (the older places go there). */
export const placeOf = (spec: { place: CanvasPlace }): 'float' | 'panel' => (spec.place === 'float' ? 'float' : 'panel');

import { presetOf, type MapGrid, type MapMode } from './maps';
import { CALC_TOOLS, isCalc, type CalcKind } from './calcTools';

export type Axes = 'cartesian' | 'polar';

export type LayerKind = 'function' | 'polar' | 'parametric' | 'implicit' | 'conic' | 'transform' | 'system' | 'complex' | 'map' | 'points' | 'vectors' | 'sheet' | CalcKind;

export interface Layer {
  id: string;
  kind: LayerKind;
  /** function: f(x) · polar: r(θ) · implicit: F(x, y) = G(x, y) · parametric: x(t). */
  expr?: string;
  /** parametric: y(t). */
  expr2?: string;
  /** The parameter's interval (parametric, polar), as expressions: "0", "2*pi". */
  from?: string;
  to?: string;
  /** conic: a 3×3 matrix · transform: a 2×2 matrix · system: rows a b c (a·x + b·y = c) · points / vectors: the coordinates, e.g. "C6:D9". */
  range?: string;
  /** sheet: the cell that plays x and the cell that gives y. */
  input?: string;
  output?: string;
  /** map: how it is given (w = f(z), x(u, v) and y(u, v), or a matrix), the preset it started from, its (u, v) grid. */
  mode?: MapMode;
  preset?: string;
  grid?: MapGrid;
  /** map: a range of the sheet's points (x, y pairs or a+bi) carried by the map… */
  data?: string;
  /** …or, when inverse, points of the arrival plane whose (u, v) are looked for. */
  inverse?: boolean;
  /** map: the right triangle of each image (legs |Re w|, |Im w|, hypotenuse |w|) and the grid's nodes. */
  triangles?: boolean;
  nodes?: boolean;
  /** Calculus tools: their parameters by name (x0, h, n…), as numbers, expressions or cells. */
  params?: Record<string, string>;
  /** Index into the series colors. */
  color: number;
  hidden?: boolean;
}

export interface CanvasSpec {
  id: string;
  title?: string;
  axes: Axes;
  place: CanvasPlace;
  /** Closed canvases stay saved; the Gráficos panel shows them again. */
  closed?: boolean;
  layers: Layer[];
  /** Mark roots, extrema and crossings on the drawing. */
  marks?: boolean;
}

export const LAYER_KINDS: { id: LayerKind; label: string; hint: string }[] = [
  { id: 'function', label: 'y = f(x)', hint: 'x^2 - 2*x · sen(x) · A1*x + B1' },
  { id: 'polar', label: 'r = f(θ)', hint: 'cos(3θ) · 1 + cos(t)' },
  { id: 'parametric', label: 'Paramétrica', hint: 'x = cos(t) · y = sen(t)' },
  { id: 'implicit', label: 'Implícita', hint: 'x^2 + y^2 = 4' },
  { id: 'conic', label: 'Cónica (matriz 3×3)', hint: '[x y 1]·M·[x y 1]ᵀ = 0' },
  { id: 'transform', label: 'Transformación (matriz 2×2)', hint: 'la cuadrícula, el cuadrado y el círculo unidad transformados' },
  { id: 'system', label: 'Sistema de ecuaciones', hint: 'filas a b c: cada una es la recta a·x + b·y = c' },
  { id: 'complex', label: 'Números complejos', hint: 'un rango con 3+2i, -i, 4… en el plano de Argand' },
  { id: 'map', label: 'Transformación del plano', hint: 'w = z², coordenadas parabólicas, polares… o una matriz: la cuadrícula transformada' },
  { id: 'points', label: 'Puntos', hint: 'un rango de dos columnas (x, y)' },
  { id: 'vectors', label: 'Vectores', hint: 'las columnas de una matriz de dos filas' },
  { id: 'sheet', label: 'De la hoja', hint: 'una celda es x y otra da y' },
  { id: 'derivInt', label: 'Cálculo · f, f′ y ∫f', hint: 'la derivada y la primitiva de f, con avisos de picos, saltos y asíntotas' },
  { id: 'secant', label: 'Cálculo · Secante y tangente', hint: 'la pendiente de la secante cuando h → 0' },
  { id: 'riemann', label: 'Cálculo · Sumas de Riemann', hint: 'rectángulos o trapecios bajo f, y su error' },
  { id: 'taylor', label: 'Cálculo · Polinomio de Taylor', hint: 'Pₙ alrededor de a, y dónde aproxima' },
  { id: 'slope', label: 'Cálculo · Campo de pendientes y Euler', hint: "y' = F(x, y): pasos de Euler y la solución" },
  { id: 'polarArea', label: 'Cálculo · Área en polares', hint: '½∫r² dθ con sectores circulares' },
  { id: 'projection', label: 'Álgebra lineal · Proyección y Gram–Schmidt', hint: 'u·v, el ángulo, la proyección de u sobre v y lo que queda perpendicular' },
  { id: 'leastSquares', label: 'Álgebra lineal · Mínimos cuadrados', hint: 'el polinomio que mejor ajusta unos puntos, y sus residuos' },
  { id: 'svd', label: 'Álgebra lineal · SVD de una matriz 2×2', hint: 'A = U·Σ·Vᵀ: girar, estirar y girar el círculo unidad' },
  { id: 'dynamics', label: 'Álgebra lineal · Aᵏx (Markov, Leslie)', hint: 'xₖ₊₁ = A·xₖ: la órbita y hacia dónde se alinea' },
  { id: 'combination', label: 'Espacios vectoriales · Combinación lineal', hint: 'w = a·u + b·v: la cuadrícula de u y v, y lo que generan' },
  { id: 'changeBasis', label: 'Espacios vectoriales · Cambio de base', hint: 'las coordenadas de un punto en la base b₁, b₂: P⁻¹·p' },
  { id: 'kernel', label: 'Espacios vectoriales · Núcleo e imagen', hint: 'qué manda A a 0 y qué alcanza: rango + nulidad = n' },
  { id: 'morph', label: 'Espacios vectoriales · De I a A', hint: 'la cuadrícula se transforma de a poco: (1 − t)·I + t·A' },
  { id: 'eigen', label: 'Espacios vectoriales · Autovectores', hint: 'x gira y A·x lo sigue: cuando son paralelos, x es autovector' },
  { id: 'gramSchmidt', label: 'Espacios vectoriales · Gram–Schmidt paso a paso', hint: 'de v₁, v₂ a una base ortonormal q₁, q₂' },
];

export const LAYER_COLORS = 8;
export const layerColor = (i: number) => `var(--series-${(i % LAYER_COLORS) + 1})`;

export const newId = () => Math.random().toString(36).slice(2, 10);

export function newLayer(kind: LayerKind, color: number, patch: Partial<Layer> = {}): Layer {
  const base: Layer = { id: newId(), kind, color };
  switch (kind) {
    case 'function': return { ...base, expr: 'x^2', ...patch };
    case 'polar': return { ...base, expr: 'cos(3θ)', from: '0', to: '2*pi', ...patch };
    case 'parametric': return { ...base, expr: 'cos(t)', expr2: 'sen(2t)', from: '0', to: '2*pi', ...patch };
    case 'implicit': return { ...base, expr: 'x^2 + y^2 = 4', ...patch };
    case 'map': {
      const p = presetOf(patch.preset) ?? presetOf('square')!;
      return { ...base, mode: p.mode, preset: p.id, expr: p.expr, expr2: p.expr2, grid: { ...p.grid }, nodes: true, ...patch };
    }
    default:
      if (isCalc(kind)) {
        const tool = CALC_TOOLS[kind];
        return { ...base, ...(tool.expr ? { expr: tool.expr } : {}), params: Object.fromEntries(tool.params.map((p) => [p.key, p.def])), ...patch };
      }
      return { ...base, ...patch };
  }
}

/** A canvas's name: its title, or "Lienzo 2" for the second one without a title. */
export const canvasTitle = (spec: CanvasSpec, index: number) => spec.title || `Lienzo ${index + 1}`;

export function newCanvas(layers: Layer[], place: CanvasPlace = 'panel'): CanvasSpec {
  return { id: newId(), axes: 'cartesian', place, layers, marks: true };
}

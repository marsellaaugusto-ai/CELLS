// A 3D view of the sheet: a surface z = f(x, y), the relief of a complex f(z), a parametric
// surface, a block of the sheet as a relief, a cloud of points with up to six variables, or 3D bars. Saved in the sheet's layout
// (like charts and canvases), so it travels with the book; where it floats is each person's own.

export type View3DKind = 'surface' | 'complex' | 'parametric' | 'table' | 'scatter' | 'bars';

/** The columns of a cloud of points: x, y, z, and color, size and time when given. */
export interface ScatterColumns {
  x?: string;
  y?: string;
  z?: string;
  color?: string;
  size?: string;
  time?: string;
}

export interface View3DSpec {
  id: string;
  kind: View3DKind;
  title?: string;
  /** Closed views stay saved; the Explorar panel opens them again. */
  closed?: boolean;
  /** surface: z(x, y) · complex: f(z) · parametric: x(u, v); may read cells (A1*x). */
  expr?: string;
  /** parametric: y(u, v) and z(u, v). */
  exprY?: string;
  exprZ?: string;
  /** The intervals of x and y (surface) or u and v (parametric), as expressions: "-pi", "2*B3". */
  x0?: string;
  x1?: string;
  y0?: string;
  y1?: string;
  /** Points per side of the grid. */
  n?: number;
  /** table and bars: a block of values; a first row and column of numbers with an empty corner are its x and y. */
  range?: string;
  /** table: a second block of the same size, to compare with the first (two temperature plates). */
  compare?: string;
  /** table with compare: both surfaces, one over the other (over), or one surface with A − B (diff). */
  compareMode?: 'over' | 'diff';
  /** scatter: one column (range) per variable. */
  cols?: ScatterColumns;
  /** scatter: the cell with the time shown (a slider plays it): points up to that time are drawn. */
  timeCell?: string;
  /** bars: colored by height (a heat map) instead of one color per row. */
  heat?: boolean;
  /** complex: the height is |f(z)| instead of ln|f(z)|. */
  modulus?: boolean;
  /** Draw x, y and z with the same scale instead of filling a cube. */
  equal?: boolean;
}

export const VIEW3D_KINDS: { id: View3DKind; label: string; hint: string }[] = [
  { id: 'surface', label: 'Superficie z = f(x, y)', hint: 'sen(x)*cos(y) · x^2 - y^2 · A1*exp(-(x^2+y^2))' },
  { id: 'complex', label: 'Relieve de f(z) compleja', hint: 'altura ln|f(z)|, color el argumento: ceros, polos, ζ(s)' },
  { id: 'parametric', label: 'Superficie paramétrica', hint: 'x(u, v), y(u, v), z(u, v): una esfera, un toro, una hélice…' },
  { id: 'table', label: 'Relieve de un bloque de la hoja', hint: 'cada celda es una altura: la placa con calor, un terreno' },
  { id: 'scatter', label: 'Nube de puntos (hasta 6 variables)', hint: 'columnas x, y, z, y si querés color, tamaño y tiempo' },
  { id: 'bars', label: 'Barras 3D', hint: 'un bloque de la hoja: una barra por celda, con mapa de calor' },
];

/** A view to start from, for each kind. */
export function starterView(kind: View3DKind, id: string, range = ''): View3DSpec {
  switch (kind) {
    case 'surface':
      return { id, kind, expr: 'sen(x)*cos(y)', x0: '-pi', x1: 'pi', y0: '-pi', y1: 'pi', n: 40 };
    case 'complex':
      // Two zeros (±1) and two poles (±i): pits and towers, with the colors turning around each.
      return { id, kind, expr: '(z^2 - 1)/(z^2 + 1)', x0: '-2', x1: '2', y0: '-2', y1: '2', n: 80 };
    case 'parametric':
      // A torus.
      return { id, kind, expr: '(2+0.7*cos(v))*cos(u)', exprY: '(2+0.7*cos(v))*sen(u)', exprZ: '0.7*sen(v)', x0: '0', x1: '2*pi', y0: '0', y1: '2*pi', n: 48, equal: true };
    case 'table':
      return { id, kind, range };
    case 'bars':
      return { id, kind, range, heat: true };
    case 'scatter':
      return { id, kind, cols: {} };
  }
}

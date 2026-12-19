// Arrow colors in the Ecuación diagram, and the line types that can stand in for them when the
// diagram is printed in black and white. Each formula that feeds others gets the next color.

export const PRODUCER_COLORS = [
  { light: '#246bce', dark: '#75a7ff', name: 'Azul' },
  { light: '#b45b1b', dark: '#ffad66', name: 'Naranja' },
  { light: '#147a68', dark: '#5ed5bd', name: 'Verde agua' },
  { light: '#a23b78', dark: '#f08bc2', name: 'Magenta' },
  { light: '#6f5cbd', dark: '#b9a8ff', name: 'Violeta' },
  { light: '#8a6d00', dark: '#e3c35a', name: 'Ocre' },
  { light: '#2f7d32', dark: '#86d38a', name: 'Verde' },
  { light: '#b3262e', dark: '#ff8a8f', name: 'Rojo' },
];

/**
 * The colors of the equation diagram, as motor-esquemas draws them (--me-p0…7): no red and no
 * blue, which mean tension and compression in structural sheets.
 */
export const DIAGRAM_COLORS = [
  { light: '#1b8a5a', dark: '#5fd39a', name: 'Verde' },
  { light: '#b8650a', dark: '#f0a050', name: 'Naranja' },
  { light: '#7b4fc9', dark: '#b89bff', name: 'Violeta' },
  { light: '#0f7f86', dark: '#5cc9cf', name: 'Verde agua' },
  { light: '#8a7400', dark: '#d9c04f', name: 'Ocre' },
  { light: '#b23a8f', dark: '#ef86cf', name: 'Magenta' },
  { light: '#7a5230', dark: '#c9a27e', name: 'Marrón' },
  { light: '#4f7f1d', dark: '#a6d46a', name: 'Oliva' },
];

export interface LineStyle {
  id: string;
  label: string;
  /** SVG stroke-dasharray; empty = solid. */
  dash: string;
}

export const LINE_STYLES: LineStyle[] = [
  { id: 'solid', label: 'Continua', dash: '' },
  { id: 'dash', label: 'Guiones', dash: '7 4' },
  { id: 'dot', label: 'Puntos', dash: '1.4 3.2' },
  { id: 'dashdot', label: 'Guion y punto', dash: '8 3.5 1.4 3.5' },
  { id: 'long', label: 'Guiones largos', dash: '14 5' },
  { id: 'dashdotdot', label: 'Guion y dos puntos', dash: '8 3 1.4 3 1.4 3' },
  { id: 'short', label: 'Guiones cortos', dash: '3.5 3' },
  { id: 'longdot', label: 'Guion largo y punto', dash: '14 4 1.4 4' },
];

export interface LineOptions {
  /** Draw each color's arrows with its own line type. */
  on: boolean;
  /** Line type id for each color, by its index (DIAGRAM_COLORS in the diagram, PRODUCER_COLORS in Programas). */
  byColor: string[];
}

export const DEFAULT_LINES: LineOptions = { on: false, byColor: LINE_STYLES.map((s) => s.id) };

/** The dash pattern for each wire color of Programas (keyed by the color's light hex). */
export function edgeDashes(opts: LineOptions): Record<string, string> {
  if (!opts.on) return {};
  return Object.fromEntries(
    PRODUCER_COLORS.map((c, i) => [c.light, LINE_STYLES.find((s) => s.id === opts.byColor[i])?.dash ?? LINE_STYLES[i % LINE_STYLES.length].dash]),
  );
}

/** The dash pattern of each diagram color, by its index (empty: solid, or all solid when off). */
export function diagramDashes(opts: LineOptions): string[] {
  return DIAGRAM_COLORS.map((_, i) => (opts.on ? LINE_STYLES.find((s) => s.id === opts.byColor[i])?.dash ?? LINE_STYLES[i % LINE_STYLES.length].dash : ''));
}

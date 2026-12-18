// Where the equation diagram comes from, shown in the Ecuación panel. The notice is the real
// license text (imported as text, so it travels in the built page: the minifier drops comments).
import wigglystuff from './LICENSE-wigglystuff?raw';

export const DIAGRAM_CREDITS = {
  engine: 'El esquema lo dibuja motor-esquemas, un motor propio (tarjetas, cables, datos que se arrastran).',
  layout: 'El orden de las filas del esquema está adaptado de FormulaDAG, de wigglystuff (github.com/koaning/wigglystuff), con licencia MIT:',
  notice: wigglystuff.trim(),
};

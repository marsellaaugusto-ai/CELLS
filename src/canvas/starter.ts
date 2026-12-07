import type { Rect } from '../model/address';
import { rectLabel, toKey } from '../model/address';
import type { Value } from '../model/types';
import { newCanvas, newLayer, type CanvasSpec, type CanvasPlace } from './types';
import { parseComplex } from '../engine/complex';

/**
 * A first canvas for what is selected: a 3×3 matrix gives its conic, a 2×2 one the map it
 * makes, rows of three numbers a system of lines, a matrix of two rows its column vectors,
 * two columns of numbers their points, complex numbers (3+2i) the Argand plane, anything else y = x².
 */
export function starterCanvas(values: Record<string, Value>, rect: Rect, place: CanvasPlace = 'float'): CanvasSpec {
  const rows = rect.r1 - rect.r0 + 1, cols = rect.c1 - rect.c0 + 1;
  let numbers = true;
  for (let r = rect.r0; r <= rect.r1 && numbers; r++) for (let c = rect.c0; c <= rect.c1; c++) if (typeof values[toKey(r, c)] !== 'number') numbers = false;
  const range = rectLabel(rect);
  // Complex numbers written as text (3+2i): the Argand plane, with polar axes.
  let complex = false;
  for (let r = rect.r0; r <= rect.r1 && !complex; r++)
    for (let c = rect.c0; c <= rect.c1; c++) {
      const v = values[toKey(r, c)];
      if (typeof v === 'string' && parseComplex(v)) complex = true;
    }
  if (complex) return { ...newCanvas([newLayer('complex', 0, { range })], place), axes: 'polar', title: 'Plano de Argand' };
  const layer =
    numbers && rows === 3 && cols === 3 ? newLayer('conic', 0, { range })
    : numbers && rows === 2 && cols === 2 ? newLayer('transform', 0, { range })
    : numbers && cols === 3 && rows >= 2 ? newLayer('system', 0, { range })
    : numbers && rows === 2 && cols >= 1 && cols <= 6 ? newLayer('vectors', 0, { range })
    : numbers && cols === 2 && rows >= 2 ? newLayer('points', 0, { range })
    : newLayer('function', 0);
  return newCanvas([layer], place);
}

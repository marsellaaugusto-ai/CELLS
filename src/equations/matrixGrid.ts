// A small grid of a matrix, as HTML, for the equation diagram: the numbers when it is small, a
// heat map when it is big, with some entries marked (the entry chosen, the cells it comes from).
// Pure: a string, no DOM.

import { diagramNumber } from './numbers';

export type Mark = 'self' | 'a' | 'b';

export interface GridOptions {
  /** Marks by "i,j" (1-based). */
  marks?: Map<string, Mark>;
  /** Up to this many rows and columns the numbers are written; beyond, a heat map. */
  maxNumbers?: number;
  /** Rows and columns shown around (i, j) when the matrix is very big (a window). */
  around?: { i: number; j: number; radius: number };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** A heat color from blue (low) to red (high), as the plate's scale. */
function heat(t: number): string {
  const stops = [[44, 123, 182], [255, 255, 191], [215, 25, 28]];
  const x = Math.max(0, Math.min(1, t)) * 2;
  const k = Math.min(1, Math.floor(x));
  const f = x - k;
  const [a, b] = [stops[k], stops[k + 1]];
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * f)).join(',')})`;
}

/** The grid of a matrix (rows of numbers or nulls) as an HTML table. */
export function gridHtml(values: (number | null)[][], opts: GridOptions = {}): string {
  const rows = values.length, cols = values[0]?.length ?? 0;
  let r0 = 0, r1 = rows - 1, c0 = 0, c1 = cols - 1;
  if (opts.around) {
    const { i, j, radius } = opts.around;
    r0 = Math.max(0, i - 1 - radius); r1 = Math.min(rows - 1, i - 1 + radius);
    c0 = Math.max(0, j - 1 - radius); c1 = Math.min(cols - 1, j - 1 + radius);
  }
  const shownR = r1 - r0 + 1, shownC = c1 - c0 + 1;
  const numbers = Math.max(shownR, shownC) <= (opts.maxNumbers ?? 8);
  const flat = values.flat().filter((v): v is number => v !== null);
  const lo = Math.min(...flat), hi = Math.max(...flat);
  const cells: string[] = [];
  for (let r = r0; r <= r1; r++) {
    const tds: string[] = [];
    for (let c = c0; c <= c1; c++) {
      const v = values[r][c];
      const mark = opts.marks?.get(`${r + 1},${c + 1}`);
      const cls = `cm-g${mark ? ` cm-g-${mark}` : ''}`;
      const style = !numbers && v !== null && hi > lo ? ` style="background:${heat((v - lo) / (hi - lo))}"` : '';
      const text = numbers ? (v === null ? '' : esc(diagramNumber(v, 3))) : '';
      tds.push(`<td class="${cls}"${style} title="(${r + 1}, ${c + 1})${v === null ? '' : ` = ${esc(diagramNumber(v, 6))}`}">${text}</td>`);
    }
    cells.push(`<tr>${tds.join('')}</tr>`);
  }
  const cut = shownR < rows || shownC < cols ? `<div class="cm-g-cut">filas ${r0 + 1}–${r1 + 1}, columnas ${c0 + 1}–${c1 + 1}</div>` : '';
  return `<table class="cm-grid${numbers ? '' : ' cm-grid-heat'}"><tbody>${cells.join('')}</tbody></table>${cut}`;
}

/** «[6×6]», «vector n = 3». */
export const dims = (rows: number, cols: number) => (rows === 1 || cols === 1 ? `vector · n = ${rows * cols}` : `[${rows}×${cols}]`);

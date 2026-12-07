// Moving around the sheet as in Excel and Google Sheets, kept apart from the grid so it can be
// tested: a page at a time, the current region (Ctrl+A), and the scroll that keeps the point
// under the pointer still while zooming.

import type { Rect } from '../model/address';
import { trackAt } from './gridWindow';

export { trackAt };

/**
 * Page Down / Page Up (and Alt+Page for columns): how many tracks a screen holds, at least 1.
 * `from` and `size` are in pixels at 100 % (the scroll position and the view, divided by the zoom);
 * `stuck` is what the headers and frozen panes cover.
 */
export function tracksPerScreen(starts: number[], from: number, size: number, stuck: number): number {
  const first = trackAt(starts, from + stuck);
  const last = trackAt(starts, from + size - 1);
  // The last one counts only when it shows whole.
  const whole = starts[last + 1] <= from + size ? last : last - 1;
  return Math.max(1, whole - first + 1);
}

/**
 * The current region, as Ctrl+A first selects in Excel: the block of filled cells around (r, c),
 * grown while any cell next to its edge (diagonals too) holds something. One cell when it's alone.
 */
export function currentRegion(used: (r: number, c: number) => boolean, r: number, c: number, rows: number, cols: number): Rect {
  const g: Rect = { r0: r, c0: c, r1: r, c1: c };
  const any = (r0: number, c0: number, r1: number, c1: number) => {
    for (let i = Math.max(0, r0); i <= Math.min(rows - 1, r1); i++)
      for (let j = Math.max(0, c0); j <= Math.min(cols - 1, c1); j++) if (used(i, j)) return true;
    return false;
  };
  for (let grew = true; grew; ) {
    grew = false;
    if (g.r0 > 0 && any(g.r0 - 1, g.c0 - 1, g.r0 - 1, g.c1 + 1)) (g.r0--, (grew = true));
    if (g.r1 < rows - 1 && any(g.r1 + 1, g.c0 - 1, g.r1 + 1, g.c1 + 1)) (g.r1++, (grew = true));
    if (g.c0 > 0 && any(g.r0, g.c0 - 1, g.r1, g.c0 - 1)) (g.c0--, (grew = true));
    if (g.c1 < cols - 1 && any(g.r0, g.c1 + 1, g.r1, g.c1 + 1)) (g.c1++, (grew = true));
  }
  // An empty cell with nothing around stays one cell.
  return g;
}

/**
 * The scroll position that keeps the point under the pointer still when the zoom changes.
 * `at` is the pointer's distance from the view's edge.
 */
export function scrollForZoom(scroll: number, at: number, from: number, to: number): number {
  return Math.max(0, ((scroll + at) / from) * to - at);
}

/** The zoom at which a block of `w` × `h` pixels (at 100 %) fills a view of `vw` × `vh`. */
export function zoomToFit(w: number, h: number, vw: number, vh: number): number {
  return Math.min(vw / Math.max(1, w), vh / Math.max(1, h));
}

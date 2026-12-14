// While a drag with the mouse is going on in the sheet (choosing a block, the fill handle, moving a
// block, pointing at cells in a formula), holding the pointer near an edge of the sheet, or past
// it, scrolls that way, faster the further out it is, as in Excel. The cell under the pointer
// (kept inside the sheet) is handed back after each step so the drag goes on growing.
// Without this the sheet scrolled to show a half-hidden cell as soon as the pointer touched it,
// which made the view jump and the selection grow by itself.

const ZONE = 8; // px inside the edge where it starts, slowly; past the edge it speeds up
const MAX = 30; // px per frame at most

/** How far to scroll per frame for a pointer at `p` along an axis that shows [lo, hi]. */
export function edgeSpeed(p: number, lo: number, hi: number): number {
  const out = p < lo + ZONE ? lo + ZONE - p : p > hi - ZONE ? p - (hi - ZONE) : 0;
  if (!out) return 0;
  const v = Math.min(MAX, Math.max(2, Math.round(out / 3)));
  return p < lo + ZONE ? -v : v;
}

/**
 * Starts following the pointer; returns the function that stops. `inner()` is the part of the
 * scroller the cells use (below the column letters, right of the row numbers).
 */
export function followEdges(
  el: HTMLElement,
  inner: () => { top: number; left: number; bottom: number; right: number },
  under: (x: number, y: number) => void,
  stillPressed: () => boolean,
): () => void {
  let x = -1, y = -1, frame = 0;
  const move = (e: MouseEvent) => {
    x = e.clientX;
    y = e.clientY;
  };
  const tick = () => {
    frame = requestAnimationFrame(tick);
    if (x < 0 || !stillPressed()) return;
    const box = inner();
    const dy = edgeSpeed(y, box.top, box.bottom), dx = edgeSpeed(x, box.left, box.right);
    if (!dx && !dy) return;
    const top = el.scrollTop, left = el.scrollLeft;
    el.scrollTop += dy;
    el.scrollLeft += dx;
    if (el.scrollTop === top && el.scrollLeft === left) return;
    under(Math.min(box.right - 2, Math.max(box.left + 2, x)), Math.min(box.bottom - 2, Math.max(box.top + 2, y)));
  };
  window.addEventListener('mousemove', move);
  frame = requestAnimationFrame(tick);
  return () => {
    window.removeEventListener('mousemove', move);
    cancelAnimationFrame(frame);
  };
}

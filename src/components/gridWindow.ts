// The part of a long sheet worth drawing: only the rows in view (and a few around them) are
// rendered, while the grid keeps every row's track so the scroll bar and positions stay true.

/** Where each track starts (at 100 % zoom); the last entry is where the last one ends. */
export function offsets(n: number, size: (i: number) => number, gap: number, start: number): number[] {
  const out = new Array<number>(n + 1);
  out[0] = start;
  for (let i = 0; i < n; i++) out[i + 1] = out[i] + size(i) + gap;
  return out;
}

/** The first track that ends after `y` (binary search on the offsets). */
export function trackAt(tops: number[], y: number): number {
  let lo = 0, hi = tops.length - 2;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (tops[mid + 1] <= y) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo);
}

/**
 * The tracks between y0 and y1, widened by `extra` on each side and rounded to blocks of 16, so
 * scrolling a little doesn't redraw the sheet.
 */
export function windowOf(tops: number[], y0: number, y1: number, extra = 24): { from: number; to: number } {
  const n = tops.length - 1;
  if (n <= 0) return { from: 0, to: -1 };
  const a = trackAt(tops, y0) - extra, b = trackAt(tops, y1) + extra;
  return { from: Math.max(0, Math.floor(a / 16) * 16), to: Math.min(n - 1, Math.ceil(b / 16) * 16 + 15) };
}

/** The scroll position that brings [start, end) into view past a sticky band of `stuck` px; null if it already shows. */
export function scrollToShow(pos: number, size: number, start: number, end: number, stuck: number): number | null {
  if (start < pos + stuck) return Math.max(0, start - stuck);
  if (end > pos + size) return Math.min(start - stuck, end - size);
  return null;
}

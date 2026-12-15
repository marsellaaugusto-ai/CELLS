import { useLayoutEffect, useRef, useState, type RefObject } from 'react';

// The formatting bar stays on one line, as in Google Sheets: the groups of tools that don't fit
// go, from the end, behind a «⋯» button at its right. Each group's width is measured while it is
// on the bar and remembered, so it can come back as soon as there is room again.

/** Room kept at the bar's right for «⋯» and the × that hides the bar. */
const RESERVE = { more: 40, hide: 40 };

/** How many groups fit in `width`, given each one's width (the rest go behind «⋯»). */
export function groupsThatFit(widths: number[], width: number): number {
  const total = widths.reduce((a, b) => a + b, 0);
  if (total + RESERVE.hide <= width) return widths.length;
  let used = RESERVE.more + RESERVE.hide, n = 0;
  while (n < widths.length && used + widths[n] <= width) used += widths[n++];
  return Math.max(1, n);
}

/**
 * Watches the bar and returns how many of its `count` groups show on it. The groups on the bar
 * carry `data-tool-group={index}` so they can be measured.
 */
export function useToolOverflow(bar: RefObject<HTMLElement>, count: number): number {
  const widths = useRef<number[]>([]);
  const [shown, setShown] = useState(count);
  const measure = useRef(() => {});
  measure.current = () => {
    const el = bar.current;
    if (!el) return;
    el.querySelectorAll<HTMLElement>(':scope > [data-tool-group]').forEach((g) => {
      const i = Number(g.dataset.toolGroup);
      const gap = parseFloat(getComputedStyle(g).marginRight) || 0;
      widths.current[i] = g.offsetWidth + gap + 4;
    });
    const all = Array.from({ length: count }, (_, i) => widths.current[i] ?? 120);
    const pad = parseFloat(getComputedStyle(el).paddingLeft) + parseFloat(getComputedStyle(el).paddingRight);
    setShown(groupsThatFit(all, el.clientWidth - pad));
  };
  // When the bar or a group on it changes size (a longer font name), not on every render: the
  // toolbar renders with each selection, and measuring there would force a layout every time.
  useLayoutEffect(() => {
    const el = bar.current;
    if (!el) return;
    measure.current();
    const ro = new ResizeObserver(() => measure.current());
    ro.observe(el);
    el.querySelectorAll<HTMLElement>(':scope > [data-tool-group]').forEach((g) => ro.observe(g));
    return () => ro.disconnect();
  }, [bar, shown, count]);
  return shown;
}

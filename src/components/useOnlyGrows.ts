import { useEffect, useRef, useState } from 'react';

/**
 * A bar above or below the sheet whose content changes with the selected cell (the notation, the
 * context analysis) only grows while it is open: going to a cell with less to show must not make
 * the sheet jump (under the pointer, in the middle of a selection). Put `ref` on the bar and
 * `style` on it too; a new width (the window, a panel) starts over, so it can fit the new room.
 */
export function useOnlyGrows<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [tallest, setTallest] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let width = el.offsetWidth;
    const ro = new ResizeObserver(() => {
      if (el.offsetWidth !== width) {
        width = el.offsetWidth;
        setTallest(0);
        return;
      }
      setTallest((t) => Math.max(t, el.offsetHeight));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, style: tallest ? { minHeight: tallest, boxSizing: 'border-box' as const } : undefined };
}

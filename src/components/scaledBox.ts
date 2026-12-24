import { useEffect, useState, type CSSProperties, type RefObject } from 'react';

// A diagram drawn at 100 % and shown scaled. A CSS transform doesn't change the layout box, so
// the box around it takes the scaled size by hand: then the display that holds it scrolls to
// every edge, in both directions, at any zoom.

/** The styles of the outer box (it clips and takes the scaled size) and of the scaled drawing. */
export function scaledStyles(w: number, h: number, zoom: number): { outer: CSSProperties; inner: CSSProperties } {
  const inner: CSSProperties = zoom === 1 ? {} : { transform: `scale(${zoom})`, transformOrigin: '0 0' };
  // Before the first measure the drawing keeps its own size (nothing is hidden).
  if (!(w > 0) || !(h > 0)) return { outer: {}, inner };
  return { outer: { width: Math.ceil(w * zoom), height: Math.ceil(h * zoom) }, inner };
}

/** Measures the drawing in `slot` (unscaled) and gives the two boxes' styles for `zoom`. */
export function useScaledBox(slot: RefObject<HTMLElement | null>, zoom: number, watch?: unknown) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = slot.current;
    if (!el) return;
    const read = () => setSize((s) => (s.w === el.offsetWidth && s.h === el.offsetHeight ? s : { w: el.offsetWidth, h: el.offsetHeight }));
    const ro = new ResizeObserver(read);
    ro.observe(el);
    read();
    return () => ro.disconnect();
  }, [slot, watch]);
  return scaledStyles(size.w, size.h, zoom);
}

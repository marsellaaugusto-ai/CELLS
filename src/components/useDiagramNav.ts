import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { clampZoom } from './Zoom';
import { css } from '../uiScale';

// Moving around the Ecuación diagram with the mouse, as in a map:
//   • Ctrl (⌘) + wheel zooms where the pointer is: the formula under it stays under it;
//   • dragging the empty background moves the view (the cards and chips keep their clicks);
//   • a double click on the empty background goes back to 100 %.
// The wheel alone scrolls, as everywhere else. Pinching on a touch screen is usePinchZoom's.

/** What a drag must not start on: the diagram's cards, chips, charts and anything clickable. */
const KEEP = 'button, a, input, select, textarea, [role="button"], .formula-dag__card, .formula-dag__chip, .formula-dag__note, .formula-dag__legend, .formula-dag__editor';

/**
 * The new scroll offset that keeps a point of the diagram still on the screen: `at` is the
 * pointer's distance from the scroller's edge and `off` where the diagram starts in the scroller.
 */
export function anchoredScroll(scroll: number, at: number, from: number, to: number, off = 0): number {
  const point = scroll + at - off;
  return Math.max(0, (point / from) * to + off - at);
}

/** One wheel notch's zoom step: gentle and the same for mice and touchpads. */
export function wheelZoom(z: number, deltaY: number, min: number, max: number): number {
  return clampZoom(z * Math.exp(-Math.max(-50, Math.min(50, deltaY)) * 0.0035), min, max);
}

export function useDiagramNav(box: RefObject<HTMLElement>, zoom: number, setZoom: ((z: number) => void) | undefined, min: number, max: number, watch?: unknown) {
  const current = useRef(zoom);
  current.current = zoom;
  /** Where the pointer was (from the scroller's top-left) when the zoom changed. */
  const pending = useRef<{ x: number; y: number; from: number; offX: number; offY: number } | null>(null);
  const scrollerOf = (el: HTMLElement) => (el.closest('.display') as HTMLElement | null) ?? el;

  useLayoutEffect(() => {
    const el = box.current, p = pending.current;
    pending.current = null;
    if (!el || !p || p.from === zoom) return;
    const sc = scrollerOf(el);
    sc.scrollTop = anchoredScroll(sc.scrollTop, p.y, p.from, zoom, p.offY);
    sc.scrollLeft = anchoredScroll(sc.scrollLeft, p.x, p.from, zoom, p.offX);
  }, [zoom, box]);

  useEffect(() => {
    const el = box.current;
    if (!el || !setZoom) return;
    el.classList.add('dag-pannable');
    /** The pointer, from the scroller's edge, and where the diagram starts inside the scroller. */
    const where = (cx: number, cy: number) => {
      const sc = scrollerOf(el), s = sc.getBoundingClientRect(), b = el.getBoundingClientRect();
      return { x: css(cx - s.left), y: css(cy - s.top), offX: css(b.left - s.left) + sc.scrollLeft, offY: css(b.top - s.top) + sc.scrollTop };
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const next = wheelZoom(current.current, e.deltaY, min, max);
      if (next === current.current) return;
      pending.current = { ...where(e.clientX, e.clientY), from: current.current };
      setZoom(next);
    };
    let drag: { x: number; y: number; left: number; top: number; id: number; moved: boolean } | null = null;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 || e.pointerType === 'touch' || (e.target as Element).closest(KEEP)) return;
      const sc = scrollerOf(el);
      drag = { x: e.clientX, y: e.clientY, left: sc.scrollLeft, top: sc.scrollTop, id: e.pointerId, moved: false };
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 4) return;
      if (!drag.moved) {
        drag.moved = true;
        el.classList.add('dag-panning');
        el.setPointerCapture?.(e.pointerId);
      }
      const sc = scrollerOf(el);
      sc.scrollLeft = drag.left - css(dx);
      sc.scrollTop = drag.top - css(dy);
      e.preventDefault();
    };
    const onUp = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (drag.moved) el.releasePointerCapture?.(e.pointerId);
      drag = null;
      el.classList.remove('dag-panning');
    };
    const onDouble = (e: MouseEvent) => {
      if ((e.target as Element).closest(KEEP) || current.current === 1) return;
      pending.current = { ...where(e.clientX, e.clientY), from: current.current };
      setZoom(1);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('dblclick', onDouble);
    return () => {
      el.classList.remove('dag-pannable', 'dag-panning');
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('dblclick', onDouble);
    };
    // `watch`: the box appears only once there is a diagram.
  }, [box, setZoom, min, max, watch]); // eslint-disable-line react-hooks/exhaustive-deps
}

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { css } from '../../uiScale';

// A canvas floating over the sheet, like a chart in Excel: moved by its title bar, resized from
// its corner. Where it sits is each person's own and is remembered in this browser.

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const key = (id: string) => `cells:canvasFloat:${id}`;

function read(id: string, index: number): Rect {
  try {
    const r = JSON.parse(localStorage.getItem(key(id)) ?? 'null');
    if (r && [r.x, r.y, r.w, r.h].every(Number.isFinite)) return r;
  } catch {
    /* fall through */
  }
  return { x: 60 + index * 28, y: 40 + index * 28, w: 520, h: 380 };
}

function write(id: string, r: Rect) {
  try {
    localStorage.setItem(key(id), JSON.stringify(r));
  } catch {
    /* not remembered */
  }
}

export function FloatingCanvas({ id, index, right, children }: { id: string; index: number; /** The first time, at the right of the sheet (where it hides less of the data). */ right?: boolean; children(grab: (e: ReactPointerEvent) => void, grow: (w: number, h: number) => void): ReactNode }) {
  const [rect, setRect] = useState(() => read(id, index));
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(key(id)) !== null;
    } catch {
      /* not remembered */
    }
    const W = el.current?.parentElement?.clientWidth;
    if (right && !saved && W) setRect((r) => ({ ...r, x: Math.max(0, W - r.w - 16 - index * 28) }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const rectRef = useRef(rect);
  rectRef.current = rect;

  // Keep it inside the sheet's area when that shrinks.
  const clamp = (r: Rect): Rect => {
    const host = el.current?.parentElement;
    if (!host) return r;
    const W = host.clientWidth, H = host.clientHeight;
    return { ...r, x: Math.max(0, Math.min(r.x, W - 120)), y: Math.max(0, Math.min(r.y, H - 40)) };
  };

  // The size changes with the browser's resize corner; remember it.
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    let t = 0;
    const ro = new ResizeObserver(() => {
      const w = node.offsetWidth, h = node.offsetHeight;
      if (Math.abs(w - rectRef.current.w) < 1 && Math.abs(h - rectRef.current.h) < 1) return;
      window.clearTimeout(t);
      t = window.setTimeout(() => {
        const next = { ...rectRef.current, w, h };
        setRect(next);
        write(id, next);
      }, 200);
    });
    ro.observe(node);
    return () => ro.disconnect();
  }, [id]);

  const grab = (e: ReactPointerEvent) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest('input, button')) return;
    e.preventDefault();
    const start = { x: e.clientX, y: e.clientY, r: rectRef.current };
    const head = e.currentTarget as HTMLElement;
    head.setPointerCapture(e.pointerId);
    document.body.classList.add('moving');
    const move = (ev: PointerEvent) => setRect(clamp({ ...start.r, x: start.r.x + css(ev.clientX - start.x), y: start.r.y + css(ev.clientY - start.y) }));
    const up = () => {
      head.removeEventListener('pointermove', move);
      head.removeEventListener('pointerup', up);
      head.removeEventListener('pointercancel', up);
      document.body.classList.remove('moving');
      write(id, rectRef.current);
    };
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', up);
    head.addEventListener('pointercancel', up);
  };

  /** Makes room (for the layers beside the drawing), as far as the sheet's area allows. */
  const grow = (w: number, h: number) => {
    const host = el.current?.parentElement;
    const W = host?.clientWidth ?? w, H = host?.clientHeight ?? h;
    const r = rectRef.current;
    const nw = Math.min(Math.max(r.w, w), W - 8), nh = Math.min(Math.max(r.h, h), H - 8);
    if (nw <= r.w && nh <= r.h) return;
    const next = { w: nw, h: nh, x: Math.max(0, Math.min(r.x, W - nw - 4)), y: Math.max(0, Math.min(r.y, H - nh - 4)) };
    setRect(next);
    write(id, next);
  };

  return (
    <div ref={el} className="cv-float" style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}>
      {children(grab, grow)}
    </div>
  );
}

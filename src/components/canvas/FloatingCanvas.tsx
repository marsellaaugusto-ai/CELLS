import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { css } from '../../uiScale';
import { returnKeysOnClick } from '../Notices';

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

/**
 * The first place for a window: where it covers the least of the data in view (none, if it can),
 * so it doesn't hide the title and the numbers it explains. It tries its own size and two smaller
 * ones, prefers the right and the top, and returns null when the sheet's area is too small.
 */
export function freeSpot(host: HTMLElement, r: Rect, index: number, self?: HTMLElement | null): Rect | null {
  const box = host.getBoundingClientRect();
  const zoom = box.width / (host.clientWidth || box.width) || 1;
  // Only the part of the sheet's area in view counts: a box around it may clip it.
  const seen = visibleBox(host);
  const W = Math.max(0, (seen.right - box.left) / zoom), H = Math.max(0, (seen.bottom - box.top) / zoom);
  const taken: Rect[] = [];
  host.querySelectorAll<HTMLElement>('[role="gridcell"], [role="columnheader"], [role="rowheader"]').forEach((c) => {
    if (c.getAttribute('role') === 'gridcell' && !c.textContent?.trim()) return;
    const b = c.getBoundingClientRect();
    if (b.bottom < box.top || b.top > box.bottom || b.right < box.left || b.left > box.right) return;
    taken.push({ x: (b.left - box.left) / zoom, y: (b.top - box.top) / zoom, w: b.width / zoom, h: b.height / zoom });
  });
  // Another window already floating there: never on top of it (counted as if it hid much data).
  host.querySelectorAll<HTMLElement>('.cv-float').forEach((f) => {
    if (f === self) return;
    const b = f.getBoundingClientRect();
    const t = { x: (b.left - box.left) / zoom, y: (b.top - box.top) / zoom, w: b.width / zoom, h: b.height / zoom };
    for (let k = 0; k < 4; k++) taken.push(t);
  });
  return bestSpot(taken, W, H, r, index);
}

/** The part of an element in view: its box cut by every box around it that clips, and the window. */
function visibleBox(el: HTMLElement): { right: number; bottom: number } {
  const win = el.ownerDocument.defaultView ?? window;
  const b = el.getBoundingClientRect();
  let right = Math.min(b.right, win.innerWidth), bottom = Math.min(b.bottom, win.innerHeight);
  for (let p = el.parentElement; p; p = p.parentElement) {
    const st = win.getComputedStyle(p);
    if (st.overflowX === 'visible' && st.overflowY === 'visible') continue;
    const r = p.getBoundingClientRect();
    right = Math.min(right, r.right);
    bottom = Math.min(bottom, r.bottom);
  }
  return { right, bottom };
}

/** The place (of a few sizes) that covers the least of `taken` inside W×H: see freeSpot. */
export function bestSpot(taken: Rect[], W: number, H: number, r: Rect, index: number): Rect | null {
  const sizes = [
    { w: r.w, h: r.h },
    { w: Math.min(r.w, 420), h: Math.min(r.h, 300) },
    { w: 340, h: 250 },
  ];
  const STEP = 16, M = 8, shift = index * 28;
  let best = null as { rect: Rect; cost: number } | null;
  for (const s of sizes) {
    if (s.w + 2 * M > W || s.h + 2 * M > H) continue;
    const area = s.w * s.h;
    for (let y = M + shift; y + s.h + M <= H; y += STEP)
      for (let x = W - s.w - M - shift; x >= M; x -= STEP) {
        let cover = 0;
        for (const t of taken) {
          const ox = Math.min(x + s.w, t.x + t.w) - Math.max(x, t.x), oy = Math.min(y + s.h, t.y + t.h) - Math.max(y, t.y);
          if (ox > 0 && oy > 0) cover += ox * oy;
        }
        // What it hides first, then a smaller window costs a little, then right and top are better.
        const cost = cover / area + (1 - area / (r.w * r.h)) * 0.15 + ((W - x - s.w) / W) * 0.01 + (y / H) * 0.01;
        if (!best || cost < best.cost) best = { rect: { x, y, w: s.w, h: s.h }, cost };
      }
    if (best && best.cost < 0.02) break;
  }
  return best?.rect ?? null;
}

export function FloatingCanvas({ id, index, right, children }: { id: string; index: number; /** The first time, at the right of the sheet (where it hides less of the data). */ right?: boolean; children(grab: (e: ReactPointerEvent) => void, grow: (w: number, h: number) => void): ReactNode }) {
  const [rect, setRect] = useState(() => read(id, index));
  const el = useRef<HTMLDivElement>(null);
  /** Placed by the app (not yet moved or resized by hand): it finds its place again while the sheet settles. */
  const auto = useRef(false);
  useLayoutEffect(() => {
    let saved = false;
    try {
      saved = localStorage.getItem(key(id)) !== null;
    } catch {
      /* not remembered */
    }
    const host = el.current?.parentElement;
    if (saved || !host) return;
    auto.current = true;
    const place = () => {
      if (!auto.current) return;
      const spot = freeSpot(host, read(id, index), index, el.current);
      if (spot) setRect(spot);
      else if (right) setRect((r) => ({ ...r, x: Math.max(0, host.clientWidth - r.w - 16 - index * 28) }));
    };
    place();
    // An example opens its panels and draws its data right after: look again a few times.
    const timers = [120, 450, 1200].map((ms) => window.setTimeout(place, ms));
    window.addEventListener('resize', place);
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('resize', place);
    };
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
        auto.current = false;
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
      auto.current = false;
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
    auto.current = false;
    write(id, next);
  };

  return (
    <div ref={el} className="cv-float" onClick={returnKeysOnClick} style={{ left: rect.x, top: rect.y, width: rect.w, height: rect.h }}>
      {children(grab, grow)}
    </div>
  );
}

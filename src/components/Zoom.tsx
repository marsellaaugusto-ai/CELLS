import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { scrollForZoom } from './gridNav';
import { css } from '../uiScale';

// Zoom for the sheet and the equation diagram, as in Excel and Google Sheets: − / + buttons, the
// percentage (it opens the usual sizes, a size of your own and "fit"), Ctrl + wheel (or a trackpad
// pinch) around the pointer, and a two-finger pinch on touch screens.

const STEPS = [0.1, 0.15, 0.2, 0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 3.5, 4];
/** The sizes the percentage offers (those within the view's limits). */
const PRESETS = [0.25, 0.5, 0.75, 0.9, 1, 1.25, 1.5, 2, 3, 4];

export const clampZoom = (z: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, z)) * 100) / 100;

export function stepZoom(z: number, dir: 1 | -1, min: number, max: number): number {
  const next = dir > 0 ? STEPS.find((s) => s > z + 0.001) : [...STEPS].reverse().find((s) => s < z - 0.001);
  return clampZoom(next ?? z, min, max);
}

export function ZoomControl({ value, onChange, min = 0.5, max = 2, onFit, fitLabel = 'Ajustar al ancho disponible', fitInMenu = false, label }: {
  value: number;
  onChange(z: number): void;
  min?: number;
  max?: number;
  /** Fit to the view (the available width, or the selection), when the view can work it out. */
  onFit?(): void;
  fitLabel?: string;
  /** Fit shows only in the percentage's menu, not as a button of its own. */
  fitInMenu?: boolean;
  label: string;
}) {
  const [menu, setMenu] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  // Escape closes the menu wherever the focus is (it stays on the percentage when opened with the mouse).
  useEffect(() => {
    const win = box.current?.ownerDocument.defaultView;
    if (!menu || !win) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setMenu(false);
    win.addEventListener('keydown', key);
    return () => win.removeEventListener('keydown', key);
  }, [menu]);
  const pct = Math.round(value * 100);
  const pick = (z: number) => {
    setMenu(false);
    onChange(clampZoom(z, min, max));
  };
  return (
    <span ref={box} className="zoom" role="group" aria-label={`Zoom ${label}`}>
      <button type="button" aria-label="Alejar" title="Alejar (Ctrl + rueda hacia abajo, o Ctrl + Alt + −)" disabled={value <= min} onClick={() => onChange(stepZoom(value, -1, min, max))}>
        −
      </button>
      <button type="button" className="zoom-pct" title="Elegir el zoom" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)}>
        {pct} %
      </button>
      <button type="button" aria-label="Acercar" title="Acercar (Ctrl + rueda hacia arriba, o Ctrl + Alt + +)" disabled={value >= max} onClick={() => onChange(stepZoom(value, 1, min, max))}>
        +
      </button>
      {onFit && !fitInMenu && (
        <button type="button" className="zoom-fit" title={fitLabel} onClick={onFit}>
          Ajustar
        </button>
      )}
      {menu && (
        <>
          <span className="zoom-back" onMouseDown={() => setMenu(false)} />
          <span className="zoom-menu" role="menu" aria-label={`Zoom ${label}`} onKeyDown={(e) => e.key === 'Escape' && setMenu(false)}>
            {PRESETS.filter((z) => z >= min - 1e-9 && z <= max + 1e-9).map((z) => (
              <button key={z} type="button" role="menuitemradio" aria-checked={Math.round(z * 100) === pct} onClick={() => pick(z)}>
                {Math.round(z * 100)} %
              </button>
            ))}
            {onFit && (
              <button
                type="button"
                role="menuitem"
                className="zoom-menu-fit"
                onClick={() => {
                  setMenu(false);
                  onFit();
                }}
              >
                {fitLabel}
              </button>
            )}
            <label className="zoom-menu-own">
              Otro
              <input
                type="number"
                min={Math.round(min * 100)}
                max={Math.round(max * 100)}
                defaultValue={pct}
                aria-label={`Zoom en %, entre ${Math.round(min * 100)} y ${Math.round(max * 100)}`}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  const n = Number(e.currentTarget.value);
                  if (Number.isFinite(n) && n > 0) pick(n / 100);
                }}
              />
              %
            </label>
          </span>
        </>
      )}
    </span>
  );
}

/**
 * Ctrl + wheel and two-finger pinch over an element change the zoom instead of the page's. With
 * `anchor` (the element scrolls its own zoomed content), the point under the pointer stays put,
 * and the top-left corner for any other change of zoom; with 'center', the middle of the view
 * (a drawing that is looked at around its middle, not read from its corner as a sheet is).
 */
export function usePinchZoom(ref: RefObject<HTMLElement | null>, zoom: number, setZoom: (z: number) => void, min: number, max: number, anchor: boolean | 'center' = false, watch?: unknown, wheel = true) {
  const current = useRef(zoom);
  current.current = zoom;
  // Where the pointer was when the zoom changed: the next render scrolls to keep it still.
  const pending = useRef<{ x: number; y: number } | null>(null);
  const set = useRef<(z: number, x?: number, y?: number) => void>(() => {});
  set.current = (z: number, x?: number, y?: number) => {
    if (x !== undefined && y !== undefined) pending.current = { x, y };
    setZoom(z);
  };
  // Before React shows a new zoom, the scroll position is still the old zoom's: it is scaled so
  // the point under the pointer (or the view's top-left corner, for the buttons and the menu)
  // stays where it was.
  const shown = useRef(zoom);
  useLayoutEffect(() => {
    const el = ref.current, p = pending.current, from = shown.current;
    pending.current = null;
    shown.current = zoom;
    if (!el || !anchor || from === zoom) return;
    const mid = anchor === 'center';
    el.scrollLeft = scrollForZoom(el.scrollLeft, p?.x ?? (mid ? el.clientWidth / 2 : 0), from, zoom);
    el.scrollTop = scrollForZoom(el.scrollTop, p?.y ?? (mid ? el.clientHeight / 2 : 0), from, zoom);
  }, [zoom, ref]);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!wheel || (!e.ctrlKey && !e.metaKey)) return;
      e.preventDefault();
      const next = clampZoom(current.current * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), min, max);
      const box = el.getBoundingClientRect();
      if (next === current.current) return;
      // Several notches can come before the next render: each one goes on from the last.
      current.current = next;
      set.current(next, css(e.clientX - box.left), css(e.clientY - box.top));
    };
    let pinch: { d: number; z: number } | null = null;
    const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) pinch = { d: dist(e.touches), z: current.current };
    };
    const onMove = (e: TouchEvent) => {
      if (!pinch || e.touches.length !== 2) return;
      e.preventDefault();
      const next = clampZoom((pinch.z * dist(e.touches)) / pinch.d, min, max);
      const box = el.getBoundingClientRect();
      const mid = (i: 'clientX' | 'clientY') => (e.touches[0][i] + e.touches[1][i]) / 2;
      if (next !== current.current) set.current(next, css(mid('clientX') - box.left), css(mid('clientY') - box.top));
    };
    const onEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinch = null;
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
    };
  // `watch`: what makes the element appear (it may not be there on the first render).
  }, [ref, min, max, watch, wheel]);
}

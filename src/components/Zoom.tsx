import { useEffect, useRef, type RefObject } from 'react';

// Zoom for the sheet and the equation diagram: − / + buttons with the percentage (click it to go
// back to 100 %), Ctrl + wheel (or a trackpad pinch), and a two-finger pinch on touch screens.

const STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];

export const clampZoom = (z: number, min: number, max: number) => Math.round(Math.min(max, Math.max(min, z)) * 100) / 100;

export function stepZoom(z: number, dir: 1 | -1, min: number, max: number): number {
  const next = dir > 0 ? STEPS.find((s) => s > z + 0.001) : [...STEPS].reverse().find((s) => s < z - 0.001);
  return clampZoom(next ?? z, min, max);
}

export function ZoomControl({ value, onChange, min = 0.5, max = 2, onFit, label }: {
  value: number;
  onChange(z: number): void;
  min?: number;
  max?: number;
  /** Fit to the available width, when the view can work it out. */
  onFit?(): void;
  label: string;
}) {
  return (
    <span className="zoom" role="group" aria-label={`Zoom ${label}`}>
      <button type="button" aria-label="Alejar" title="Alejar (Ctrl + rueda hacia abajo)" disabled={value <= min} onClick={() => onChange(stepZoom(value, -1, min, max))}>
        −
      </button>
      <button type="button" className="zoom-pct" title="Volver al 100 %" onClick={() => onChange(1)}>
        {Math.round(value * 100)} %
      </button>
      <button type="button" aria-label="Acercar" title="Acercar (Ctrl + rueda hacia arriba)" disabled={value >= max} onClick={() => onChange(stepZoom(value, 1, min, max))}>
        +
      </button>
      {onFit && (
        <button type="button" className="zoom-fit" title="Ajustar al ancho disponible" onClick={onFit}>
          Ajustar
        </button>
      )}
    </span>
  );
}

/** Ctrl + wheel and two-finger pinch over an element change the zoom instead of the page's. */
export function usePinchZoom(ref: RefObject<HTMLElement | null>, zoom: number, setZoom: (z: number) => void, min: number, max: number) {
  const current = useRef(zoom);
  current.current = zoom;
  const set = useRef(setZoom);
  set.current = setZoom;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const next = clampZoom(current.current * Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) * 0.004), min, max);
      if (next !== current.current) set.current(next);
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
      if (next !== current.current) set.current(next);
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
  }, [ref, min, max]);
}

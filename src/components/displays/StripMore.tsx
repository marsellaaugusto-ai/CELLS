import { useEffect, useRef, useState, type ReactNode } from 'react';

/**
 * True while the element is narrower than `px`, watched as it is resized in its own window (it
 * may be in a window apart). Returns the ref to put on the element.
 */
export function useNarrow(px: number): [boolean, (el: HTMLElement | null) => void] {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const RO = el?.ownerDocument.defaultView?.ResizeObserver;
    if (!el || !RO) return;
    const ro = new RO(([entry]) => setNarrow(entry.contentRect.width < px));
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, px]);
  return [narrow, setEl];
}

/**
 * The buttons of a panel's strip: in a row while they fit, and behind a "⋯" button when the panel
 * is narrow (beside the sheet, or a small window), so the strip keeps to one line.
 */
export function StripMore({ narrow, label, children, button }: { narrow: boolean; label: string; children: ReactNode; /** the trigger's text (default ⋯) */ button?: string }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!narrow) setOpen(false);
  }, [narrow]);
  useEffect(() => {
    const el = box.current;
    const win = el?.ownerDocument.defaultView;
    if (!open || !el || !win) return;
    const down = (e: Event) => !el.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    win.addEventListener('pointerdown', down, true);
    win.addEventListener('keydown', key);
    return () => {
      win.removeEventListener('pointerdown', down, true);
      win.removeEventListener('keydown', key);
    };
  }, [open]);
  if (!narrow) return <>{children}</>;
  return (
    <span ref={box} className="strip-more">
      <button
        type="button"
        className="pill"
        aria-expanded={open}
        aria-haspopup="true"
        aria-label={button ? undefined : `Más opciones ${label}`}
        title={button ? undefined : 'Más opciones'}
        onClick={() => setOpen(!open)}
      >
        {button ? `${button} ▾` : '⋯'}
      </button>
      {open && (
        <span className="strip-more-menu" role="group" aria-label={`Opciones ${label}`}>
          {children}
        </span>
      )}
    </span>
  );
}

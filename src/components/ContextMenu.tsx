import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useHostDoc } from './displays/hostDoc';
import { useRestoreFocus } from './useRestoreFocus';

/** A small menu at the pointer; closes on a click outside, Escape, or after a choice. */
export function ContextMenu({ x, y, onClose, children, alignRight }: {
  x: number;
  y: number;
  onClose(): void;
  children: ReactNode;
  /** x is where the menu ends (a ⋯ button at a panel's right edge: the menu opens inward). */
  alignRight?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [sub, setSub] = useState<string | null>(null);
  const [pos, setPos] = useState({ left: x, top: y, visibility: 'hidden' as 'hidden' | 'visible' });
  const doc = useHostDoc();
  useRestoreFocus(ref, doc);
  useEffect(() => {
    const el = ref.current;
    // The window the menu is in: the app's, or a panel's window apart.
    const win = doc.defaultView ?? window;
    if (el) {
      // The menu follows the app's size (CSS zoom on it): its left and top are in its own,
      // zoomed pixels, so the place on the screen is divided by the zoom.
      const z = parseFloat(win.getComputedStyle(el).zoom) || 1;
      const r = el.getBoundingClientRect();
      const w = r.width, h = r.height;
      const from = alignRight ? x - w : x;
      setPos({ left: Math.max(8, Math.min(from, win.innerWidth - w - 8)) / z, top: Math.max(8, Math.min(y, win.innerHeight - h - 8)) / z, visibility: 'visible' });
      el.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    }
    const down = (e: Event) => !el?.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    win.addEventListener('pointerdown', down, true);
    win.addEventListener('keydown', key);
    win.addEventListener('resize', onClose);
    return () => {
      win.removeEventListener('pointerdown', down, true);
      win.removeEventListener('keydown', key);
      win.removeEventListener('resize', onClose);
    };
  }, [x, y, onClose, doc, alignRight]);
  // Over everything, in screen pixels (outside the app's size, see uiScale.ts).
  return createPortal(
    <div
      ref={ref}
      className="ctx-menu"
      role="menu"
      style={pos}
      onClick={(e) => (e.target as HTMLElement).closest('button:not([data-sub])') && onClose()}
      onMouseOver={(e) => !(e.target as HTMLElement).closest('.ctx-sub') && (e.target as HTMLElement).closest('button') && setSub(null)}
    >
      <SubContext.Provider value={{ sub, setSub }}>{children}</SubContext.Provider>
    </div>,
    doc.body,
  );
}

const SubContext = createContext<{ sub: string | null; setSub(s: string | null): void }>({ sub: null, setSub: () => {} });

/**
 * A group of a menu's choices behind one line («Insertar ▸»): it opens to the side when the mouse
 * rests on it, on a click, or with → (← closes it). With a single choice there is no group: the
 * choice shows in the menu itself.
 */
export function SubMenu({ label, children }: { label: string; children: ReactNode }) {
  const { sub, setSub } = useContext(SubContext);
  const open = sub === label;
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const [left, setLeft] = useState(false);
  const items = (Array.isArray(children) ? children : [children]).flat().filter(Boolean);
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    const win = el.ownerDocument.defaultView ?? window;
    const r = el.getBoundingClientRect();
    if (r.right > win.innerWidth - 4) setLeft(true);
    const below = r.bottom - (win.innerHeight - 8);
    if (below > 0) el.style.top = `${-below}px`;
  }, [open]);
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!items.length) return null;
  if (items.length === 1) return <>{items[0]}</>;
  const show = (focus: boolean) => {
    setSub(label);
    if (focus) requestAnimationFrame(() => panel.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }));
  };
  return (
    <div
      className="ctx-sub"
      onMouseEnter={() => {
        clearTimeout(timer.current);
        timer.current = setTimeout(() => show(false), 120);
      }}
      onMouseLeave={() => clearTimeout(timer.current)}
    >
      <button
        ref={trigger}
        type="button"
        data-sub=""
        aria-haspopup="menu"
        aria-expanded={open}
        className={open ? 'on' : undefined}
        onClick={() => (open ? setSub(null) : show(false))}
        onKeyDown={(e) => {
          if (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            show(true);
          }
        }}
      >
        {label}
        <span className="ctx-sub-arrow" aria-hidden="true">▸</span>
      </button>
      {open && (
        <div
          ref={panel}
          className={`ctx-menu ctx-sub-panel${left ? ' left' : ''}`}
          role="menu"
          aria-label={label}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              setSub(null);
              trigger.current?.focus({ preventScroll: true });
            }
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}

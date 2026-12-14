import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useHostDoc } from './displays/hostDoc';
import { useRestoreFocus } from './useRestoreFocus';

/** A small menu at the pointer; closes on a click outside, Escape, or after a choice. */
export function ContextMenu({ x, y, onClose, children }: { x: number; y: number; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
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
      setPos({ left: Math.max(8, Math.min(x, win.innerWidth - w - 8)) / z, top: Math.max(8, Math.min(y, win.innerHeight - h - 8)) / z, visibility: 'visible' });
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
  }, [x, y, onClose, doc]);
  // Over everything, in screen pixels (outside the app's size, see uiScale.ts).
  return createPortal(
    <div ref={ref} className="ctx-menu" role="menu" style={pos} onClick={(e) => (e.target as HTMLElement).closest('button') && onClose()}>
      {children}
    </div>,
    doc.body,
  );
}

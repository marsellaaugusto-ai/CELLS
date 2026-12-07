import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/** A small menu at the pointer; closes on a click outside, Escape, or after a choice. */
export function ContextMenu({ x, y, onClose, children }: { x: number; y: number; onClose(): void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });
  useEffect(() => {
    const el = ref.current;
    if (el) {
      const r = el.getBoundingClientRect();
      setPos({ left: Math.max(8, Math.min(x, window.innerWidth - r.width - 8)), top: Math.max(8, Math.min(y, window.innerHeight - r.height - 8)) });
      el.querySelector<HTMLElement>('button')?.focus();
    }
    const down = (e: Event) => !el?.contains(e.target as Node) && onClose();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('keydown', key);
    window.addEventListener('resize', onClose);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('keydown', key);
      window.removeEventListener('resize', onClose);
    };
  }, [x, y, onClose]);
  // Over everything, in screen pixels (outside the app's size, see uiScale.ts).
  return createPortal(
    <div ref={ref} className="ctx-menu" role="menu" style={pos} onClick={(e) => (e.target as HTMLElement).closest('button') && onClose()}>
      {children}
    </div>,
    document.body,
  );
}

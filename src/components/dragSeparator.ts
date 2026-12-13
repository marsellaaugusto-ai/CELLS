import type { PointerEvent as ReactPointerEvent } from 'react';

/**
 * Drags a separator: calls `onMove` with the pointer position while it moves and `onEnd` when
 * it's let go. Works with a mouse, a pen or a finger, in this window or in a window of its own.
 */
export function dragSeparator(e: ReactPointerEvent, onMove: (x: number, y: number) => void, onEnd: () => void) {
  e.preventDefault();
  const el = e.currentTarget as HTMLElement;
  const body = el.ownerDocument.body;
  el.setPointerCapture(e.pointerId);
  body.classList.add('resizing');
  const move = (ev: PointerEvent) => onMove(ev.clientX, ev.clientY);
  const up = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    body.classList.remove('resizing');
    onEnd();
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

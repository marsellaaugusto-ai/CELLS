import { useEffect, type RefObject } from 'react';

/**
 * The engine's menus give the keyboard back to the card or frame they opened from; when the change
 * made there drew it again, that one is gone and the keyboard is nowhere (Ctrl+Z does nothing).
 * Then it goes to the drawing: `find` says to which part of it.
 */
export function useMenuFocus(box: RefObject<HTMLElement | null>, find: (box: HTMLElement) => HTMLElement | null = (b) => b) {
  useEffect(() => {
    const doc = box.current?.ownerDocument;
    if (!doc) return;
    const watch = new MutationObserver((list) => {
      const closed = list.some((m) => [...m.removedNodes].some((n) => (n as Element).classList?.contains('mnu')));
      if (closed && doc.activeElement === doc.body && !doc.querySelector('.mnu') && box.current) find(box.current)?.focus({ preventScroll: true });
    });
    watch.observe(doc.body, { childList: true });
    return () => watch.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

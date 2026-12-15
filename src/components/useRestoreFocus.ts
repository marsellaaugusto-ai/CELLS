import { useEffect, useState, type RefObject } from 'react';

/**
 * While a menu or a palette is open it takes the keyboard; when it closes, the focus goes back
 * where it was (usually the sheet), so Ctrl+Z, the arrows and typing keep working right after a
 * choice instead of landing on the page. If something else took the focus meanwhile (a panel's
 * field the command opened), it is left there.
 */
export function useRestoreFocus(box: RefObject<HTMLElement | null>, doc: Document = document) {
  // Read while rendering, before an autoFocus field inside takes the focus.
  const [before] = useState(() => doc.activeElement as HTMLElement | null);
  useEffect(() => {
    const el = box.current;
    return () => {
      // Checked once the close is committed: a box still on the page was not closed (React's
      // development mode unmounts and mounts again once to test the effects).
      // A microtask, not a timer: a key pressed right after the close (Esc, then ↓) must already
      // find the sheet focused.
      queueMicrotask(() => {
        if (el?.isConnected || !before?.isConnected || before === doc.body) return;
        const now = doc.activeElement;
        if (!now || now === doc.body || !now.isConnected) before.focus({ preventScroll: true });
      });
    };
  }, [box, doc, before]);
}

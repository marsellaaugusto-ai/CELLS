import { useCallback, useEffect, useRef, useState } from 'react';

// Charts inside a panel that scrolls: the wheel alone scrolls the panel (so the panel can be
// scrolled with the pointer over a chart), and Ctrl or ⌘ + wheel zooms the chart, as a map does
// inside a page. A touchpad pinch reaches the page as a wheel with Ctrl, so it zooms too.

/** Whether this wheel turn zooms the chart under the pointer instead of scrolling the panel. */
export function wheelZooms(e: { ctrlKey: boolean; metaKey: boolean }): boolean {
  return e.ctrlKey || e.metaKey;
}

/** A short notice over the chart after a plain wheel turn: how to zoom it instead. */
export function useWheelHint(): [boolean, () => void] {
  const [shown, setShown] = useState(false);
  const timer = useRef(0);
  const poke = useCallback(() => {
    setShown(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setShown(false), 1300);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return [shown, poke];
}

export function WheelHint({ shown }: { shown: boolean }) {
  return (
    <div className={`wheel-hint${shown ? ' shown' : ''}`} aria-hidden="true">
      Ctrl + rueda (o pellizcá) para acercar
    </div>
  );
}

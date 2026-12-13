import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

// A panel shown in a window of its own: the window is opened empty, gets a copy of the app's
// styles (and those that load later, with a lazy part of the app) and the theme, and React draws
// the panel into it with a portal, so it stays the same live panel: what changes in the book
// shows there at once, and what is done there changes the book.

/** The windows open now, by name: one closed and opened again at once (React mounting twice in development) is kept and reused. */
const OPEN = new Map<string, { w: Window; closing?: ReturnType<typeof setTimeout> }>();

/** Opens the window; null when the browser doesn't allow it (a blocked pop-up, or inside a frame that forbids them). */
function openWindow(name: string, title: string): Window | null {
  let w: Window | null = null;
  try {
    w = window.open('', `cells-${name}`, 'popup=yes,width=1180,height=780');
  } catch {
    return null;
  }
  if (!w) return null;
  const doc = w.document;
  doc.title = `${title} · Cells`;
  doc.head.replaceChildren();
  const meta = doc.createElement('meta');
  meta.setAttribute('charset', 'utf-8');
  doc.head.appendChild(meta);
  for (const n of document.querySelectorAll('style, link[rel="stylesheet"]')) doc.head.appendChild(doc.importNode(n, true));
  doc.body.replaceChildren();
  doc.body.className = 'popout-body';
  return w;
}

/** The theme and the app's size, as the main window has them now. */
function copyRoot(w: Window) {
  const from = document.documentElement, to = w.document.documentElement;
  for (const a of ['data-theme', 'style', 'class', 'lang']) {
    const v = from.getAttribute(a);
    if (v === null) to.removeAttribute(a);
    else to.setAttribute(a, v);
  }
}

export function PopoutWindow({ name, title, onClose, onBlocked, children }: {
  /** Names the window, so opening the same panel again finds it. */
  name: string;
  title: string;
  /** The window was closed (by its own close button, or the page left). */
  onClose(): void;
  /** The browser didn't open it. */
  onBlocked(): void;
  children: ReactNode;
}) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  const closing = useRef({ onClose, onBlocked });
  closing.current = { onClose, onBlocked };

  useEffect(() => {
    const kept = OPEN.get(name);
    if (kept?.closing) clearTimeout(kept.closing);
    const w = kept && !kept.w.closed ? kept.w : openWindow(name, title);
    if (w) OPEN.set(name, { w });
    if (!w) {
      closing.current.onBlocked();
      return;
    }
    copyRoot(w);
    const root = w.document.createElement('div');
    root.className = 'popout-root';
    w.document.body.replaceChildren(root);
    setHost(root);
    // Styles added later (a part of the app loaded when first used) and theme changes follow.
    const heads = new MutationObserver((list) => {
      for (const m of list) for (const n of m.addedNodes) if (n instanceof HTMLStyleElement || (n instanceof HTMLLinkElement && n.rel === 'stylesheet')) w.document.head.appendChild(w.document.importNode(n, true));
    });
    heads.observe(document.head, { childList: true });
    const rootAttrs = new MutationObserver(() => copyRoot(w));
    rootAttrs.observe(document.documentElement, { attributes: true });
    let done = false;
    const closed = () => {
      if (done) return;
      done = true;
      closing.current.onClose();
    };
    // Closing the window brings the panel back; leaving the app closes the window.
    const watch = setInterval(() => w.closed && closed(), 500);
    w.addEventListener('pagehide', closed);
    const leave = () => w.close();
    window.addEventListener('pagehide', leave);
    return () => {
      done = true;
      clearInterval(watch);
      heads.disconnect();
      rootAttrs.disconnect();
      window.removeEventListener('pagehide', leave);
      w.removeEventListener('pagehide', closed);
      // Closed a moment later: a panel mounted again at once keeps its window.
      const entry = OPEN.get(name);
      if (entry?.w === w)
        entry.closing = setTimeout(() => {
          OPEN.delete(name);
          w.close();
        }, 0);
      else w.close();
    };
    // Opened once: the title and name of a panel don't change while it is out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return host ? createPortal(children, host) : null;
}

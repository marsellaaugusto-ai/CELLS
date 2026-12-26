import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { HostDoc, popoutKeys } from './hostDoc';
import { installTips } from '../hoverTips';
import { fullScreenPanels } from './windowApart';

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
  doc.head.replaceChildren();
  const meta = doc.createElement('meta');
  meta.setAttribute('charset', 'utf-8');
  doc.head.appendChild(meta);
  // After the head is emptied (that would take the <title> with it).
  doc.title = `${title} · Cells`;
  for (const n of document.querySelectorAll('style, link[rel="stylesheet"]')) doc.head.appendChild(doc.importNode(n, true));
  doc.body.replaceChildren();
  doc.body.className = 'popout-body';
  return w;
}

const TYPING = 'input, textarea, select, [contenteditable="true"], [contenteditable=""]';

/**
 * Keys pressed in a window apart: undo and redo act on the book, and the app's own shortcuts
 * (Ctrl+K, Ctrl+P, Alt+C, Mayús+F3) reach the app as if pressed there. A key the panel already
 * used, or one typed in a field, stays where it is.
 */
function forwardKeys(w: Window): () => void {
  const step = () => popoutKeys.step?.();
  const key = (e: KeyboardEvent) => {
    step();
    if (e.defaultPrevented) return;
    // (instanceof Element fails across windows: each has its own.)
    const t = e.target as Element | null;
    const typing = !!t?.closest?.(TYPING);
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (mod && !e.altKey && !typing && (k === 'z' || k === 'y')) {
      e.preventDefault();
      if (k === 'y' || e.shiftKey) popoutKeys.redo?.();
      else popoutKeys.undo?.();
      return;
    }
    if (typing && !(mod && k === 'k')) return;
    const copy = new KeyboardEvent('keydown', { key: e.key, code: e.code, ctrlKey: e.ctrlKey, metaKey: e.metaKey, altKey: e.altKey, shiftKey: e.shiftKey, bubbles: true, cancelable: true });
    window.dispatchEvent(copy);
    if (copy.defaultPrevented) {
      e.preventDefault();
      // What it opened (the command palette, the print screen) is in the app's window.
      window.focus();
    }
  };
  w.addEventListener('keydown', key);
  w.addEventListener('pointerdown', step, true);
  w.addEventListener('pointerup', step, true);
  return () => {
    w.removeEventListener('keydown', key);
    w.removeEventListener('pointerdown', step, true);
    w.removeEventListener('pointerup', step, true);
  };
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

interface Props {
  /** Names the window, so opening the same panel again finds it. */
  name: string;
  title: string;
  /** The window was closed (by its own close button, or the page left). */
  onClose(): void;
  /** The browser didn't open it. */
  onBlocked(): void;
  children: ReactNode;
}

/** The panel out of its place: in a real window or, where that would be a tab that stops the app, over the whole page. */
export function PopoutWindow(props: Props) {
  // Asked once: what is out stays as it was opened.
  const [full] = useState(fullScreenPanels);
  if (!full) return <RealWindow {...props} />;
  return createPortal(
    <div className="popout-full" role="dialog" aria-label={`${props.title} en pantalla completa`}>
      <div className="popout-root">{props.children}</div>
    </div>,
    document.body,
  );
}

function RealWindow({ name, title, onClose, onBlocked, children }: Props) {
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
    const unkeys = forwardKeys(w);
    const untips = installTips(w.document);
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
      unkeys();
      untips();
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
    // Opened once: the panel's name doesn't change while it is out (its title follows, below).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The window's title follows what it shows (the right dock changes tab while it is out).
  useEffect(() => {
    if (host) host.ownerDocument.title = `${title} · Cells`;
  }, [host, title]);

  return host ? createPortal(<HostDoc.Provider value={host.ownerDocument}>{children}</HostDoc.Provider>, host) : null;
}

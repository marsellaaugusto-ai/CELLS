import { useEffect, useState } from 'react';

// Messages and questions shown by the app itself. The browser's alert() and confirm() don't work
// everywhere: a published page (an iframe without permission for dialogs) ignores them, and
// confirm() then answers "no" at once — the button seems to do nothing. These always show.

interface Notice {
  id: number;
  text: string;
  /** A question waits for an answer; a message goes away by itself. */
  answer?: (ok: boolean) => void;
  ok?: string;
  /** A message with one button, such as «Deshacer». */
  action?: { label: string; run(): void };
}

let notices: Notice[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

function remove(id: number) {
  notices = notices.filter((n) => n.id !== id);
  emit();
}

/** Shows a short message (an error, something done) for a few seconds. */
export function notify(text: string) {
  const id = nextId++;
  notices = [...notices, { id, text }];
  emit();
  window.setTimeout(() => remove(id), 7000);
}

/** The book's undo, set by the app so a message can offer «Deshacer». */
let undoBook: (() => void) | null = null;
export const setNoticeUndo = (fn: (() => void) | null) => void (undoBook = fn);

/** Says that something was removed and offers to bring it back (the same as Ctrl+Z). */
export function notifyRemoved(text: string) {
  const id = nextId++;
  const run = () => {
    remove(id);
    undoBook?.();
    backToSheet();
  };
  notices = [...notices, { id, text, action: undoBook ? { label: 'Deshacer', run } : undefined }];
  emit();
  window.setTimeout(() => remove(id), 8000);
}

/** Gives the keyboard back to the sheet (CLAUDE.md rule 7), unless a field is being typed in. */
export function backToSheet() {
  const now = document.activeElement as HTMLElement | null;
  if (now && now !== document.body && now.isConnected && now.matches('input, textarea, select, [contenteditable="true"]')) return;
  document.querySelector<HTMLElement>('.grid-scroll')?.focus({ preventScroll: true });
}

/**
 * For a panel's onClick: after a button clicked with the mouse or a finger, the keyboard goes
 * back to the sheet (Ctrl+Z, typing). A click from the keyboard (detail 0) keeps its place, so
 * moving with Tab still works; a button that opened a field or a menu keeps it.
 */
export function returnKeysOnClick(e: { detail: number; target: EventTarget | null }) {
  if (e.detail === 0 || !(e.target as Element | null)?.closest?.('button')) return;
  window.setTimeout(() => {
    const now = document.activeElement as HTMLElement | null;
    if (now && now !== document.body && now.isConnected && !now.matches('button')) return;
    if (document.querySelector('[role=menu], .context-menu')) return;
    backToSheet();
  }, 0);
}

/** Asks a yes/no question; resolves true when the person accepts. */
export function ask(text: string, ok = 'Seguir'): Promise<boolean> {
  return new Promise((resolve) => {
    const id = nextId++;
    notices = [...notices, { id, text, ok, answer: (yes) => { remove(id); resolve(yes); } }];
    emit();
  });
}

/** Where the messages show: over the bottom of the page. */
export function Notices() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((t) => t + 1);
    listeners.add(fn);
    return () => void listeners.delete(fn);
  }, []);
  if (!notices.length) return null;
  return (
    <div className="notices">
      {notices.map((n) => (
        <div
          key={n.id}
          className={`notice${n.answer ? ' question' : ''}`}
          role={n.answer ? 'alertdialog' : 'status'}
          aria-label={n.answer ? n.text : undefined}
          onKeyDown={(e) => e.key === 'Escape' && n.answer?.(false)}
        >
          <span>{n.text}</span>
          {n.answer ? (
            <>
              <button type="button" className="btn-primary" autoFocus onClick={() => n.answer!(true)}>{n.ok}</button>
              <button type="button" className="pill" onClick={() => n.answer!(false)}>Cancelar</button>
            </>
          ) : (
            <>
            {n.action && (
              <button type="button" className="pill" onClick={n.action.run}>
                {n.action.label}
              </button>
            )}
            <button type="button" className="icon-btn" aria-label="Cerrar el aviso" onClick={() => remove(n.id)}>×</button>
            </>
          )}
        </div>
      ))}
    </div>
  );
}

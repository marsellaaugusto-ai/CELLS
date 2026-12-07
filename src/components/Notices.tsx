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
            <button type="button" className="icon-btn" aria-label="Cerrar el aviso" onClick={() => remove(n.id)}>×</button>
          )}
        </div>
      ))}
    </div>
  );
}

import { useEffect, useState } from 'react';
import ICON from '../assets/icon.svg';
import { APP_VERSION, CHANGES } from '../version';

// The bar on top: the app's symbol and name, the file's name (click to rename it), and today's
// date and the time. And, for the bar at the bottom, the version with what each one brought.

/** The time now, updated on the minute. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer = 0;
    const tick = () => {
      const d = new Date();
      setNow(d);
      timer = window.setTimeout(tick, 60_000 - (d.getSeconds() * 1000 + d.getMilliseconds()) + 50);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, []);
  return now;
}

const DAY = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const TIME = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function AppHeader({ fileName, onRename }: { fileName: string; onRename(name: string): void }) {
  const now = useNow();
  const [draft, setDraft] = useState<string | null>(null);
  const save = () => {
    if (draft !== null && draft.trim() && draft.trim() !== fileName) onRename(draft.trim());
    setDraft(null);
  };
  return (
    <header className="app-head">
      <span className="app-head-brand">
        <img src={ICON} width="22" height="22" alt="" />
        Cells
      </span>
      <span className="app-head-sep" aria-hidden="true" />
      {draft === null ? (
        <button type="button" className="app-head-file" title="Cambiar el nombre del archivo" onClick={() => setDraft(fileName)}>
          {fileName || 'Libro sin título'}
        </button>
      ) : (
        <input
          className="app-head-file"
          aria-label="Nombre del archivo"
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === 'Enter') save();
            if (e.key === 'Escape') setDraft(null);
          }}
        />
      )}
      <time className="app-head-time" dateTime={now.toISOString()}>
        <span className="app-head-day">{DAY.format(now)}</span>
        <b>{TIME.format(now)}</b>
      </time>
    </header>
  );
}

/** "Cells 1.5" at the bottom; a click shows what each version brought. */
export function VersionBadge() {
  const [open, setOpen] = useState(false);
  return (
    <span className="version">
      <button type="button" className="version-btn" title="Novedades de cada versión" aria-expanded={open} onClick={() => setOpen(!open)}>
        Cells v{APP_VERSION}
      </button>
      {open && (
        <>
          <span className="zoom-back" onMouseDown={() => setOpen(false)} />
          <span className="version-notes" role="dialog" aria-label="Novedades">
            <b>Novedades</b>
            {CHANGES.map((c) => (
              <span key={c.version} className="version-note">
                <span className="version-num">v{c.version}</span>
                <span>{c.what}</span>
              </span>
            ))}
          </span>
        </>
      )}
    </span>
  );
}

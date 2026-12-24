import { useEffect, useState } from 'react';
import ICON from '../assets/icon.svg';
import { APP_VERSION, CHANGES } from '../version';
import { UI_SCALES, type UiScalePref } from '../uiScale';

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
const WEEKDAY = new Intl.DateTimeFormat('es-AR', { weekday: 'short' });
const MONTH = new Intl.DateTimeFormat('es-AR', { month: 'short' });
/** «lun 14 dic»: short, for the bar (the whole date shows on hover). */
export const shortDay = (d: Date) => `${WEEKDAY.format(d).replace(/[.,]/g, '')} ${d.getDate()} ${MONTH.format(d).replace(/[.,]/g, '')}`;
const TIME = new Intl.DateTimeFormat('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function AppHeader({ fileName, onRename, scale, exact }: {
  fileName: string;
  onRename(name: string): void;
  /** The size of the whole app: chosen (a size or Automático), in use now, and choosing it. */
  scale: { pref: UiScalePref; now: number; set(s: UiScalePref): void };
  /** Exacto: results as fractions, π, √… (the switch is here, in view, next to the size). */
  exact?: { on: boolean; toggle(): void };
}) {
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
      {exact && (
        <button
          type="button"
          className="exact-toggle head-chip"
          aria-pressed={exact.on}
          title="Exacto: los resultados de las fórmulas como fracciones, π, √ o e cuando tienen una forma simple, también las partes de un complejo: (1/2)+(1/3)i. El cálculo no cambia; la barra de fórmulas sigue mostrando el decimal. Atajo: Ctrl+Mayús+F."
          onClick={exact.toggle}
        >
          {/* A switch, not a value: the same words on and off, the border says which. */}
          <span aria-hidden="true">⅓</span> <span className="exact-word">Exacto</span>{exact.on ? ' ✓' : ''}
        </button>
      )}
      <AppScale {...scale} />
      <time className="app-head-time" dateTime={now.toISOString()} title={DAY.format(now)}>
        <span className="app-head-day">{shortDay(now)}</span>
        <b>{TIME.format(now)}</b>
      </time>
    </header>
  );
}

/** The size of the whole app, left of the date: its percentage opens the sizes (and Automático). */
function AppScale({ pref, now, set }: { pref: UiScalePref; now: number; set(s: UiScalePref): void }) {
  const [open, setOpen] = useState(false);
  const pick = (s: UiScalePref) => {
    set(s);
    setOpen(false);
  };
  return (
    <span className="app-scale">
      <button
        type="button"
        className="app-scale-btn head-chip"
        title="Tamaño de toda la app (para pantallas angostas o muy anchas)"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
          <rect x="1" y="1" width="12" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="M4 10 L10 4 M7 4 H10 V7" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </svg>
        {Math.round(now * 100)} %{pref === 'auto' && <span className="app-scale-auto"> · auto</span>}
      </button>
      {open && (
        <>
          <span className="zoom-back" onMouseDown={() => setOpen(false)} />
          <span className="zoom-menu app-scale-menu" role="menu" aria-label="Tamaño de la app">
            <button type="button" role="menuitemradio" aria-checked={pref === 'auto'} onClick={() => pick('auto')}>
              Automático (según la pantalla)
            </button>
            {UI_SCALES.map((s) => (
              <button key={s} type="button" role="menuitemradio" aria-checked={pref === s} onClick={() => pick(s)}>
                {Math.round(s * 100)} %
              </button>
            ))}
          </span>
        </>
      )}
    </span>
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

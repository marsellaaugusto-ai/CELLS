import type { DisplayId, Displays } from './displayState';

// The buttons at the end of a panel's bar: under the sheet or at its right, kept in every mode,
// in a window of its own, and folded. Drawn as small original line icons.

const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const BOTTOM = 'M2 2.5h12v11H2zM2 9.5h12';
const RIGHT = 'M2 2.5h12v11H2zM9.5 2.5v11';
const PIN = 'M6 2h4l-.5 4 2.5 2.5H4L6.5 6zM8 8.5V14';
const WINDOW = 'M9 2.5h4.5V7M13.5 2.5 8 8M11.5 10v3.5h-9v-9H6';
const FOLD = 'M3 6l5 5 5-5';
const UNFOLD = 'M3 10l5-5 5 5';

export function DisplayControls({ id, title, displays, inWindow = false }: { id: DisplayId; title: string; displays: Displays; inWindow?: boolean }) {
  const p = displays.prefs[id];
  if (inWindow)
    return (
      <span className="disp-controls" role="group" aria-label={`Opciones del panel ${title}`}>
        <button type="button" className="disp-btn disp-back" title="Cierra esta ventana y vuelve a mostrar el panel en la app" onClick={() => displays.setAway(id, false)}>
          <Icon d={WINDOW} /> Volver a la app
        </button>
      </span>
    );
  const right = p.place === 'right';
  return (
    <span className="disp-controls" role="group" aria-label={`Opciones del panel ${title}`}>
      <button
        type="button"
        className="disp-btn"
        aria-label={right ? `Pasar ${title} abajo de la hoja` : `Pasar ${title} a la derecha de la hoja`}
        title={right ? 'Pasar el panel abajo de la hoja (horizontal)' : 'Pasar el panel a la derecha de la hoja (vertical)'}
        onClick={() => displays.set(id, { place: right ? 'bottom' : 'right', collapsed: false })}
      >
        <Icon d={right ? BOTTOM : RIGHT} />
      </button>
      <button
        type="button"
        className="disp-btn"
        aria-pressed={p.pinned}
        aria-label={`Mantener ${title} en todos los modos`}
        title={p.pinned ? 'Fijado: se ve en todos los modos, junto a la hoja. Clic para mostrarlo solo en su modo.' : 'Fijar: que se vea también en los otros modos, junto a la hoja'}
        onClick={() => displays.set(id, { pinned: !p.pinned })}
      >
        <Icon d={PIN} />
      </button>
      <button type="button" className="disp-btn" aria-label={`Abrir ${title} en una ventana aparte`} title="Abrir en una ventana aparte (por ejemplo, en otra pantalla)" onClick={() => displays.setAway(id, true)}>
        <Icon d={WINDOW} />
      </button>
      <button
        type="button"
        className="disp-btn"
        aria-expanded={!p.collapsed}
        aria-label={p.collapsed ? `Mostrar ${title}` : `Contraer ${title}`}
        title={p.collapsed ? 'Mostrar el panel' : 'Contraer: queda solo la barra'}
        onClick={() => displays.set(id, { collapsed: !p.collapsed })}
      >
        <Icon d={p.collapsed ? (right ? FOLD : UNFOLD) : right ? UNFOLD : FOLD} />
      </button>
    </span>
  );
}

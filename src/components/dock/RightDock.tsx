import { useState, type CSSProperties, type ReactNode } from 'react';
import { css } from '../../uiScale';
import { dragX, panelCanvases, readNumber, writeNumber } from '../canvas/CanvasArea';
import { views3dOf } from '../view3d/Views3D';
import type { Sheet } from '../../model/types';
import { DOCK_COLORS, DockIcon } from '../ModeIcon';
import { DOCK_TABS, type DockState, type DockTab } from './dockState';
import { PopoutWindow } from '../displays/PopoutWindow';
import { notify } from '../Notices';

// The right dock's frame: the rail (always there, with how many of each the sheet has) and the
// panel it opens, which folds with » or with the rail's button again, and widens by dragging.

const W = { min: 280, normal: 440, max: 1200 };

interface Props {
  sheet: Sheet;
  state: DockState;
  setState(s: DockState): void;
  /** The book's programs (the Programas tab counts them). */
  programs: number;
  /** What each tab shows. */
  children: Record<DockTab, () => ReactNode>;
}

/** How many of each the rail shows: the sheet's charts, canvases and views, and the book's programs. */
export const dockCounts = (sheet: Sheet, programs = 0): Record<DockTab, number> => ({
  graficos: sheet.layout?.charts?.length ?? 0,
  lienzos: panelCanvases(sheet).length,
  vistas3d: views3dOf(sheet).length,
  programas: programs,
});

export function RightDock({ sheet, state, setState, programs, children }: Props) {
  const [w, setW] = useState(() => readNumber('cells:dockW', W.normal));
  /** The panel in a window of its own (the rail stays here and changes what it shows). */
  const [away, setAway] = useState(false);
  const counts = dockCounts(sheet, programs);
  const tab = DOCK_TABS.find((t) => t.id === state.tab) ?? DOCK_TABS[0];
  const save = (next: number) => {
    setW(next);
    writeNumber('cells:dockW', next);
  };
  return (
    <>
      {state.open && !away && (
        <>
          <div
            className="panel-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="Ancho del panel derecho"
            aria-valuemin={W.min}
            aria-valuemax={W.max}
            aria-valuenow={w}
            tabIndex={0}
            title="Arrastrá para cambiar el ancho del panel · doble clic: ancho normal"
            onPointerDown={(e) => {
              const right = (e.currentTarget.nextElementSibling as HTMLElement).getBoundingClientRect().right;
              let next = w;
              dragX(e, (x) => setW((next = Math.round(Math.min(W.max, Math.max(W.min, css(right - x)))))), () => writeNumber('cells:dockW', next));
            }}
            onDoubleClick={() => save(W.normal)}
            onKeyDown={(e) => {
              const d = e.key === 'ArrowLeft' ? 20 : e.key === 'ArrowRight' ? -20 : 0;
              if (!d) return;
              e.preventDefault();
              save(Math.min(W.max, Math.max(W.min, w + d)));
            }}
          />
          <aside className="panel right-panel dock-panel" aria-label={`Panel ${tab.title}`} style={{ flexBasis: w, '--dock-c': DOCK_COLORS[tab.id] } as CSSProperties}>
            <div className="mode-head dock-head">
              <h1>{tab.title}</h1>
              <button type="button" className="mode-collapse dock-window" aria-label={`Abrir ${tab.title} en una ventana aparte`} title="Abrir en una ventana aparte (por ejemplo, en otra pantalla)" onClick={() => setAway(true)}>
                ⧉
              </button>
              <button type="button" className="mode-collapse" aria-label="Ocultar el panel derecho" title="Ocultar el panel (se vuelve a abrir desde la barra de la derecha)" onClick={() => setState({ ...state, open: false })}>
                »
              </button>
            </div>
            {children[tab.id]()}
          </aside>
        </>
      )}
      {away && (
        <PopoutWindow
          name="dock"
          title={tab.title}
          onClose={() => setAway(false)}
          onBlocked={() => {
            setAway(false);
            notify('El navegador no dejó abrir otra ventana. Permití las ventanas emergentes para esta página y probá de nuevo.');
          }}
        >
          <section className="display dock-away" aria-label={`Panel ${tab.title}`}>
            <div className="display-strip">
              <span>{tab.title} · {sheet.name}</span>
              <button type="button" className="disp-btn" title="Cierra esta ventana y vuelve a mostrar el panel en la app" onClick={() => setAway(false)}>
                Volver a la app
              </button>
            </div>
            <div className="dock-away-body">{children[tab.id]()}</div>
          </section>
        </PopoutWindow>
      )}
      <nav className="rail right-rail" aria-label="Gráficos, lienzos, vistas 3D y programas">
        {DOCK_TABS.map((t) => {
          const on = state.open && t.id === tab.id;
          return (
            <button
              key={t.id}
              type="button"
              className="rail-btn"
              aria-current={on ? 'page' : undefined}
              aria-label={`${t.title}${counts[t.id] ? ` (${counts[t.id]})` : ''}`}
              title={on ? 'Clic para ocultar el panel' : t.title}
              onClick={() => setState(on && !away ? { ...state, open: false } : { open: true, tab: t.id, focus: null })}
            >
              <DockIcon tab={t.id} />
              <span className="rail-label">{t.label}</span>
              {counts[t.id] > 0 && <span className="rail-count">{counts[t.id]}</span>}
            </button>
          );
        })}
      </nav>
    </>
  );
}

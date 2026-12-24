import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { css } from '../../uiScale';
import { dragX, panelCanvases, readNumber, writeNumber } from '../canvas/CanvasArea';
import { views3dOf } from '../view3d/Views3D';
import type { Sheet } from '../../model/types';
import { DOCK_COLORS, DockIcon } from '../ModeIcon';
import { DOCK_TABS, type DockState, type DockTab } from './dockState';
import { PopoutWindow } from '../displays/PopoutWindow';
import { notify, returnKeysOnClick } from '../Notices';

// The right dock's frame: the rail (always there, with how many of each the sheet has) and the
// panel it opens, which folds with » or with the rail's button again, and widens by dragging.

const W = { min: 280, normal: 440, max: 1200 };
/** What the sheet keeps however wide the panel is dragged, in the app's pixels. */
const SHEET_KEEPS = 420;

/**
 * The widest the panel may be now: its width plus what the sheet beside it can give, so the
 * sheet keeps SHEET_KEEPS (the panel doesn't cover it on a small screen).
 */
export function widest(panel: Element | null | undefined, now: number) {
  const main = panel?.parentElement?.querySelector(':scope > main');
  if (!main) return W.max;
  return Math.max(W.min, Math.min(W.max, Math.round(now + css(main.getBoundingClientRect().width) - SHEET_KEEPS)));
}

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
  const panelRef = useRef<HTMLElement>(null);
  /** The width shown: the one chosen, unless the window is too small for it (then the sheet keeps its part). */
  const [cap, setCap] = useState<number>(W.max);
  useEffect(() => {
    const measure = () => setCap((c) => widest(panelRef.current, Math.min(w, c)));
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [w, state.open, away]);
  const shown = Math.min(w, cap);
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
            aria-valuemax={cap}
            aria-valuenow={shown}
            tabIndex={0}
            title="Arrastrá para cambiar el ancho del panel · doble clic: ancho normal"
            onPointerDown={(e) => {
              const right = (e.currentTarget.nextElementSibling as HTMLElement).getBoundingClientRect().right;
              let next = shown;
              const most = widest(panelRef.current, shown);
              setCap(most);
              dragX(e, (x) => setW((next = Math.round(Math.min(most, Math.max(W.min, css(right - x)))))), () => writeNumber('cells:dockW', next));
            }}
            onDoubleClick={() => save(W.normal)}
            onKeyDown={(e) => {
              const d = e.key === 'ArrowLeft' ? 20 : e.key === 'ArrowRight' ? -20 : 0;
              if (!d) return;
              e.preventDefault();
              const most = widest(panelRef.current, shown);
              setCap(most);
              save(Math.min(most, Math.max(W.min, shown + d)));
            }}
          />
          <aside ref={panelRef} className="panel right-panel dock-panel" onClick={returnKeysOnClick} aria-label={`Panel ${tab.title}`} style={{ flexBasis: shown, '--dock-c': DOCK_COLORS[tab.id] } as CSSProperties}>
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

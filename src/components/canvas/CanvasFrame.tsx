import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { notify } from '../Notices';
import { CANVAS_PLACES, type CanvasPlace, type CanvasSpec } from '../../canvas/types';
import { prepare, type Context } from '../../canvas/layers';
import { canvasFacts, contentBounds } from '../../canvas/facts';
import { bounds, DEFAULT_VIEW, fitView, type Box, type View } from '../../canvas/plane';
import { ContextMenu } from '../ContextMenu';
import { CanvasPlot } from './CanvasPlot';
import { CanvasSide } from './CanvasSide';
import { svgToPng } from './exportPng';
import type { CellWrite } from '../../canvas/mapResults';
import type { CanvasUpdate } from './CanvasArea';
import { afterRelease } from '../afterRelease';

// One canvas with its title bar: the drawing, and beside it (when open) its layers and data.
// The same frame is used wherever the canvas is placed; a right click on it (or ⋯) moves it.

interface Props {
  spec: CanvasSpec;
  ctx: Context;
  place: CanvasPlace;
  /** Changes the canvas from its current state. */
  change(fn: CanvasUpdate): void;
  remove(): void;
  /** Write a dragged point's coordinates in its cells. */
  setCells(kx: string, ky: string, x: number, y: number): void;
  /** Write results (a map's images) in the sheet, in one step. */
  writeCells(cells: CellWrite[]): void;
  selection: string;
  activeKey: string;
  /** The side with layers and data: shown, or toggled with the Datos button. */
  sideAlways?: boolean;
  /** Floating canvases are moved by their title bar, and grow to show the layers beside the drawing. */
  onGrab?(e: ReactPointerEvent): void;
  grow?(w: number, h: number): void;
  /** A number for canvases without a title: "Lienzo 2". */
  index: number;
}

// The part of the plane in view is each person's own, like the zoom: it lives in this browser.
const viewKey = (id: string) => `cells:canvasView:${id}`;
function readView(id: string): View | null {
  try {
    const v = JSON.parse(localStorage.getItem(viewKey(id)) ?? 'null');
    return v && [v.cx, v.cy, v.ppu].every(Number.isFinite) ? v : null;
  } catch {
    return null;
  }
}

export const canvasTitle = (spec: CanvasSpec, index: number) => spec.title || `Lienzo ${index + 1}`;

export function CanvasFrame({ spec, ctx, place, change, remove, setCells, writeCells, selection, activeKey, sideAlways, onGrab, grow, index }: Props) {
  const [view, setViewState] = useState<View>(() => readView(spec.id) ?? DEFAULT_VIEW);
  const saveTimer = useRef(0);
  const setView = (v: View) => {
    setViewState(v);
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => {
      try {
        localStorage.setItem(viewKey(spec.id), JSON.stringify(v));
      } catch {
        /* private window: the view just isn't remembered */
      }
    }, 300);
  };
  const [box, setBox] = useState<Box | null>(null);
  const [sideOn, setSideOn] = useState(false);
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [renaming, setRenaming] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  // How far each map has carried the plane (0…1), for the slider and the animation: a moment's
  // state of this view, not saved with the book.
  const [morph, setMorphState] = useState<Record<string, number>>({});
  const anim = useRef(0);
  const setMorph = (id: string, t: number) => {
    cancelAnimationFrame(anim.current);
    setMorphState((m) => ({ ...m, [id]: t }));
  };
  const animate = (id: string) => {
    cancelAnimationFrame(anim.current);
    const start = performance.now(), ms = 2200;
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / ms);
      // Smooth at both ends.
      setMorphState((m) => ({ ...m, [id]: k * k * (3 - 2 * k) }));
      if (k < 1) anim.current = requestAnimationFrame(step);
    };
    anim.current = requestAnimationFrame(step);
  };
  useEffect(() => () => cancelAnimationFrame(anim.current), []);

  const ready = useMemo(() => spec.layers.map((l) => prepare(ctx, l)), [spec.layers, ctx]);
  // The data are read in the part of the plane in view, a moment after it stops moving.
  const [settled, setSettled] = useState(view);
  useEffect(() => {
    const t = window.setTimeout(() => setSettled(view), 150);
    return () => window.clearTimeout(t);
  }, [view]);
  const facts = useMemo(() => {
    if (!box) return { marks: [], layers: [], shared: [] };
    const { x0, x1 } = bounds(settled, box);
    return canvasFacts(ready, x0, x1);
  }, [ready, settled, box]);

  const fit = (b = box) => {
    if (!b) return;
    const c = contentBounds(ready);
    setView(c ? fitView(b, c.x0, c.x1, c.y0, c.y1) : DEFAULT_VIEW);
  };

  // A new layer: the view is fitted to show it.
  const layerCount = useRef(spec.layers.length);
  useEffect(() => {
    if (spec.layers.length > layerCount.current) fit();
    layerCount.current = spec.layers.length;
  }, [spec.layers.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const title = canvasTitle(spec, index);
  const showSide = sideAlways || sideOn;

  return (
    <div className={`cv-frame place-${place}`} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}>
      <div className="cv-head" onPointerDown={onGrab} onDoubleClick={() => setRenaming(true)} title={onGrab ? 'Arrastrá para mover · clic derecho: dónde mostrarlo' : 'Clic derecho: dónde mostrarlo'}>
        {renaming ? (
          <input
            className="field"
            autoFocus
            aria-label="Título del lienzo"
            defaultValue={spec.title ?? ''}
            placeholder={title}
            onPointerDown={(e) => e.stopPropagation()}
            onBlur={(e) => {
              const title = e.target.value.trim() || undefined;
              afterRelease(() => {
                change((s) => ({ ...s, title }));
                setRenaming(false);
              });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
              if (e.key === 'Escape') setRenaming(false);
            }}
          />
        ) : (
          <span className="cv-title">{title}</span>
        )}
        <span className="cv-head-tools" onPointerDown={(e) => e.stopPropagation()}>
          <button type="button" className="pill" aria-pressed={spec.axes === 'polar'} title="Ejes polares (r, θ) o cartesianos (x, y)" onClick={() => change((s) => ({ ...s, axes: s.axes === 'polar' ? 'cartesian' : 'polar' }))}>
            {spec.axes === 'polar' ? 'Polar' : 'Cartesiano'}
          </button>
          {!sideAlways && (
            <button type="button" className="pill" aria-pressed={sideOn} title="Las capas del lienzo y sus datos: raíces, extremos, cortes…" onClick={() => {
                if (!sideOn) grow?.(900, 560);
                setSideOn(!sideOn);
              }}>
              Capas y datos
            </button>
          )}
          <button type="button" className="icon-btn" aria-label="Opciones del lienzo" title="Opciones (también con clic derecho)" onClick={(e) => setMenu({ x: e.clientX, y: e.clientY })}>
            ⋯
          </button>
          <button type="button" className="icon-btn" aria-label="Cerrar el lienzo" title="Cerrar (queda guardado: se vuelve a abrir desde Gráficos)" onClick={() => change((s) => ({ ...s, closed: true }))}>
            ×
          </button>
        </span>
      </div>
      <div className={`cv-body${showSide ? ' with-side' : ''}`}>
        <CanvasPlot
          ready={ready}
          axes={spec.axes}
          view={view}
          setView={setView}
          marks={spec.marks === false ? [] : facts.marks}
          morph={morph}
          onMovePoint={setCells}
          onBox={(b) => {
            setBox(b);
            if (!readView(spec.id)) fit(b);
          }}
          onFit={() => fit()}
          svgRef={svg}
        />
        {showSide && <CanvasSide spec={spec} ready={ready} facts={facts} change={change} selection={selection} activeKey={activeKey} morph={morph} setMorph={setMorph} animate={animate} writeCells={writeCells} />}
      </div>
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} onClose={() => setMenu(null)}>
          <div className="ctx-title">{title} · dónde mostrarlo</div>
          {CANVAS_PLACES.map((p) => (
            <button key={p.id} type="button" role="menuitemradio" aria-checked={place === p.id} onClick={() => change((s) => ({ ...s, place: p.id, closed: false }))}>
              <span className="ctx-check">{place === p.id ? '✓' : ''}</span>
              {p.label}
            </button>
          ))}
          <div className="ctx-title" style={{ borderTop: '1px solid var(--line)', marginTop: 4, paddingTop: 8 }}>Lienzo</div>
          <button type="button" onClick={() => fit()}>
            <span className="ctx-check" />
            Ajustar la vista a lo dibujado
          </button>
          <button type="button" role="menuitemcheckbox" aria-checked={spec.marks !== false} onClick={() => change((s) => ({ ...s, marks: s.marks === false }))}>
            <span className="ctx-check">{spec.marks !== false ? '✓' : ''}</span>
            Marcar raíces, extremos y cortes
          </button>
          <button type="button" onClick={() => setRenaming(true)}>
            <span className="ctx-check" />
            Cambiar el título
          </button>
          <button type="button" onClick={() => svg.current && void svgToPng(svg.current, title).catch((e) => notify((e as Error).message))}>
            <span className="ctx-check" />
            Descargar como imagen PNG
          </button>
          <button type="button" className="ctx-quiet" onClick={remove}>
            <span className="ctx-check" />
            Borrar el lienzo
          </button>
        </ContextMenu>
      )}
    </div>
  );
}

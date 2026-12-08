import { lazy, Suspense, useMemo, useState, type ReactNode } from 'react';
import type { Sheet, Workbook } from '../../model/types';
import type { Edit } from '../../state/workbook';
import type { Evaluation } from '../../engine/evaluate';
import type { CanvasPlace, CanvasSpec } from '../../canvas/types';
import type { Context } from '../../canvas/layers';
// The canvas itself (its drawing, layers and math) loads the first time a canvas is shown.
const CanvasFrame = lazy(() => import('./CanvasFrame').then((m) => ({ default: m.CanvasFrame })));
import { FloatingCanvas } from './FloatingCanvas';
import { complexValue } from '../../engine/complex';
import { parseKey, toKey } from '../../model/address';
import type { CellWrite } from '../../canvas/mapResults';
import { ask } from '../Notices';
import { css } from '../../uiScale';

// Where canvases show around the sheet: floating over it, as cards to its right, in the right
// panel, or in a tab of their own. Each canvas says where it goes (spec.place); a right click on
// it moves it.

export interface CanvasEnv {
  wb: Workbook;
  sheet: Sheet;
  evaluation: Evaluation;
  edit(e: Edit): void;
  /** The selection and active cell, to fill a layer's range or cell. */
  selection: string;
  activeKey: string;
}

export const canvasesOf = (s: Sheet) => s.layout?.canvases ?? [];
const shown = (s: Sheet, place: CanvasPlace) => canvasesOf(s).filter((c) => c.place === place && !c.closed);

/** Canvases in their own tab, from every sheet. */
export const tabCanvases = (wb: Workbook) => wb.sheets.flatMap((sheet) => shown(sheet, 'tab').map((spec) => ({ sheet, spec, index: canvasesOf(sheet).indexOf(spec) })));

export const panelCanvases = (s: Sheet) => shown(s, 'panel');

/** A change to a canvas, made on its current state: (spec) => the new spec. */
export type CanvasUpdate = (spec: CanvasSpec) => CanvasSpec;

/** Saves one canvas of a sheet (or adds it). */
export function saveCanvas(env: Pick<CanvasEnv, 'edit'>, sheet: Sheet, spec: CanvasSpec) {
  env.edit({ type: 'canvas', sheetId: sheet.id, id: spec.id, update: () => spec });
}

/** Changes a canvas from its current state (it may have changed since this render). */
function updateCanvas(env: CanvasEnv, id: string, fn: CanvasUpdate) {
  env.edit({ type: 'canvas', sheetId: env.sheet.id, id, update: (cur) => (cur ? fn(cur) : cur ?? null) });
}

/**
 * Writes results in the sheet in one step (one undo). Asks first when it would replace cells
 * that already hold something else.
 */
async function writeCells(env: CanvasEnv, cells: CellWrite[]) {
  if (!cells.length) return;
  const raw = (k: string) => env.sheet.cells[k]?.raw ?? '';
  const taken = cells.filter((c) => raw(c.key) !== '' && raw(c.key) !== c.raw).map((c) => c.key);
  if (taken.length && !(await ask(`Se van a reemplazar ${taken.length === 1 ? 'la celda' : `${taken.length} celdas`} ${taken.slice(0, 6).join(', ')}${taken.length > 6 ? '…' : ''}.`, 'Reemplazar'))) return;
  const at = cells.map((c) => ({ ...parseKey(c.key), raw: c.raw }));
  const r0 = Math.min(...at.map((a) => a.r)), r1 = Math.max(...at.map((a) => a.r));
  const c0 = Math.min(...at.map((a) => a.c)), c1 = Math.max(...at.map((a) => a.c));
  const rows = Array.from({ length: r1 - r0 + 1 }, (_, i) => Array.from({ length: c1 - c0 + 1 }, (_, j) => {
    const hit = at.find((a) => a.r === r0 + i && a.c === c0 + j);
    return hit ? hit.raw : raw(toKey(r0 + i, c0 + j));
  }));
  env.edit({ type: 'paste', sheetId: env.sheet.id, r: r0, c: c0, rows });
}

function removeCanvas(env: CanvasEnv, id: string) {
  env.edit({ type: 'canvas', sheetId: env.sheet.id, id, update: () => null });
}

/** The sheet's values, ready for the canvases' layers (kept while the book doesn't change). */
function useContext(env: CanvasEnv): Context {
  const { wb, sheet, evaluation } = env;
  return useMemo(() => ({ wb, sheetId: sheet.id, values: evaluation.values[sheet.id] ?? {}, computed: evaluation.values, spills: evaluation.spills }), [wb, sheet.id, evaluation]);
}

function Frame({ env, ctx, spec, place, sideAlways, onGrab, grow }: { env: CanvasEnv; ctx: Context; spec: CanvasSpec; place: CanvasPlace; sideAlways?: boolean; onGrab?: (e: React.PointerEvent) => void; grow?: (w: number, h: number) => void }) {
  return (
    <Suspense fallback={<div className="cv-loading">Cargando el lienzo…</div>}>
      {/* Keyed by canvas: switching tabs must not carry one canvas's view and sliders to the next. */}
      <CanvasFrame
        key={spec.id}
        spec={spec}
        ctx={ctx}
        place={place}
        index={canvasesOf(env.sheet).findIndex((c) => c.id === spec.id)}
        change={(fn) => updateCanvas(env, spec.id, fn)}
        remove={() => removeCanvas(env, spec.id)}
        setCells={(kx, ky, x, y) => {
          // Only numbers typed in the sheet move; a point computed by a formula stays put.
          const raw = (k: string) => env.sheet.cells[k]?.raw ?? '';
          // A complex number lives in one cell: it is written back as a+bi.
          if (kx === ky) {
            if (!raw(kx).startsWith('=')) env.edit({ type: 'setCell', sheetId: env.sheet.id, key: kx, raw: String(complexValue({ re: x, im: y })) });
            return;
          }
          if (!raw(kx).startsWith('=')) env.edit({ type: 'setCell', sheetId: env.sheet.id, key: kx, raw: String(x) });
          if (!raw(ky).startsWith('=')) env.edit({ type: 'setCell', sheetId: env.sheet.id, key: ky, raw: String(y) });
        }}
        setCell={(key, raw) => {
          if ((env.sheet.cells[key]?.raw ?? '').startsWith('=')) return false;
          env.edit({ type: 'setCell', sheetId: env.sheet.id, key, raw });
          return true;
        }}
        writeCells={(cells) => void writeCells(env, cells)}
        selection={env.selection}
        activeKey={env.activeKey}
        sideAlways={sideAlways}
        onGrab={onGrab}
        grow={grow}
      />
    </Suspense>
  );
}

const readNumber = (key: string, fallback: number) => {
  try {
    const v = Number(localStorage.getItem(key));
    return Number.isFinite(v) && v > 0 ? v : fallback;
  } catch {
    return fallback;
  }
};
const writeNumber = (key: string, v: number) => {
  try {
    localStorage.setItem(key, String(v));
  } catch {
    /* not remembered */
  }
};

/** Drags a vertical separator; `onMove` gets the pointer's x. */
function dragX(e: React.PointerEvent, onMove: (x: number) => void, onEnd: () => void) {
  e.preventDefault();
  const el = e.currentTarget as HTMLElement;
  el.setPointerCapture(e.pointerId);
  document.body.classList.add('resizing');
  const move = (ev: PointerEvent) => onMove(ev.clientX);
  const up = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    document.body.classList.remove('resizing');
    onEnd();
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}

const CARD_W = { min: 280, normal: 440, max: 900 };

/** The grid with the canvases placed on it: cards to its right, floating ones over it (and `floating`, more windows over it). */
export function SheetCanvases({ env, children, floating }: { env: CanvasEnv; children: ReactNode; floating?: ReactNode }) {
  const ctx = useContext(env);
  const cards = shown(env.sheet, 'card');
  const floats = shown(env.sheet, 'float');
  const [cardW, setCardW] = useState(() => readNumber('cells:canvasCardW', CARD_W.normal));
  return (
    <div className="sheet-body">
      <div className="sheet-grid">{children}</div>
      {cards.length > 0 && (
        <>
          <div
            className="panel-resizer"
            role="separator"
            aria-orientation="vertical"
            aria-label="Ancho de las cartas"
            tabIndex={0}
            title="Arrastrá para cambiar el ancho · doble clic: ancho normal"
            onPointerDown={(e) => {
              const right = (e.currentTarget.parentElement as HTMLElement).getBoundingClientRect().right;
              let w = cardW;
              dragX(e, (x) => setCardW((w = Math.round(Math.min(CARD_W.max, Math.max(CARD_W.min, css(right - x)))))), () => writeNumber('cells:canvasCardW', w));
            }}
            onDoubleClick={() => {
              setCardW(CARD_W.normal);
              writeNumber('cells:canvasCardW', CARD_W.normal);
            }}
          />
          <div className="cv-cards" style={{ flexBasis: cardW }}>
            {cards.map((spec) => (
              <Frame key={spec.id} env={env} ctx={ctx} spec={spec} place="card" />
            ))}
          </div>
        </>
      )}
      {floats.map((spec, i) => (
        <FloatingCanvas key={spec.id} id={spec.id} index={i}>
          {(grab, grow) => <Frame env={env} ctx={ctx} spec={spec} place="float" onGrab={grab} grow={grow} />}
        </FloatingCanvas>
      ))}
      {floating}
    </div>
  );
}

/** A canvas in its own tab: the whole sheet area, with its layers and data beside it. */
export function CanvasTab({ env, spec }: { env: CanvasEnv; spec: CanvasSpec }) {
  const ctx = useContext(env);
  return (
    <div className="cv-tab">
      <Frame env={env} ctx={ctx} spec={spec} place="tab" sideAlways />
    </div>
  );
}

const RIGHT_W = { min: 260, normal: 380, max: 820 };

/**
 * The right panel: the sheet's canvases placed there, with their layers and data. It folds and
 * widens like the left panel.
 */
export function RightPanel({ env, open, setOpen }: { env: CanvasEnv; open: boolean; setOpen(v: boolean): void }) {
  const ctx = useContext(env);
  const specs = panelCanvases(env.sheet);
  const [w, setW] = useState(() => readNumber('cells:rightPanelW', RIGHT_W.normal));
  const [pick, setPick] = useState<string | null>(null);
  if (!specs.length) return null;
  const spec = specs.find((s) => s.id === pick) ?? specs[0];
  if (!open)
    return (
      <button type="button" className="panel-reopen" aria-label="Mostrar el panel del lienzo" title="Mostrar el panel del lienzo" onClick={() => setOpen(true)}>
        ‹
      </button>
    );
  return (
    <>
      <div
        className="panel-resizer"
        role="separator"
        aria-orientation="vertical"
        aria-label="Ancho del panel derecho"
        aria-valuemin={RIGHT_W.min}
        aria-valuemax={RIGHT_W.max}
        aria-valuenow={w}
        tabIndex={0}
        title="Arrastrá para cambiar el ancho del panel · doble clic: ancho normal"
        onPointerDown={(e) => {
          const right = (e.currentTarget.nextElementSibling as HTMLElement).getBoundingClientRect().right;
          let next = w;
          dragX(e, (x) => setW((next = Math.round(Math.min(RIGHT_W.max, Math.max(RIGHT_W.min, css(right - x)))))), () => writeNumber('cells:rightPanelW', next));
        }}
        onDoubleClick={() => {
          setW(RIGHT_W.normal);
          writeNumber('cells:rightPanelW', RIGHT_W.normal);
        }}
        onKeyDown={(e) => {
          const d = e.key === 'ArrowLeft' ? 20 : e.key === 'ArrowRight' ? -20 : 0;
          if (!d) return;
          e.preventDefault();
          const next = Math.min(RIGHT_W.max, Math.max(RIGHT_W.min, w + d));
          setW(next);
          writeNumber('cells:rightPanelW', next);
        }}
      />
      <aside className="panel right-panel" aria-label="Panel del lienzo" style={{ flexBasis: w }}>
        <div className="mode-head">
          <h1>Lienzo</h1>
          <button type="button" className="mode-collapse" aria-label="Ocultar el panel derecho" title="Ocultar el panel (se vuelve a abrir con ‹)" onClick={() => setOpen(false)}>
            »
          </button>
        </div>
        {specs.length > 1 && (
          <div className="row">
            {specs.map((s) => (
              <button key={s.id} type="button" className="pill" aria-pressed={s.id === spec.id} onClick={() => setPick(s.id)}>
                {s.title || `Lienzo ${canvasesOf(env.sheet).indexOf(s) + 1}`}
              </button>
            ))}
          </div>
        )}
        <Frame key={spec.id} env={env} ctx={ctx} spec={spec} place="panel" sideAlways />
      </aside>
    </>
  );
}

import { lazy, Suspense, useMemo, type ReactNode } from 'react';
import type { Sheet, Workbook } from '../../model/types';
import type { Edit } from '../../state/workbook';
import type { Evaluation } from '../../engine/evaluate';
import { placeOf, type CanvasSpec } from '../../canvas/types';
import type { Context } from '../../canvas/layers';
// The canvas itself (its drawing, layers and math) loads the first time a canvas is shown.
const CanvasFrame = lazy(() => import('./CanvasFrame').then((m) => ({ default: m.CanvasFrame })));
import { FloatingCanvas } from './FloatingCanvas';
import { complexValue } from '../../engine/complex';
import { parseKey, toKey } from '../../model/address';
import type { CellWrite } from '../../canvas/mapResults';
import { ask } from '../Notices';

// Where canvases show around the sheet: in the right panel (components/dock) or floating over the
// grid. Each canvas says where it goes (spec.place); a right click on it moves it.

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
/** The canvases of the right panel, open or closed (the older 'card' and 'tab' places included). */
export const panelCanvases = (s: Sheet) => canvasesOf(s).filter((c) => placeOf(c) === 'panel');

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
export function useCanvasContext(env: CanvasEnv): Context {
  const { wb, sheet, evaluation } = env;
  return useMemo(() => ({ wb, sheetId: sheet.id, values: evaluation.values[sheet.id] ?? {}, computed: evaluation.values, spills: evaluation.spills }), [wb, sheet.id, evaluation]);
}

export function CanvasFrameIn({ env, ctx, spec, place, sideAlways, onGrab, grow }: { env: CanvasEnv; ctx: Context; spec: CanvasSpec; place: 'float' | 'panel'; sideAlways?: boolean; onGrab?: (e: React.PointerEvent) => void; grow?: (w: number, h: number) => void }) {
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

export const readNumber = (key: string, fallback: number) => {
  try {
    const v = Number(localStorage.getItem(key));
    return Number.isFinite(v) && v > 0 ? v : fallback;
  } catch {
    return fallback;
  }
};
export const writeNumber = (key: string, v: number) => {
  try {
    localStorage.setItem(key, String(v));
  } catch {
    /* not remembered */
  }
};

/** Drags a vertical separator; `onMove` gets the pointer's x. */
export function dragX(e: React.PointerEvent, onMove: (x: number) => void, onEnd: () => void) {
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

/** The grid with the floating canvases over it (and `floating`, more windows over it). */
export function SheetCanvases({ env, children, floating }: { env: CanvasEnv; children: ReactNode; floating?: ReactNode }) {
  const ctx = useCanvasContext(env);
  const floats = canvasesOf(env.sheet).filter((c) => placeOf(c) === 'float' && !c.closed);
  return (
    <div className="sheet-body">
      <div className="sheet-grid">{children}</div>
      {floats.map((spec, i) => (
        <FloatingCanvas key={spec.id} id={spec.id} index={i}>
          {(grab, grow) => <CanvasFrameIn env={env} ctx={ctx} spec={spec} place="float" onGrab={grab} grow={grow} />}
        </FloatingCanvas>
      ))}
      {floating}
    </div>
  );
}

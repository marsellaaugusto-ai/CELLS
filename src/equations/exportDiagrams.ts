import type { Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import { formatValue } from '../engine/format';
import { buildDag, type Dag, type DagCell } from './dag';
import { caption, checkDag, fileName, safeFileName, summaryCsv, type Caption, type Check } from './report';
import { nextFrames, PALETTES, rasterize, summaryPages, toPng, withCaption, type SummaryRow } from './snapshot';
import { makePdf } from './pdf';
// FormulaDAG (wigglystuff, MIT): see src/vendor/formula-dag/LICENSE.
import { render as renderFormulaDag } from '../vendor/formula-dag/formula-dag.js';
import dagCss from '../vendor/formula-dag/formula-dag.css?inline';

type Theme = 'light' | 'dark';

export interface Mounted {
  shadow: ShadowRoot;
  model: { get(key: string): unknown; set(key: string, value: unknown): void };
  /** Resolves once the diagram is laid out, with its fonts, and its arrows drawn. */
  ready: Promise<void>;
  dispose(): void;
}

/**
 * Draws a diagram with FormulaDAG inside `slot`. Like in a notebook, the widget lives in its own
 * shadow root: its styles stay inside and its theme watcher doesn't see the app's own changes.
 */
export function mountDag(
  slot: HTMLElement,
  dag: Dag,
  opts: { theme: Theme; dashes: Record<string, string>; onBuild?(relayoutSoon: () => void): void; onSelect?(cell: DagCell): void },
): Mounted {
  const host = document.createElement('div');
  slot.replaceChildren(host);
  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = dagCss;
  const el = document.createElement('div');
  shadow.append(style, el);

  let built!: () => void;
  const firstBuild = new Promise<void>((done) => (built = done));
  const state: Record<string, unknown> = {
    ...dag.state,
    theme: opts.theme,
    edge_dash: opts.dashes,
    on_build: (relayoutSoon: () => void) => {
      opts.onBuild?.(relayoutSoon);
      built();
    },
  };
  const listeners: Record<string, (() => void)[]> = {};
  const fire = (key: string) => (listeners[`change:${key}`] ?? []).slice().forEach((cb) => cb());
  const model = {
    get: (key: string) => state[key],
    set: (key: string, value: unknown) => {
      state[key] = value;
      if (key === 'values') {
        // A dragged number: recalculate with Cells' engine on the cells in the diagram.
        const r = dag.recompute(value as Record<string, number>);
        state.outputs = r.outputs;
        state.output_errors = r.errors;
        fire('values');
        fire('outputs');
        fire('output_errors');
        return;
      }
      if (key === 'dragging' && !value) state.committed_outputs = state.outputs;
      if (key === 'selected' && value && dag.formulaCell[value as string]) opts.onSelect?.(dag.formulaCell[value as string]);
      fire(key);
    },
    save_changes: () => {},
    on: (event: string, cb: () => void) => void (listeners[event] ||= []).push(cb),
    off: (event: string, cb: () => void) => void (listeners[event] = (listeners[event] ?? []).filter((f) => f !== cb)),
  };
  let cleanup: (() => void) | undefined;
  let gone = false;
  void Promise.resolve(renderFormulaDag({ model, el })).then((fn: unknown) => {
    if (gone && typeof fn === 'function') fn();
    else cleanup = fn as () => void;
  });
  // FormulaDAG lays the arrows out again 80 and 400 ms after it starts, and when fonts arrive.
  const ready = firstBuild
    .then(() => document.fonts?.ready)
    .then(() => new Promise((done) => setTimeout(done, 480)))
    .then(() => nextFrames(2));
  return {
    shadow,
    model,
    ready,
    dispose: () => {
      gone = true;
      cleanup?.();
    },
  };
}

const where = (wb: Workbook, cell: DagCell, from?: DagCell) => {
  const sheet = wb.sheets.find((s) => s.id === cell.sheetId);
  return from && from.sheetId === cell.sheetId ? cell.key : `${sheet?.name ?? '?'}!${cell.key}`;
};

/** The caption for a diagram (or one of its formulas) and what was checked. */
export function describe(wb: Workbook, evaluation: Evaluation, dag: Dag, cell: DagCell, only?: string): { c: Caption; check: Check; place: string; raw: string; result: string } {
  const sheet = wb.sheets.find((s) => s.id === cell.sheetId);
  const data = sheet?.cells[cell.key];
  const full = checkDag(dag, evaluation);
  const check: Check = only
    ? { total: 1, errors: full.errors.filter((e) => e.cell.key === cell.key && e.cell.sheetId === cell.sheetId), approx: full.approx.filter((a) => a.key === cell.key && a.sheetId === cell.sheetId) }
    : full;
  const place = where(wb, cell);
  const raw = data?.raw ?? '';
  const result = formatValue(evaluation.values[cell.sheetId]?.[cell.key] ?? null, data?.fmt) || '(vacío)';
  return { c: caption({ book: wb.name, where: place, raw, result, check, name: (x) => where(wb, x, cell) }), check, place, raw, result };
}

const SCALE = 2;

/** The diagram on screen, for the export buttons. */
let live: { shadow: ShadowRoot; dag: Dag; root: DagCell } | null = null;
export const setLive = (v: typeof live) => void (live = v);
export const hasLive = () => !!live;

/** The zoom at which the diagram on screen fills the width of its box (null if none is shown). */
export function fitZoom(): number | null {
  const board = live?.shadow.querySelector<HTMLElement>('.formula-dag__board');
  const box = document.querySelector<HTMLElement>('.dag-zoom');
  if (!board || !box || !board.offsetWidth) return null;
  return (box.clientWidth - 24) / board.offsetWidth;
}

/** The box around the equations, the arrows and the data chips. */
function drawnArea(root: HTMLElement): DOMRect | null {
  const parts = root.querySelectorAll('.formula-dag__card, .formula-dag__chip, svg path, svg polygon, svg line');
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  parts.forEach((n) => {
    const k = n.getBoundingClientRect();
    if (!k.width && !k.height) return;
    l = Math.min(l, k.left);
    t = Math.min(t, k.top);
    r = Math.max(r, k.right);
    b = Math.max(b, k.bottom);
  });
  return Number.isFinite(l) ? new DOMRect(l, t, r - l, b - t) : null;
}

/** A picture of a diagram on the page (all of it, or the card of one formula) with its caption. */
export async function canvasOf(shadow: ShadowRoot, info: Caption, theme: Theme, formula?: string): Promise<HTMLCanvasElement> {
  const root = shadow.querySelector<HTMLElement>('.formula-dag');
  if (!root) throw new Error('No hay un esquema para exportar.');
  const card = formula ? shadow.querySelector<HTMLElement>(`.formula-dag__card[data-node="${CSS.escape(formula)}"]`) : null;
  // Just the drawing (or the card), not the empty width of the panel around it, nor the Reset button.
  const area = card ? card.getBoundingClientRect() : drawnArea(root);
  const picture = await rasterize(root, { crop: area ?? undefined, pad: card ? 10 : 16, scale: SCALE, hide: card ? '.formula-dag__edges' : undefined });
  return withCaption(picture, info, PALETTES[theme], SCALE);
}

export type Format = 'png' | 'pdf';

/** Downloads the diagram on screen (all of it, or one formula's card) as a PNG or a one-page PDF. */
export async function exportPicture(wb: Workbook, evaluation: Evaluation, theme: Theme, formula?: string, format: Format = 'png'): Promise<void> {
  if (!live) throw new Error('No hay un esquema en pantalla: elegí una celda con fórmula.');
  const { shadow, dag, root } = live;
  const cell = formula ? dag.formulaCell[formula] : root;
  if (!cell) throw new Error('No se encontró la celda de esa ecuación.');
  const d = describe(wb, evaluation, dag, cell, formula);
  const sheetName = wb.sheets.find((s) => s.id === cell.sheetId)?.name ?? '';
  const canvas = await canvasOf(shadow, d.c, theme, formula);
  const name = safeFileName(`${formula ? 'Ecuacion' : 'Esquema'} ${sheetName} ${cell.key}.${format}`);
  const blob = format === 'pdf' ? await makePdf([canvas], `${wb.name} · ${d.place}`) : await toPng(canvas);
  const { download } = await import('../model/csv');
  await download(name, blob, format === 'pdf' ? 'application/pdf' : 'image/png');
}

/** The whole diagram on screen as a picture with its caption (to place it in the sheet). */
export async function diagramCanvas(wb: Workbook, evaluation: Evaluation, theme: Theme): Promise<HTMLCanvasElement> {
  if (!live) throw new Error('No hay un esquema en pantalla: elegí una celda con fórmula.');
  const { shadow, dag, root } = live;
  return canvasOf(shadow, describe(wb, evaluation, dag, root).c, theme);
}

/**
 * The diagram of each cell as a PNG, in a ZIP with a summary table (resumen.csv) saying which
 * ones calculate without errors. Each diagram is drawn off screen, one after the other.
 */
export async function exportMany(
  wb: Workbook,
  evaluation: Evaluation,
  cells: DagCell[],
  opts: { depth: number; theme: Theme; dashes: Record<string, string>; width: number; format?: Format; onProgress?(done: number, total: number): void; cancelled?(): boolean },
): Promise<{ file: Blob; ok: number; failed: number; skipped: number }> {
  const format = opts.format ?? 'png';
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const pages: HTMLCanvasElement[] = [];
  const rows: Parameters<typeof summaryCsv>[0] = [];
  const stage = document.createElement('div');
  // Off screen but laid out (a hidden element has no size to measure).
  stage.style.cssText = `position:fixed;left:-30000px;top:0;width:${Math.max(480, opts.width)}px;pointer-events:none;`;
  document.body.appendChild(stage);
  let skipped = 0;
  try {
    for (let i = 0; i < cells.length; i++) {
      if (opts.cancelled?.()) break;
      opts.onProgress?.(i, cells.length);
      const cell = cells[i];
      const dag = buildDag(wb, evaluation.values, cell, { depth: opts.depth, maxFormulas: 30, spills: evaluation.spills });
      if (!dag) {
        skipped++;
        continue;
      }
      const m = mountDag(stage, dag, { theme: opts.theme, dashes: opts.dashes });
      try {
        await m.ready;
        const d = describe(wb, evaluation, dag, cell);
        const sheetName = wb.sheets.find((s) => s.id === cell.sheetId)?.name ?? '';
        const file = fileName(i, cells.length, sheetName, cell.key);
        const canvas = await canvasOf(m.shadow, d.c, opts.theme);
        if (format === 'pdf') pages.push(canvas);
        else zip.file(file, await toPng(canvas));
        rows.push({ file, where: d.place, formula: d.raw, result: d.result, c: d.c, check: d.check });
      } finally {
        m.dispose();
        stage.replaceChildren();
      }
    }
  } finally {
    stage.remove();
  }
  opts.onProgress?.(cells.length, cells.length);
  const failed = rows.filter((r) => r.c.status === 'error').length;
  if (format === 'pdf') {
    const summary: SummaryRow[] = rows.map((r) => ({ where: r.where, formula: r.formula, result: r.result, status: r.c.status, detail: r.c.detail }));
    const d = new Date();
    const stamp = `Exportado el ${d.toLocaleDateString('es-AR')} a las ${d.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} con Cells`;
    const front = summaryPages(`${wb.name}: verificación de fórmulas`, summary, stamp, PALETTES[opts.theme]);
    return { file: await makePdf([...front, ...pages], `${wb.name}: verificación de fórmulas`), ok: rows.length - failed, failed, skipped };
  }
  zip.file('resumen.csv', summaryCsv(rows));
  return { file: await zip.generateAsync({ type: 'blob' }), ok: rows.length - failed, failed, skipped };
}

import type { Workbook } from '../model/types';
import type { Evaluation } from '../engine/evaluate';
import { formatValue } from '../engine/format';
import { buildDag, type Dag, type DagCell } from './dag';
import { caption, checkDag, fileName, safeFileName, summaryCsv, type Caption, type Check } from './report';
import { PALETTES, rasterize, summaryPages, svgOf, toPng, withCaption, type SummaryRow } from './snapshot';
import { motorModel } from './motorModel';
import { glossaryRows, valueTexts } from './cardDetail';
import { loadKatex, texToHtml } from '../notation/katex';
import { makePdf } from './pdf';
import { mountMotor, readLook } from './motorMount';
import { texStyle } from './texStyle';

type Theme = 'light' | 'dark';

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

/** The diagram on screen, for the export buttons: its .me-esquema element. */
let live: { el: HTMLElement; dag: Dag; root: DagCell } | null = null;
export const setLive = (v: typeof live) => void (live = v);
export const hasLive = () => !!live;

const drawing = (el: HTMLElement) => (el.matches('.me-esquema') ? el : el.querySelector<HTMLElement>('.me-esquema'));

/** The zoom at which the diagram on screen fills the width of its box (null if none is shown). */
export function fitZoom(): number | null {
  const board = live && drawing(live.el);
  const box = document.querySelector<HTMLElement>('.dag-zoom');
  if (!board || !box || !board.offsetWidth) return null;
  return (box.clientWidth - 24) / board.offsetWidth;
}

/** The box around the cards, the data pills and the cables. */
function drawnArea(root: HTMLElement): DOMRect | null {
  const parts = root.querySelectorAll('.me-nodo, .me-cables path');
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
export async function canvasOf(el: HTMLElement, info: Caption, theme: Theme, formula?: string): Promise<HTMLCanvasElement> {
  const root = drawing(el);
  if (!root) throw new Error('No hay un esquema para exportar.');
  const card = formula ? root.querySelector<HTMLElement>(`.me-tarjeta[data-id="${CSS.escape(formula)}"]`) : null;
  // Just the drawing (or the card), not the empty width of the panel around it.
  const area = card ? card.getBoundingClientRect() : drawnArea(root);
  const picture = await rasterize(root, { crop: area ?? undefined, pad: card ? 10 : 16, scale: SCALE, hide: card ? '.me-cables, .me-puertos' : undefined });
  return withCaption(picture, info, PALETTES[theme], SCALE);
}

export type Format = 'png' | 'pdf';

/** Downloads the diagram on screen (all of it, or one formula's card) as a PNG or a one-page PDF. */
export async function exportPicture(wb: Workbook, evaluation: Evaluation, theme: Theme, formula?: string, format: Format = 'png'): Promise<void> {
  if (!live) throw new Error('No hay un esquema en pantalla: elegí una celda con fórmula.');
  const { el, dag, root } = live;
  const cell = formula ? dag.formulaCell[formula] : root;
  if (!cell) throw new Error('No se encontró la celda de esa ecuación.');
  const d = describe(wb, evaluation, dag, cell, formula);
  const sheetName = wb.sheets.find((s) => s.id === cell.sheetId)?.name ?? '';
  const canvas = await canvasOf(el, d.c, theme, formula);
  const name = safeFileName(`${formula ? 'Ecuacion' : 'Esquema'} ${sheetName} ${cell.key}.${format}`);
  const blob = format === 'pdf' ? await makePdf([canvas], `${wb.name} · ${d.place}`) : await toPng(canvas);
  const { download } = await import('../model/csv');
  await download(name, blob, format === 'pdf' ? 'application/pdf' : 'image/png');
}

/** Downloads the diagram on screen as an SVG file (vector: it can be enlarged without blur). */
export async function exportSvg(wb: Workbook): Promise<void> {
  if (!live) throw new Error('No hay un esquema en pantalla: elegí una celda con fórmula.');
  const root = drawing(live.el);
  if (!root) throw new Error('No hay un esquema para exportar.');
  const { svg } = await svgOf(root, { crop: drawnArea(root) ?? undefined, pad: 16 });
  const sheetName = wb.sheets.find((s) => s.id === live!.root.sheetId)?.name ?? '';
  const { download } = await import('../model/csv');
  await download(safeFileName(`Esquema ${sheetName} ${live.root.key}.svg`), new Blob([svg], { type: 'image/svg+xml' }), 'image/svg+xml');
}

/** Rows of the glossary on each page. */
const GLOSSARY_ROWS = 26;

/**
 * Downloads the glossary of the diagram on screen as a PDF to print: every symbol, what it is,
 * its cell and its value. Always on white paper.
 */
export async function exportGlossary(wb: Workbook, evaluation: Evaluation): Promise<void> {
  if (!live) throw new Error('No hay un esquema en pantalla: elegí una celda con fórmula.');
  const { dag, root } = live;
  const model = motorModel(dag);
  const text = (name: string) => {
    const c = dag.formulaCell[name];
    const v = c ? evaluation.values[c.sheetId]?.[c.key] : null;
    return typeof v === 'string' ? v : null;
  };
  const rows = glossaryRows(wb, model, valueTexts(dag, model, text), root.sheetId);
  if (!rows.length) throw new Error('El esquema no tiene símbolos para el glosario.');
  const katex = await loadKatex();
  const place = where(wb, root);
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  const KIND = { dato: 'dato', rango: 'rango', resultado: 'resultado' } as const;
  const pages: HTMLCanvasElement[] = [];
  for (let i = 0; i < rows.length; i += GLOSSARY_ROWS) {
    const part = rows.slice(i, i + GLOSSARY_ROWS);
    const sheet = document.createElement('div');
    sheet.className = 'glossary-sheet';
    sheet.innerHTML =
      `<h2>Glosario del esquema · ${esc(wb.name)} · ${esc(place)}</h2>` +
      `<p>Cada símbolo del esquema: qué es, en qué celda está y cuánto vale.${rows.length > GLOSSARY_ROWS ? ` Página ${i / GLOSSARY_ROWS + 1} de ${Math.ceil(rows.length / GLOSSARY_ROWS)}.` : ''}</p>` +
      `<table><thead><tr><th>Símbolo</th><th>Qué es</th><th>Celda</th><th>Valor</th></tr></thead><tbody>` +
      part.map((r) => `<tr><td>${texToHtml(katex, r.symbol, false)}</td><td>${esc(r.what)} <small>${KIND[r.kind]}</small></td><td>${esc(r.cell)}</td><td>${esc(r.value)}</td></tr>`).join('') +
      `</tbody></table>`;
    document.body.append(sheet);
    try {
      await document.fonts?.ready;
      pages.push(await rasterize(sheet, { scale: SCALE }));
    } finally {
      sheet.remove();
    }
  }
  const sheetName = wb.sheets.find((s) => s.id === root.sheetId)?.name ?? '';
  const { download } = await import('../model/csv');
  await download(safeFileName(`Glosario ${sheetName} ${root.key}.pdf`), await makePdf(pages, `${wb.name} · glosario`), 'application/pdf');
}

/** The whole diagram on screen as a picture with its caption (to place it in the sheet). */
export async function diagramCanvas(wb: Workbook, evaluation: Evaluation, theme: Theme): Promise<HTMLCanvasElement> {
  if (!live) throw new Error('No hay un esquema en pantalla: elegí una celda con fórmula.');
  const { el, dag, root } = live;
  return canvasOf(el, describe(wb, evaluation, dag, root).c, theme);
}

/**
 * The diagram of each cell as a PNG, in a ZIP with a summary table (resumen.csv) saying which
 * ones calculate without errors. Each diagram is drawn off screen, one after the other.
 */
export async function exportMany(
  wb: Workbook,
  evaluation: Evaluation,
  cells: DagCell[],
  opts: { depth: number; theme: Theme; dashes: string[]; width: number; format?: Format; onProgress?(done: number, total: number): void; cancelled?(): boolean },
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
      const dag = buildDag(wb, evaluation.values, cell, { depth: opts.depth, maxFormulas: 30, spills: evaluation.spills, style: texStyle() });
      if (!dag) {
        skipped++;
        continue;
      }
      const text = (name: string) => {
        const c = dag.formulaCell[name];
        const v = c ? evaluation.values[c.sheetId]?.[c.key] : null;
        return typeof v === 'string' ? v : null;
      };
      const m = mountMotor(stage, dag, { look: readLook(), dashes: opts.dashes, text, bar: false, cellValue: (sheetId, key) => evaluation.values[sheetId]?.[key] });
      try {
        await m.ready;
        const d = describe(wb, evaluation, dag, cell);
        const sheetName = wb.sheets.find((s) => s.id === cell.sheetId)?.name ?? '';
        const file = fileName(i, cells.length, sheetName, cell.key);
        const canvas = await canvasOf(m.el, d.c, opts.theme);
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

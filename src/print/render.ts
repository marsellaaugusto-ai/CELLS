import { alignFor, codeColor, formatValue } from '../engine/format';
import { colName, inRect, toKey, type Rect } from '../model/address';
import { fontStack } from '../model/fonts';
import type { BorderSide, CellFormat, Sheet, Tint, Value } from '../model/types';
import { fillPart, splitParts } from './headerFooter';
import { colWidth, HEAD_H, HEAD_W, rowHeight, type Page, type Pagination } from './pages';
import type { Setup } from './setup';

// The pages as HTML, on white paper: each page is a box the size of the paper with the header and
// footer in the margins and a table of its cells, scaled. The same markup is shown in the preview
// and sent to the printer (where "Guardar como PDF" makes the PDF).

/** The preset tints as they look on white paper. */
const PAPER_TINTS: Record<Exclude<Tint, 'none'>, string> = {
  blue: '#dce9fb', green: '#dcf0de', teal: '#d5f1f4', orange: '#fde4d6', yellow: '#fbf1cf', red: '#f9dcdc', purple: '#ece2f8',
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const WIDTH: Record<BorderSide['style'], number> = {
  hair: 1, thin: 1, medium: 2, thick: 3, double: 3, dashed: 1, dotted: 1,
  mediumDashed: 2, dashDot: 1, mediumDashDot: 2, dashDotDot: 1, mediumDashDotDot: 2, slantDashDot: 2,
};

function border(b: BorderSide | undefined): string | null {
  if (!b) return null;
  const style = b.style === 'double' ? 'double' : /dash/i.test(b.style) ? 'dashed' : /dot|hair/i.test(b.style) ? 'dotted' : 'solid';
  return `${WIDTH[b.style]}px ${style} ${b.color ?? '#000'}`;
}

/** The inline style of a printed cell. */
export function paperStyle(v: Value, fmt: CellFormat | undefined): string {
  const css: string[] = [];
  const align = alignFor(v, fmt);
  css.push(`text-align:${align === 'right' ? 'right' : align === 'center' || align === 'centerContinuous' ? 'center' : align === 'justify' || align === 'distributed' ? 'justify' : 'left'}`);
  if (!fmt) return css.join(';');
  css.push(`vertical-align:${fmt.valign === 'top' ? 'top' : fmt.valign === 'middle' ? 'middle' : 'bottom'}`);
  const bg = fmt.fill ?? (fmt.tint && fmt.tint !== 'none' ? PAPER_TINTS[fmt.tint] : undefined);
  if (bg) css.push(`background:${bg}`);
  const color = codeColor(v, fmt.numFmtCode) ?? fmt.color;
  if (color) css.push(`color:${color}`);
  if (fmt.bold) css.push('font-weight:700');
  if (fmt.italic) css.push('font-style:italic');
  const deco = [fmt.underline && 'underline', fmt.strike && 'line-through'].filter(Boolean).join(' ');
  if (deco) css.push(`text-decoration:${deco}`);
  if (fmt.fontSize) css.push(`font-size:${fmt.fontSize}pt`);
  if (fmt.fontFamily) css.push(`font-family:${fontStack(fmt.fontFamily)}`);
  if (fmt.wrap) css.push('white-space:normal');
  for (const side of ['top', 'right', 'bottom', 'left'] as const) {
    const b = border(fmt.border?.[side]);
    if (b) css.push(`border-${side}:${b}`);
  }
  return css.join(';');
}

/** A cell's printed text: the value as formatted, with its unit. */
export function paperText(v: Value, fmt: CellFormat | undefined): string {
  const t = formatValue(v, fmt);
  return typeof v === 'number' && fmt?.unit ? `${t} ${fmt.unit}` : t;
}

export interface RenderInput {
  sheet: Sheet;
  values: Record<string, Value>;
  setup: Setup;
  pag: Pagination;
  book: string;
  now?: Date;
}

function pageTable(p: Page, { sheet, values, setup }: RenderInput): string {
  const rows = [...p.titleRows, ...p.rows];
  const cols = [...p.titleCols, ...p.cols];
  const merges = sheet.layout?.merges ?? [];
  const covered = new Set<string>();
  const span = new Map<string, { rs: number; cs: number; from: string }>();
  for (const m of merges) {
    const mr = rows.filter((r) => r >= m.r0 && r <= m.r1);
    const mc = cols.filter((c) => c >= m.c0 && c <= m.c1);
    if (!mr.length || !mc.length) continue;
    span.set(toKey(mr[0], mc[0]), { rs: mr.length, cs: mc.length, from: toKey(m.r0, m.c0) });
    for (const r of mr) for (const c of mc) if (r !== mr[0] || c !== mc[0]) covered.add(toKey(r, c));
  }
  const mergeOf = (r: number, c: number): Rect | undefined => merges.find((m) => inRect(m, r, c));
  const filled = (r: number, c: number) => {
    const v = values[toKey(r, c)];
    return v !== null && v !== undefined && v !== '';
  };

  const out: string[] = [];
  out.push('<table class="pp-table"><colgroup>');
  if (setup.headings) out.push(`<col style="width:${HEAD_W}px">`);
  for (const c of cols) out.push(`<col style="width:${colWidth(sheet, c)}px">`);
  out.push('</colgroup>');
  if (setup.headings) {
    out.push(`<tr style="height:${HEAD_H}px"><th class="pp-head"></th>`);
    for (const c of cols) out.push(`<th class="pp-head">${colName(c)}</th>`);
    out.push('</tr>');
  }
  for (const r of rows) {
    out.push(`<tr style="height:${rowHeight(sheet, r)}px">`);
    if (setup.headings) out.push(`<th class="pp-head">${r + 1}</th>`);
    for (const [j, c] of cols.entries()) {
      const key = toKey(r, c);
      if (covered.has(key)) continue;
      const sp = span.get(key);
      // A merged block cut by the page edge keeps its format; its text shows where it starts.
      const from = sp?.from ?? key;
      const cell = sheet.cells[from];
      const v = sp && from !== key ? null : values[key] ?? null;
      const fmt = cell?.fmt;
      let style = paperStyle(v, fmt);
      // Text spills into empty cells to its right, as in Excel; numbers stay in their cell.
      const next = cols[j + 1];
      const spill = typeof v === 'string' && !fmt?.wrap && !sp && next !== undefined && !filled(r, next) && !mergeOf(r, next);
      if (spill) style += ';overflow:visible';
      // A long text in a merged block (a note across the sheet) wraps inside the page.
      if (sp && typeof v === 'string' && !fmt?.fill) style += ';white-space:normal';
      const attrs = [sp && sp.rs > 1 ? ` rowspan="${sp.rs}"` : '', sp && sp.cs > 1 ? ` colspan="${sp.cs}"` : ''].join('');
      const text = v === null ? '' : esc(paperText(v, fmt));
      out.push(`<td${attrs} style="${style}">${spill ? `<span class="pp-spill">${text}</span>` : text}</td>`);
    }
    out.push('</tr>');
  }
  out.push('</table>');
  return out.join('');
}

/** The pictures (charts and others) whose corner falls on this page, placed over its table. */
function pageImages(p: Page, first: boolean, { sheet, setup }: RenderInput): string {
  const rows = [...p.titleRows, ...p.rows];
  const cols = [...p.titleCols, ...p.cols];
  const out: string[] = [];
  for (const img of sheet.layout?.images ?? []) {
    const ri = rows.indexOf(img.at.r), ci = cols.indexOf(img.at.c);
    if (ri < 0 || ci < 0) continue;
    // One anchored in the repeated titles is printed once, on the first page.
    if (!first && (p.titleRows.includes(img.at.r) || p.titleCols.includes(img.at.c))) continue;
    const x = (setup.headings ? HEAD_W : 0) + cols.slice(0, ci).reduce((s, c) => s + colWidth(sheet, c), 0) + (img.dx ?? 0);
    const y = (setup.headings ? HEAD_H : 0) + rows.slice(0, ri).reduce((s, r) => s + rowHeight(sheet, r), 0) + (img.dy ?? 0);
    out.push(`<img class="pp-img" alt="${esc(img.title ?? '')}" src="${img.src}" style="left:${x}px;top:${y}px;width:${img.w}px;height:${img.h}px">`);
  }
  return out.join('');
}

function band(code: string, page: number, input: RenderInput, cls: string, at: string): string {
  if (!code) return '';
  const parts = splitParts(code);
  const f = { page, pages: input.pag.pages.length + input.setup.firstPage - 1, sheet: input.sheet.name, book: input.book, now: input.now ?? new Date() };
  const cell = (t: string, side: string) => `<span class="pp-${side}">${esc(fillPart(t, f))}</span>`;
  return `<div class="${cls}" style="${at}">${cell(parts.left, 'l')}${cell(parts.center, 'c')}${cell(parts.right, 'r')}</div>`;
}

/** Every page, as HTML (without the document around it). */
export function renderPages(input: RenderInput): string[] {
  const { setup, pag } = input;
  const m = setup.margins;
  const IN = 96;
  return pag.pages.map((p, i) => {
    const page = setup.firstPage + i;
    const rows = [...p.titleRows, ...p.rows];
    const cols = [...p.titleCols, ...p.cols];
    const w = cols.reduce((s, c) => s + colWidth(input.sheet, c), 0) + (setup.headings ? HEAD_W : 0);
    const h = rows.reduce((s, r) => s + rowHeight(input.sheet, r), 0) + (setup.headings ? HEAD_H : 0);
    const left = m.left * IN + (setup.centerH ? Math.max(0, (pag.boxW - w * pag.scale) / 2) : 0);
    const top = m.top * IN + (setup.centerV ? Math.max(0, (pag.boxH - h * pag.scale) / 2) : 0);
    return [
      `<section class="pp-page${setup.gridLines ? ' pp-grid' : ''}" style="width:${pag.paperW}px;height:${pag.paperH}px">`,
      band(setup.header, page, input, 'pp-band', `top:${m.header * IN}px;left:${m.left * IN}px;right:${m.right * IN}px`),
      `<div class="pp-box" style="left:${left}px;top:${top}px;width:${w}px;height:${h}px;transform:scale(${pag.scale})">`,
      pageTable(p, input),
      pageImages(p, i === 0, input),
      '</div>',
      band(setup.footer, page, input, 'pp-band', `bottom:${m.footer * IN}px;left:${m.left * IN}px;right:${m.right * IN}px`),
      '</section>',
    ].join('');
  });
}

/** The paper's look, shared by the preview (inside .pp-sheet) and the printed document. */
export const PAPER_CSS = `
.pp-page { position: relative; background: #fff; color: #000; overflow: hidden; box-sizing: border-box; font-family: Calibri, Carlito, 'Segoe UI', Arial, sans-serif; font-size: 11pt; --sans: Calibri, Carlito, 'Segoe UI', Arial, sans-serif; }
.pp-box { position: absolute; transform-origin: 0 0; }
.pp-table { border-collapse: collapse; table-layout: fixed; width: 100%; }
.pp-table td { padding: 0 3px; white-space: nowrap; overflow: hidden; vertical-align: bottom; line-height: 1.2; }
.pp-grid .pp-table td { border: 1px solid #c8c8c8; }
.pp-spill { position: relative; z-index: 1; }
.pp-head { background: #eef0f3; color: #555; font-weight: 400; font-size: 9pt; text-align: center; border: 1px solid #c8c8c8; }
.pp-img { position: absolute; }
.pp-band { position: absolute; display: grid; grid-template-columns: 1fr auto 1fr; gap: 12px; font-size: 9pt; color: #333; }
.pp-band .pp-c { text-align: center; }
.pp-band .pp-r { text-align: right; }
`;

/** A whole document to print: the pages one after the other, each on its own sheet of paper. */
export function printDocument(input: RenderInput, title: string): string {
  const { setup } = input;
  const size = `${setup.paper.css} ${setup.landscape ? 'landscape' : 'portrait'}`;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
@page { size: ${size}; margin: 0; }
html, body { margin: 0; padding: 0; background: #fff; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.pp-page { page-break-after: always; break-after: page; }
.pp-page:last-child { page-break-after: auto; break-after: auto; }
${PAPER_CSS}
</style></head><body>${renderPages(input).join('')}</body></html>`;
}

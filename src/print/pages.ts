import { colName, parseKey, type Rect } from '../model/address';
import { filteredRows } from '../model/autoFilter';
import { parseRange } from '../model/charts';
import type { Sheet, Value } from '../model/types';
import type { Setup } from './setup';

// Cutting the sheet into pages, as Excel does: the printable part of the paper (inside the margins)
// is filled with whole columns and rows, the title rows and columns repeat on each page, and the
// scale is either fixed or the largest (up to 100 %) that fits the pages asked for.

export const PX_PER_IN = 96;
/** Default sizes on paper: the screen's column width, Excel's 15-point row. */
export const PRINT_COL_W = 112;
export const PRINT_ROW_H = 20;
/** Room for the row numbers and column letters, when printed. */
export const HEAD_W = 34;
export const HEAD_H = 18;

export interface Page {
  /** Rows and columns repeated on every page (titles), then the page's own. */
  titleRows: number[];
  titleCols: number[];
  rows: number[];
  cols: number[];
}

export interface Pagination {
  /** Paper drawn at this fraction of the sheet's size. */
  scale: number;
  pages: Page[];
  /** Pages across and down for each printed area (the first one when there are several). */
  across: number;
  down: number;
  /** Paper size and printable box, in CSS pixels. */
  paperW: number;
  paperH: number;
  boxW: number;
  boxH: number;
}

export const colWidth = (sheet: Sheet, c: number) => sheet.layout?.colWidths?.[c] ?? PRINT_COL_W;
export const rowHeight = (sheet: Sheet, r: number) => sheet.layout?.rowHeights?.[r] ?? PRINT_ROW_H;

/** The block with anything to print: values, fills and borders, merged blocks. */
export function usedRect(sheet: Sheet): Rect | null {
  let r0 = Infinity, c0 = Infinity, r1 = -1, c1 = -1;
  const take = (r: number, c: number) => {
    r0 = Math.min(r0, r); c0 = Math.min(c0, c); r1 = Math.max(r1, r); c1 = Math.max(c1, c);
  };
  for (const [k, cell] of Object.entries(sheet.cells)) {
    const f = cell.fmt;
    if (cell.raw !== '' || f?.fill || f?.border || (f?.tint && f.tint !== 'none')) {
      const { r, c } = parseKey(k);
      take(r, c);
    }
  }
  // A merged block counts whole when it is painted or framed; one that only lets a long title read
  // across the sheet (22 columns in Cells' examples) shouldn't widen the paper.
  for (const m of sheet.layout?.merges ?? []) {
    const f = sheet.cells[`${colName(m.c0)}${m.r0 + 1}`]?.fmt;
    if (!(f?.fill || f?.border || (f?.tint && f.tint !== 'none'))) continue;
    take(m.r0, m.c0);
    take(m.r1, m.c1);
  }
  return r1 < 0 ? null : { r0, c0, r1, c1 };
}

/** "1:2" or "$1:$3" → rows (0-based); "A:B" → columns. */
export function lineSpan(text: string, kind: 'rows' | 'cols'): number[] {
  const m = kind === 'rows' ? /^\s*\$?(\d+)\s*(?::\s*\$?(\d+))?\s*$/.exec(text) : /^\s*\$?([A-Za-z]{1,3})\s*(?::\s*\$?([A-Za-z]{1,3}))?\s*$/.exec(text);
  if (!m) return [];
  const at = (s: string) => (kind === 'rows' ? Number(s) - 1 : parseKey(`${s.toUpperCase()}1`).c);
  const a = at(m[1]), b = at(m[2] ?? m[1]);
  if (a < 0 || b < 0) return [];
  const out: number[] = [];
  for (let i = Math.min(a, b); i <= Math.max(a, b) && out.length < 50; i++) out.push(i);
  return out;
}

/** The blocks to print: the print area (several, separated by commas) or the used block. */
export function areasOf(sheet: Sheet, setup: Setup): Rect[] {
  const parts = setup.area.split(/[,;]/).map((s) => s.replace(/^.*!/, '').trim()).filter(Boolean);
  const rects = parts.map((p) => parseRange(p.replace(/\$/g, ''))).filter((r): r is Rect => !!r);
  if (rects.length) return rects;
  const used = usedRect(sheet);
  return used ? [used] : [];
}

/** Cuts runs of sizes into chunks that fit `room` (at least one item each). */
function chunks(items: number[], size: (i: number) => number, room: number): number[][] {
  const out: number[][] = [];
  let cur: number[] = [];
  let used = 0;
  for (const i of items) {
    const s = size(i);
    if (cur.length && used + s > room) {
      out.push(cur);
      cur = [];
      used = 0;
    }
    cur.push(i);
    used += s;
  }
  if (cur.length) out.push(cur);
  return out;
}

export function paginate(sheet: Sheet, values: Record<string, Value>, setup: Setup): Pagination {
  const { paper, landscape, margins: m } = setup;
  const paperW = (landscape ? paper.h : paper.w) * PX_PER_IN;
  const paperH = (landscape ? paper.w : paper.h) * PX_PER_IN;
  const boxW = Math.max(PX_PER_IN, paperW - (m.left + m.right) * PX_PER_IN);
  const boxH = Math.max(PX_PER_IN, paperH - (m.top + m.bottom) * PX_PER_IN);

  const hiddenR = new Set(sheet.layout?.hiddenRows ?? []);
  const hiddenC = new Set(sheet.layout?.hiddenCols ?? []);
  for (const r of filteredRows(sheet, values, sheet.layout?.autoFilter)) hiddenR.add(r);
  const titleRows = lineSpan(setup.titleRows, 'rows').filter((r) => !hiddenR.has(r));
  const titleCols = lineSpan(setup.titleCols, 'cols').filter((c) => !hiddenC.has(c));
  const cw = (c: number) => colWidth(sheet, c);
  const rh = (r: number) => rowHeight(sheet, r);
  const extraW = titleCols.reduce((s, c) => s + cw(c), 0) + (setup.headings ? HEAD_W : 0);
  const extraH = titleRows.reduce((s, r) => s + rh(r), 0) + (setup.headings ? HEAD_H : 0);

  const areas = areasOf(sheet, setup).map((a) => {
    const rows: number[] = [];
    const cols: number[] = [];
    for (let r = a.r0; r <= Math.min(a.r1, a.r0 + 5000); r++) if (!hiddenR.has(r) && !titleRows.includes(r)) rows.push(r);
    for (let c = a.c0; c <= Math.min(a.c1, a.c0 + 500); c++) if (!hiddenC.has(c) && !titleCols.includes(c)) cols.push(c);
    return { rows, cols };
  });

  const cut = (scale: number) =>
    areas.map(({ rows, cols }) => ({
      across: chunks(cols, cw, boxW / scale - extraW),
      down: chunks(rows, rh, boxH / scale - extraH),
    }));

  let scale = setup.scale / 100;
  if (setup.fit && areas.length) {
    const { w, h } = setup.fit;
    const sumW = Math.max(...areas.map((a) => a.cols.reduce((s, c) => s + cw(c), 0)));
    const sumH = Math.max(...areas.map((a) => a.rows.reduce((s, r) => s + rh(r), 0)));
    scale = Math.min(1, w ? (boxW * w) / (sumW + w * extraW) : 1, h ? (boxH * h) / (sumH + h * extraH) : 1);
    // Whole columns and rows can leave a page short: shrink a little until they fit.
    for (let i = 0; i < 60 && scale > 0.1; i++) {
      const c = cut(scale);
      if (c.every((a) => (!w || a.across.length <= w) && (!h || a.down.length <= h))) break;
      scale *= 0.97;
    }
    scale = Math.max(0.1, scale);
  }

  const pages: Page[] = [];
  const parts = cut(scale);
  for (const { across, down } of parts) {
    const outer = setup.downFirst ? across : down;
    const inner = setup.downFirst ? down : across;
    for (const a of outer)
      for (const b of inner) {
        const [cols, rows] = setup.downFirst ? [a, b] : [b, a];
        pages.push({ titleRows, titleCols, rows, cols });
      }
  }
  return { scale, pages, across: parts[0]?.across.length ?? 0, down: parts[0]?.down.length ?? 0, paperW, paperH, boxW, boxH };
}

import { parseKey, toKey, type Rect } from '../model/address';
import type { Sheet } from '../model/types';
import { relativeForm } from '../equations/audit';
import { parseFormula } from '../equations/parse';

// A "copied block" is a run of cells holding the same formula once references are read
// relative to each cell (the R1C1 form Excel uses). Copying =C2*D2 down a column gives
// =C3*D3, =C4*D4…: one formula, written once per row. That is what lets the notation write
// Total_i = Cantidad_i · Precio_i, with i running over the rows of the block.
//
// Index convention (as in matrix algebra): i counts rows, j counts columns.

export interface Block {
  rect: Rect;
  /** The formula changes row by row: it has an index i. */
  alongRows: boolean;
  /** The formula changes column by column: it has an index j. */
  alongCols: boolean;
  /**
   * Cells inside the block that break its pattern: a different formula, or a number typed by
   * hand, with the copied formula going on after them. Usually a mistake worth a look.
   */
  breaks: string[];
}

/** How far a run is followed from the cell, each way. Enough for real sheets, cheap to check. */
const MAX_RUN = 2000;
/** At most this share of a block may break its pattern; more, and it isn't one block. */
const MAX_BREAK_SHARE = 0.15;

/** Reads (and remembers) the relative form of each formula of a sheet. */
export function relativeForms(sheet: Sheet) {
  const cache = new Map<string, string | null>();
  return (key: string): string | null => {
    if (cache.has(key)) return cache.get(key)!;
    const raw = sheet.cells[key]?.raw;
    let form: string | null = null;
    if (raw && raw.length > 1 && raw.startsWith('=')) {
      try {
        form = relativeForm(parseFormula(raw), key);
      } catch {
        form = null;
      }
    }
    cache.set(key, form);
    return form;
  };
}

type FormAt = (key: string) => string | null;

/** A cell that could stand where the copied formula should be: another formula or a number. */
const fillsIn = (sheet: Sheet, key: string) => {
  const raw = sheet.cells[key]?.raw?.trim();
  return !!raw && (raw.startsWith('=') || /^-?[\d.,]+(e-?\d+)?%?$/i.test(raw));
};

/**
 * How far the same form runs from (r, c), stepping by (dr, dc). A single odd cell with the form
 * going on right after it is stepped over and reported as a break.
 */
function run(sheet: Sheet, formAt: FormAt, form: string, r: number, c: number, dr: number, dc: number, tolerant: boolean): { n: number; breaks: string[] } {
  let n = 0;
  const breaks: string[] = [];
  const at = (k: number) => {
    const rr = r + dr * k, cc = c + dc * k;
    return rr < 0 || cc < 0 ? null : toKey(rr, cc);
  };
  while (n < MAX_RUN) {
    const next = at(n + 1);
    if (!next) break;
    if (formAt(next) === form) {
      n++;
      continue;
    }
    const after = at(n + 2);
    if (tolerant && after && formAt(after) === form && fillsIn(sheet, next)) {
      breaks.push(next);
      n += 2;
      continue;
    }
    break;
  }
  return { n, breaks };
}

function find(sheet: Sheet, key: string, formAt: FormAt, tolerant: boolean): Block | null {
  const form = formAt(key);
  if (!form) return null;
  const { r, c } = parseKey(key);
  const up = run(sheet, formAt, form, r, c, -1, 0, tolerant), down = run(sheet, formAt, form, r, c, 1, 0, tolerant);
  const back = run(sheet, formAt, form, r, c, 0, -1, tolerant), ahead = run(sheet, formAt, form, r, c, 0, 1, tolerant);
  const rows = { r0: r - up.n, r1: r + down.n };
  const cols = { c0: c - back.n, c1: c + ahead.n };
  const tall = rows.r1 > rows.r0, wide = cols.c1 > cols.c0;
  if (!tall && !wide) return null;
  const column: Block = { rect: { ...rows, c0: c, c1: c }, alongRows: true, alongCols: false, breaks: [...up.breaks, ...down.breaks] };
  const row: Block = { rect: { r0: r, r1: r, ...cols }, alongRows: false, alongCols: true, breaks: [...back.breaks, ...ahead.breaks] };

  // Both ways: a 2D block (a field, like the temperatures of a wall) if the whole rectangle
  // shares the form, but for a few breaks. Otherwise keep the longer direction.
  if (tall && wide) {
    const rect = { ...rows, ...cols };
    const breaks: string[] = [];
    let ok = true;
    for (let rr = rect.r0; rr <= rect.r1 && ok; rr++)
      for (let cc = rect.c0; cc <= rect.c1 && ok; cc++) {
        const k = toKey(rr, cc);
        if (formAt(k) === form) continue;
        if (tolerant && fillsIn(sheet, k)) breaks.push(k);
        else ok = false;
      }
    const field: Block = { rect, alongRows: true, alongCols: true, breaks };
    if (ok && withinShare(field)) return field;
    return rows.r1 - rows.r0 >= cols.c1 - cols.c0 ? column : row;
  }
  return tall ? column : row;
}

const withinShare = (b: Block) => b.breaks.length <= Math.max(1, Math.floor(blockSize(b) * MAX_BREAK_SHARE));

/** A field (2D block) is followed at most this far, so a huge sheet never stalls. */
const MAX_FIELD = 20000;

/**
 * A 2D field that flows around obstacles: every cell with the same form reachable from the
 * cell, stepping to neighbours, and the rectangle that holds them. Cells inside that rectangle
 * with something else (the car in a flow, a hot pipe in a duct) are its breaks.
 */
function field(sheet: Sheet, key: string, formAt: FormAt): Block | null {
  const form = formAt(key);
  if (!form) return null;
  const start = parseKey(key);
  const seen = new Set<string>([key]);
  const stack = [start];
  const rect = { r0: start.r, r1: start.r, c0: start.c, c1: start.c };
  while (stack.length) {
    const { r, c } = stack.pop()!;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || cc < 0) continue;
      const k = toKey(rr, cc);
      if (seen.has(k) || formAt(k) !== form) continue;
      if (seen.size >= MAX_FIELD) return null;
      seen.add(k);
      stack.push({ r: rr, c: cc });
      rect.r0 = Math.min(rect.r0, rr);
      rect.r1 = Math.max(rect.r1, rr);
      rect.c0 = Math.min(rect.c0, cc);
      rect.c1 = Math.max(rect.c1, cc);
    }
  }
  if (rect.r1 === rect.r0 || rect.c1 === rect.c0) return null; // a row or a column: not a field
  const breaks: string[] = [];
  for (let r = rect.r0; r <= rect.r1; r++)
    for (let c = rect.c0; c <= rect.c1; c++) {
      const k = toKey(r, c);
      if (seen.has(k)) continue;
      if (!fillsIn(sheet, k)) return null; // a hole of empty cells: not one field
      breaks.push(k);
    }
  return { rect, alongRows: true, alongCols: true, breaks };
}

/** The copied block a formula cell belongs to, or null if its formula is written only once. */
export function copiedBlock(sheet: Sheet, key: string, formAt: FormAt = relativeForms(sheet)): Block | null {
  const around = field(sheet, key, formAt);
  if (around && withinShare(around)) return byVariable(sheet, key, around);
  const loose = find(sheet, key, formAt, true);
  if (loose && withinShare(loose)) return byVariable(sheet, key, loose);
  const strict = find(sheet, key, formAt, false);
  return strict && byVariable(sheet, key, strict);
}

/** The nearest text above row `r` in column `c` (a few rows up), or null. */
function headerAbove(sheet: Sheet, r: number, c: number): string | null {
  for (let rr = r - 1; rr >= Math.max(0, r - 6); rr--) {
    const raw = sheet.cells[toKey(rr, c)]?.raw?.trim();
    if (!raw) continue;
    if (raw.startsWith('=') || /^-?[\d.,]+(e-?\d+)?%?$/i.test(raw)) continue;
    return raw;
  }
  return null;
}

/**
 * A 2D block whose columns have different headers is several variables copied side by side
 * (V, K_d, I, z_g, α, each copied down from its first row), not one field: it splits into the
 * column of the cell. A field (the temperatures of a plate) has no header over each column.
 */
function byVariable(sheet: Sheet, key: string, b: Block): Block {
  if (!(b.alongRows && b.alongCols)) return b;
  const heads = new Set<string>();
  for (let c = b.rect.c0; c <= b.rect.c1; c++) {
    const h = headerAbove(sheet, b.rect.r0, c);
    if (!h) return b;
    heads.add(h);
  }
  if (heads.size < 2) return b;
  const { c } = parseKey(key);
  const breaks = b.breaks.filter((k) => parseKey(k).c === c);
  return { rect: { r0: b.rect.r0, r1: b.rect.r1, c0: c, c1: c }, alongRows: true, alongCols: false, breaks };
}

/** How many cells a block holds. */
export const blockSize = (b: Block) => (b.rect.r1 - b.rect.r0 + 1) * (b.rect.c1 - b.rect.c0 + 1);

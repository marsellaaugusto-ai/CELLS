// Copy, paste and fill, as in Excel and Google Sheets:
//   • a copied formula keeps pointing to the same place relative to itself (=A1+1 pasted one row
//     down is =A2+1); a cut one moves as it is;
//   • a block pasted on a selection that is a whole number of times its size repeats to fill it;
//   • filling (the corner handle, Ctrl+D, Ctrl+R) repeats the cells it starts from, and numbers
//     in a row or column continue their series (1, 2 → 3, 4…).

import { toKey, type Rect } from '../model/address';
import { parseDelimited } from '../model/csv';
import { shiftFormula } from '../model/shift';
import { isError, type Sheet, type Value } from '../model/types';
import { rectToTsv } from './workbook';

/** What this window copied last: the text that went to the clipboard and where it came from. */
export interface Clip {
  sheetId: string;
  rect: Rect;
  cut: boolean;
  text: string;
}

export interface Block {
  r: number;
  c: number;
  rows: string[][];
}

const tidy = (t: string) => t.replace(/\r\n/g, '\n').replace(/\n$/, '');

/** Whether the pasted text is what this window copied (the system clipboard may change line ends). */
export const isOwnClip = (clip: Clip | null, text: string) => !!clip && tidy(clip.text) === tidy(text);

export function makeClip(sheet: Sheet, rect: Rect, cut: boolean): Clip {
  return { sheetId: sheet.id, rect, cut, text: rectToTsv(sheet, rect) };
}

/**
 * The cells to write when `text` is pasted on `target`. When the text is what this window
 * copied, formulas are moved with the paste (unless it was cut).
 */
export function pasteBlock(text: string, target: Rect, clip: Clip | null): Block | null {
  const rows = parseDelimited(text.replace(/\r?\n$/, ''), '\t');
  if (!rows.length) return null;
  const own = isOwnClip(clip, text) ? clip : null;
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  const th = target.r1 - target.r0 + 1, tw = target.c1 - target.c0 + 1;
  // Repeated over the selection when it holds the block a whole number of times.
  const [ny, nx] = th % h === 0 && tw % w === 0 ? [th / h, tw / w] : [1, 1];
  const out: string[][] = [];
  for (let R = 0; R < h * ny; R++) {
    const row: string[] = [];
    for (let C = 0; C < w * nx; C++) {
      const raw = rows[R % h][C % w] ?? '';
      if (!own || own.cut) row.push(raw);
      else row.push(shiftFormula(raw, target.r0 + R - (own.rect.r0 + (R % h)), target.c0 + C - (own.rect.c0 + (C % w))));
    }
    out.push(row);
  }
  return { r: target.r0, c: target.c0, rows: out };
}

const plainNumber = (raw: string) => (raw.trim() !== '' && !raw.startsWith('=') && Number.isFinite(Number(raw)) ? Number(raw) : null);

/**
 * Fills `dest` (which contains `src`) from `src`: its cells repeat, with their formulas moved;
 * a line of two or more numbers along the fill continues as a series.
 */
export function fillBlock(sheet: Sheet, src: Rect, dest: Rect): Block {
  const raw = (r: number, c: number) => sheet.cells[toKey(r, c)]?.raw ?? '';
  const h = src.r1 - src.r0 + 1, w = src.c1 - src.c0 + 1;
  const vertical = dest.r0 !== src.r0 || dest.r1 !== src.r1;
  const mod = (a: number, n: number) => ((a % n) + n) % n;
  // A series per column (filling down or up) or per row (right or left).
  const series = new Map<number, { first: number; step: number }>();
  const lines = vertical ? w : h, len = vertical ? h : w;
  if (len >= 2)
    for (let k = 0; k < lines; k++) {
      const nums = Array.from({ length: len }, (_, i) => plainNumber(vertical ? raw(src.r0 + i, src.c0 + k) : raw(src.r0 + k, src.c0 + i)));
      if (nums.every((n): n is number => n !== null)) series.set(k, { first: nums[0], step: (nums[len - 1] - nums[0]) / (len - 1) });
    }
  const rows: string[][] = [];
  for (let R = dest.r0; R <= dest.r1; R++) {
    const row: string[] = [];
    for (let C = dest.c0; C <= dest.c1; C++) {
      const sr = src.r0 + mod(R - src.r0, h), sc = src.c0 + mod(C - src.c0, w);
      const s = series.get(vertical ? C - src.c0 : R - src.r0);
      if (s && (vertical ? C >= src.c0 && C <= src.c1 : R >= src.r0 && R <= src.r1)) {
        row.push(String(+(s.first + s.step * (vertical ? R - src.r0 : C - src.c0)).toPrecision(15)));
      } else row.push(shiftFormula(raw(sr, sc), R - sr, C - sc));
    }
    rows.push(row);
  }
  return { r: dest.r0, c: dest.c0, rows };
}

/** How a value is written back as a cell's text (Pegar solo valores): text that would read as a number or a formula keeps a leading '. */
export function valueAsRaw(v: Value | undefined): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  if (isError(v)) return v.error;
  return /^[=+\-']|^\s*-?[\d.,]+\s*%?\s*$/.test(v) ? `'${v}` : v;
}

/**
 * Pegado especial of what this window copied onto `target`: its calculated values, or its cells
 * turned over (rows become columns; formulas keep pointing to the same place relative to themselves).
 */
export function specialBlock(src: Sheet, values: Record<string, Value>, clip: Clip, target: Rect, how: 'values' | 'transpose'): Block {
  const { rect } = clip;
  const h = rect.r1 - rect.r0 + 1, w = rect.c1 - rect.c0 + 1;
  const rows: string[][] = [];
  if (how === 'values') {
    for (let i = 0; i < h; i++) rows.push(Array.from({ length: w }, (_, j) => valueAsRaw(values[toKey(rect.r0 + i, rect.c0 + j)])));
  } else {
    for (let j = 0; j < w; j++)
      rows.push(
        Array.from({ length: h }, (_, i) => {
          const raw = src.cells[toKey(rect.r0 + i, rect.c0 + j)]?.raw ?? '';
          // The cell at (i, j) of the block lands at (j, i) of the target.
          return clip.cut ? raw : shiftFormula(raw, target.r0 + j - (rect.r0 + i), target.c0 + i - (rect.c0 + j));
        }),
      );
  }
  return { r: target.r0, c: target.c0, rows };
}

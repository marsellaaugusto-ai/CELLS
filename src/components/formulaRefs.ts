// The references written in a formula, with where they are in the text: the sheet shows each one
// framed in its own color while the formula is being written (as Excel and Sheets do), and the
// one being pointed at with the mouse or the arrows is the one the next pointing replaces.
import { colName, type Rect } from '../model/address';

export interface FormulaRef {
  /** Where it is in the text (end excluded). */
  from: number;
  to: number;
  /** The sheet named before it ("Hoja2!A1"), if any. */
  sheet?: string;
  rect: Rect;
  /** 0–7: the same reference written twice gets the same color. */
  color: number;
}

export const REF_COLORS = 8;
const MAX_ROW = 1048575;
const MAX_COL = 16383;

function colIndex(letters: string): number {
  let c = 0;
  for (const ch of letters.toUpperCase()) c = c * 26 + (ch.charCodeAt(0) - 64);
  return c - 1;
}

const SHEET = String.raw`(?:'((?:[^']|'')+)'|([A-Za-zÀ-ÿ_][\wÀ-ÿ.]*))!`;
const CELL = String.raw`\$?([A-Za-z]{1,3})\$?(\d{1,7})`;
const RANGE = new RegExp(String.raw`(?:${SHEET})?(?:${CELL}(?::${CELL})?|\$?([A-Za-z]{1,3}):\$?([A-Za-z]{1,3})|\$?(\d{1,7}):\$?(\d{1,7}))(?![A-Za-z0-9_.(!])`, 'y');

function rectOfMatch(m: RegExpExecArray): Rect | null {
  const [, , , c0, r0, c1, r1, colA, colB, rowA, rowB] = m;
  let rect: Rect;
  if (c0) {
    const a = { r: Number(r0) - 1, c: colIndex(c0) };
    const b = c1 ? { r: Number(r1) - 1, c: colIndex(c1) } : a;
    rect = { r0: Math.min(a.r, b.r), c0: Math.min(a.c, b.c), r1: Math.max(a.r, b.r), c1: Math.max(a.c, b.c) };
  } else if (colA) {
    const a = colIndex(colA), b = colIndex(colB);
    rect = { r0: 0, r1: MAX_ROW, c0: Math.min(a, b), c1: Math.max(a, b) };
  } else {
    const a = Number(rowA) - 1, b = Number(rowB) - 1;
    rect = { r0: Math.min(a, b), r1: Math.max(a, b), c0: 0, c1: MAX_COL };
  }
  if (rect.r0 < 0 || rect.c1 > MAX_COL || rect.r1 > MAX_ROW) return null;
  return rect;
}

/** The references of a formula (text that doesn't start with = has none). */
export function formulaRefs(text: string, names: Record<string, string> = {}): FormulaRef[] {
  if (!text.startsWith('=')) return [];
  const out: FormulaRef[] = [];
  const colors = new Map<string, number>();
  const colorOf = (id: string) => {
    if (!colors.has(id)) colors.set(id, colors.size % REF_COLORS);
    return colors.get(id)!;
  };
  const lowerNames = new Map(Object.entries(names).map(([n, ref]) => [n.toLowerCase(), ref]));
  let i = 1;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"') {
      let j = i + 1;
      while (j < text.length && !(text[j] === '"' && text[j + 1] !== '"')) j += text[j] === '"' ? 2 : 1;
      i = j + 1;
      continue;
    }
    const prev = text[i - 1] ?? '';
    if (/[A-Za-zÀ-ÿ$'_\d]/.test(ch) && !/[A-Za-z0-9_.À-ÿ$]/.test(prev)) {
      RANGE.lastIndex = i;
      const m = RANGE.exec(text);
      if (m) {
        const rect = rectOfMatch(m);
        const sheet = m[1]?.replace(/''/g, "'") ?? m[2];
        if (rect) {
          const id = `${(sheet ?? '').toLowerCase()}!${rect.r0}:${rect.c0}:${rect.r1}:${rect.c1}`;
          out.push({ from: i, to: i + m[0].length, ...(sheet ? { sheet } : {}), rect, color: colorOf(id) });
        }
        i += m[0].length;
        continue;
      }
      // A word: a defined name shows where it points; a function or anything else is skipped.
      let j = i;
      while (j < text.length && /[\wÀ-ÿ.$]/.test(text[j])) j++;
      const word = text.slice(i, j);
      const target = text[j] !== '(' && lowerNames.get(word.toLowerCase());
      if (target) {
        const inner = formulaRefs('=' + target)[0];
        if (inner) {
          const id = `${(inner.sheet ?? '').toLowerCase()}!${inner.rect.r0}:${inner.rect.c0}:${inner.rect.r1}:${inner.rect.c1}`;
          out.push({ from: i, to: j, ...(inner.sheet ? { sheet: inner.sheet } : {}), rect: inner.rect, color: colorOf(id) });
        }
      }
      i = Math.max(j, i + 1);
      continue;
    }
    i++;
  }
  return out;
}

/** The address of a block, as a pointing click or drag writes it: B2, or B2:D5. */
export function refText(rect: Rect): string {
  const a = colName(rect.c0) + (rect.r0 + 1);
  return rect.r0 === rect.r1 && rect.c0 === rect.c1 ? a : `${a}:${colName(rect.c1)}${rect.r1 + 1}`;
}

/** The references that belong to a sheet: those without a sheet name, or naming it. */
export function onSheet(refs: FormulaRef[], sheetName: string, isHome: boolean): FormulaRef[] {
  const name = sheetName.toLowerCase();
  return refs.filter((r) => (r.sheet ? r.sheet.toLowerCase() === name : isHome));
}

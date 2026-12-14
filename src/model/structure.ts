// Inserting and deleting rows and columns, as Excel does: every formula in the book that points
// at the sheet follows (absolute $ references too), a range that the change falls inside grows or
// shrinks, and a reference to something deleted becomes #REF!. The rest of the sheet that keeps
// cell addresses (sizes, merges, groups, frozen panes, charts, canvases, exercise answers, names,
// the variable dictionary) moves the same way.

import { colName, parseKey, toKey, type Rect } from './address';
import { SHEET_LIMITS, type Sheet, type Workbook } from './types';
import { moveImages } from './images';
import { moveFilter } from './autoFilter';
import { moveConditional } from './condStructure';

export interface StructureChange {
  sheetId: string;
  axis: 'row' | 'col';
  kind: 'insert' | 'delete';
  /** The first row/column (0-based) inserted before, or deleted. */
  at: number;
  count: number;
}

/** Where index i goes, or null when it is deleted. */
export function moveIndex(i: number, ch: StructureChange): number | null {
  if (ch.kind === 'insert') return i >= ch.at ? i + ch.count : i;
  const end = ch.at + ch.count - 1;
  if (i < ch.at) return i;
  if (i > end) return i - ch.count;
  return null;
}

/** A span [a, b] after the change: grows when rows are inserted inside it, shrinks when deleted; null when all of it goes. */
export function moveSpan(a: number, b: number, ch: StructureChange): [number, number] | null {
  if (ch.kind === 'insert') return [a >= ch.at ? a + ch.count : a, b >= ch.at ? b + ch.count : b];
  const end = ch.at + ch.count - 1;
  const na = a < ch.at ? a : a > end ? a - ch.count : ch.at;
  const nb = b < ch.at ? b : b > end ? b - ch.count : ch.at - 1;
  return nb < na ? null : [na, nb];
}

export function moveRect(r: Rect, ch: StructureChange): Rect | null {
  const span = ch.axis === 'row' ? moveSpan(r.r0, r.r1, ch) : moveSpan(r.c0, r.c1, ch);
  if (!span) return null;
  return ch.axis === 'row' ? { ...r, r0: span[0], r1: span[1] } : { ...r, c0: span[0], c1: span[1] };
}

function colIndex(letters: string): number {
  let c = 0;
  for (const ch of letters.toUpperCase()) c = c * 26 + (ch.charCodeAt(0) - 64);
  return c - 1;
}

const SHEET = /('(?:[^']|'')+'|[A-Za-z_À-ɏ][\w.À-ɏ]*)!/y;
const CELL = /(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?![A-Za-z0-9_.(!])/y;
const unquote = (s: string) => (s.startsWith("'") ? s.slice(1, -1).replace(/''/g, "'") : s);

/**
 * A formula (or a reference like a name's "'Hoja 1'!$D$2:$D$9") with its references to `target`
 * moved by the change. `own` is the name of the sheet the text lives on: its references without a
 * sheet point there.
 */
export function adjustReferences(text: string, own: string, target: string, ch: StructureChange): string {
  const along = (x: Ref) => (ch.axis === 'row' ? x.r : x.c);
  const put = (x: Ref, i: number): Ref => (ch.axis === 'row' ? { ...x, r: i } : { ...x, c: i });
  return rewriteRefs(text, own, target, {
    cell: (a) => {
      const idx = moveIndex(along(a), ch);
      return idx === null ? null : put(a, idx);
    },
    range: (a, b) => {
      const [x, y] = [along(a), along(b)];
      const span = moveSpan(Math.min(x, y), Math.max(x, y), ch);
      if (!span) return null;
      const [na, nb] = x <= y ? span : [span[1], span[0]];
      return [put(a, na), put(b, nb)];
    },
  });
}

/** A cell reference as written: its column and row (0-based) and whether each has a $. */
export interface Ref {
  colAbs: string;
  c: number;
  rowAbs: string;
  r: number;
}

/** How references to the target sheet change; null turns them into #REF!. */
export interface RefMap {
  cell(a: Ref): Ref | null;
  range(a: Ref, b: Ref): [Ref, Ref] | null;
}

/**
 * A formula with every reference to `target` passed through `map`. `own` is the name of the sheet
 * the text lives on: its references without a sheet point there. Quoted text and names are kept.
 */
export function rewriteRefs(text: string, own: string, target: string, map: RefMap): string {
  const hits = (sheet: string | undefined) => (sheet ?? own).toLowerCase() === target.toLowerCase();
  const readCell = (i: number) => {
    CELL.lastIndex = i;
    const m = CELL.exec(text);
    return m ? { len: m[0].length, colAbs: m[1], c: colIndex(m[2]), rowAbs: m[3], r: Number(m[4]) - 1 } : null;
  };
  const write = (c: Ref) => `${c.colAbs}${colName(c.c)}${c.rowAbs}${c.r + 1}`;
  let out = '';
  let i = 0;
  while (i < text.length) {
    const chr = text[i];
    // Text in double quotes is copied as it is (a quoted sheet name is read below).
    if (chr === '"') {
      let j = i + 1;
      while (j < text.length && !(text[j] === '"' && text[j + 1] !== '"')) j += text[j] === '"' ? 2 : 1;
      out += text.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    const prev = text[i - 1] ?? '';
    if (/[A-Za-z$'_À-ɏ]/.test(chr) && !/[A-Za-z0-9_.]/.test(prev)) {
      // An optional sheet, then a cell, then an optional ":cell".
      SHEET.lastIndex = i;
      const s = SHEET.exec(text);
      const start = s ? i + s[0].length : i;
      const first = readCell(start);
      if (first) {
        let end = start + first.len;
        let second: ReturnType<typeof readCell> = null;
        if (text[end] === ':') {
          second = readCell(end + 1);
          if (second) end += 1 + second.len;
        }
        const prefix = s ? s[0] : '';
        if (!hits(s ? unquote(s[1]) : undefined)) out += text.slice(i, end);
        else if (!second) {
          const n = map.cell(first);
          out += n === null ? '#REF!' : prefix + write(n);
        } else {
          const n = map.range(first, second);
          out += n === null ? '#REF!' : `${prefix}${write(n[0])}:${write(n[1])}`;
        }
        i = end;
        continue;
      }
      if (s) {
        out += s[0];
        i = start;
        continue;
      }
      // A name (a function, a defined name): copied whole, so its digits aren't read as a row.
      let j = i;
      while (j < text.length && /[A-Za-z0-9_.$À-ɏ]/.test(text[j])) j++;
      out += text.slice(i, Math.max(j, i + 1));
      i = Math.max(j, i + 1);
      continue;
    }
    out += chr;
    i++;
  }
  return out;
}

/** Index-keyed records (row heights, column widths) and index lists after the change. */
function moveRecord<T>(rec: Record<string, T> | undefined, ch: StructureChange): Record<string, T> | undefined {
  if (!rec) return rec;
  const out: Record<string, T> = {};
  for (const [k, v] of Object.entries(rec)) {
    const n = moveIndex(Number(k), ch);
    if (n !== null) out[n] = v;
  }
  return out;
}
const moveList = (xs: number[] | undefined, ch: StructureChange) => xs?.flatMap((x) => (moveIndex(x, ch) === null ? [] : [moveIndex(x, ch)!]));

/** Every string in an object (a chart, a canvas) that holds references, adjusted. */
function adjustDeep<T>(value: T, own: string, target: string, ch: StructureChange): T {
  return rewriteDeep(value, (f) => adjustReferences(f, own, target, ch));
}

/** Every string in an object (a chart, a canvas) passed through `fix` as a formula; ids are kept. */
export function rewriteDeep<T>(value: T, fix: (formula: string) => string): T {
  if (typeof value === 'string') {
    // Only strings that mention a cell can change; formulas keep their "=".
    if (!/[A-Za-z]\$?\d/.test(value) || /^#[0-9a-f]{6}$/i.test(value)) return value;
    const asFormula = value.startsWith('=') ? value : `=${value}`;
    const out = fix(asFormula);
    return (value.startsWith('=') ? out : out.slice(1)) as T;
  }
  if (Array.isArray(value)) return value.map((v) => rewriteDeep(v, fix)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = k === 'id' ? v : rewriteDeep(v, fix);
    return out as T;
  }
  return value;
}

/** The book after inserting or deleting rows or columns. */
export function applyStructure(wb: Workbook, ch: StructureChange): Workbook {
  const target = wb.sheets.find((s) => s.id === ch.sheetId);
  if (!target || ch.count < 1) return wb;
  const name = target.name;
  const limit = ch.axis === 'row' ? SHEET_LIMITS.rows : SHEET_LIMITS.cols;

  const sheets = wb.sheets.map((s): Sheet => {
    // Formulas everywhere: those pointing at the changed sheet follow.
    const own = s.name;
    let cells: Sheet['cells'] = {};
    for (const [key, cell] of Object.entries(s.cells)) {
      const raw = cell.raw.startsWith('=') ? adjustReferences(cell.raw, own, name, ch) : cell.raw;
      const next = raw === cell.raw ? cell : { ...cell, raw };
      if (s.id !== ch.sheetId) {
        cells[key] = next;
        continue;
      }
      const { r, c } = parseKey(key);
      const idx = moveIndex(ch.axis === 'row' ? r : c, ch);
      if (idx === null || idx >= limit) continue;
      cells[ch.axis === 'row' ? toKey(idx, c) : toKey(r, idx)] = next;
    }
    if (s.id !== ch.sheetId) {
      // Charts and canvases on other sheets may read the changed one.
      const layout = s.layout && (s.layout.charts || s.layout.canvases || s.layout.views3d || s.layout.conditional) ? { ...s.layout, charts: adjustDeep(s.layout.charts, own, name, ch), canvases: adjustDeep(s.layout.canvases, own, name, ch), views3d: adjustDeep(s.layout.views3d, own, name, ch), conditional: moveConditional(s.layout.conditional, ch, own, name, false) } : s.layout;
      if (layout) for (const k of Object.keys(layout) as (keyof typeof layout)[]) if (layout[k] === undefined) delete layout[k];
      return { ...s, cells, layout };
    }
    const size = ch.axis === 'row' ? s.rows : s.cols;
    const nextSize = Math.max(1, Math.min(limit, ch.kind === 'insert' ? size + ch.count : size - Math.min(ch.count, Math.max(0, size - ch.at))));
    const L = s.layout ?? {};
    const rows = ch.axis === 'row';
    const frozen = L.frozen && {
      rows: rows ? (moveSpan(0, L.frozen.rows - 1, ch)?.[1] ?? -1) + 1 : L.frozen.rows,
      cols: rows ? L.frozen.cols : (moveSpan(0, L.frozen.cols - 1, ch)?.[1] ?? -1) + 1,
    };
    const layout = {
      ...L,
      ...(rows ? { rowHeights: moveRecord(L.rowHeights, ch), hiddenRows: moveList(L.hiddenRows, ch) } : { colWidths: moveRecord(L.colWidths, ch), hiddenCols: moveList(L.hiddenCols, ch) }),
      merges: L.merges?.flatMap((m) => {
        const n = moveRect(m, ch);
        return n && (n.r0 !== n.r1 || n.c0 !== n.c1) ? [n] : [];
      }),
      groups: L.groups?.flatMap((g) => {
        const n = moveRect(g.rect, ch);
        return n ? [{ ...g, rect: n }] : [];
      }),
      charts: adjustDeep(L.charts, own, name, ch),
      canvases: adjustDeep(L.canvases, own, name, ch),
      views3d: adjustDeep(L.views3d, own, name, ch),
      sparklines: adjustDeep(L.sparklines, own, name, ch),
      autoFilter: moveFilter(L.autoFilter, ch),
      images: moveImages(L.images, ch),
      conditional: moveConditional(L.conditional, ch, own, name, true),
      ...(frozen ? { frozen } : {}),
    };
    for (const k of Object.keys(layout) as (keyof typeof layout)[]) if (layout[k] === undefined) delete layout[k];
    if (s.exercise) {
      const answers: typeof s.exercise.answers = {};
      for (const [key, a] of Object.entries(s.exercise.answers)) {
        const { r, c } = parseKey(key);
        const idx = moveIndex(rows ? r : c, ch);
        if (idx !== null) answers[rows ? toKey(idx, c) : toKey(r, idx)] = { ...a, solution: a.solution.startsWith('=') ? adjustReferences(a.solution, own, name, ch) : a.solution };
      }
      cells = { ...cells };
      return { ...s, cells, rows: rows ? nextSize : s.rows, cols: rows ? s.cols : nextSize, layout, exercise: { ...s.exercise, answers } };
    }
    return { ...s, cells, rows: rows ? nextSize : s.rows, cols: rows ? s.cols : nextSize, layout };
  });

  // Names and the variable dictionary follow too.
  const rows = ch.axis === 'row';
  const names = wb.names && Object.fromEntries(Object.entries(wb.names).map(([k, ref]) => [k, adjustReferences(`=${ref}`, name, name, ch).slice(1)]));
  const vars = wb.vars && Object.fromEntries(
    Object.entries(wb.vars).flatMap(([id, v]) => {
      const [sid, where] = id.split('!');
      if (sid !== ch.sheetId) return [[id, v]];
      if (where.startsWith('col:')) {
        if (rows) return [[id, v]];
        const idx = moveIndex(colIndex(where.slice(4)), ch);
        return idx === null ? [] : [[`${sid}!col:${colName(idx)}`, v]];
      }
      if (where.startsWith('row:')) {
        if (!rows) return [[id, v]];
        const idx = moveIndex(Number(where.slice(4)) - 1, ch);
        return idx === null ? [] : [[`${sid}!row:${idx + 1}`, v]];
      }
      if (where.startsWith('blk:')) {
        const [a, b] = where.slice(4).split(':').map(parseKey);
        const moved = moveRect({ r0: a.r, c0: a.c, r1: b.r, c1: b.c }, ch);
        return moved ? [[`${sid}!blk:${toKey(moved.r0, moved.c0)}:${toKey(moved.r1, moved.c1)}`, v]] : [];
      }
      const { r, c } = parseKey(where);
      const idx = moveIndex(rows ? r : c, ch);
      return idx === null ? [] : [[`${sid}!${rows ? toKey(idx, c) : toKey(r, idx)}`, v]];
    }),
  );
  return { ...wb, sheets, ...(names ? { names } : {}), ...(vars ? { vars } : {}) };
}

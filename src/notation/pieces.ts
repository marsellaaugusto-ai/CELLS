import { parseKey, rectKeys, toKey, type Rect } from '../model/address';
import { blockVarId } from '../equations/names';
import type { Sheet, Value, Workbook } from '../model/types';
import type { Computed } from '../engine/evaluate';
import { walk, type Node } from '../equations/parse';
import type { Block } from './blocks';
import { blockName, cellName, columnName, offsetIndex, rowName, type LineName } from './naming';
import type { RangeNode, RefNode } from './tex';

// Reads every reference of a formula as a "piece": the variable it belongs to (a column, a
// row, a block or a single cell) and its offset from the formula's own cell. In a copied
// block, C3 seen from E3 is "column C at offset i+0"; seen from E4 it is the same: that is what
// makes Cantidad_i. The notation writes pieces; the pattern finder reasons on their offsets.

export interface Piece {
  name: LineName;
  /** Offset along the rows (index i), or null if this reference doesn't move with i. */
  di: number | null;
  /** Offset along the columns (index j), or null if this reference doesn't move with j. */
  dj: number | null;
  /** The written index: "i", "i-1", "i,j+1", or a span such as "2…50" for a range. */
  index: string;
  sheetId: string;
  /** The cells it stands for, to light them up. */
  keys: string[];
  /**
   * A whole row (or column) of a named matrix: `index` is then which row (or column) it is,
   * "i" when it moves with a formula copied down, so it reads B_{i,m} in a sum, B_{i,•} alone.
   */
  line?: 'row' | 'col';
}

export interface Reading {
  /** The formula's own cell, as a piece (the left side of the equation). */
  self: Piece;
  /** Each reference or range node of the tree → its piece. */
  pieces: Map<Node, Piece>;
}

const MAX_KEYS = 5000;

export function rectOfRange(n: RangeNode): Rect {
  const a = parseKey(n.from), b = parseKey(n.to);
  return { r0: Math.min(a.r, b.r), c0: Math.min(a.c, b.c), r1: Math.max(a.r, b.r), c1: Math.max(a.c, b.c) };
}

const overlaps = (a: Rect, b: Rect) => a.r0 <= b.r1 && b.r0 <= a.r1 && a.c0 <= b.c1 && b.c0 <= a.c1;
const shift = (r: Rect, dr: number, dc: number): Rect => ({ r0: r.r0 + dr, r1: r.r1 + dr, c0: r.c0 + dc, c1: r.c1 + dc });

/** Same variable and same offsets: the same symbol in the equation. */
export const pieceId = (p: Piece) => `${p.name.varId}|${p.di}|${p.dj}`;

export function readPieces(wb: Workbook, computed: Computed, sheet: Sheet, key: string, tree: Node, block: Block | null): Reading {
  const byName = new Map(wb.sheets.map((s) => [s.name.toLowerCase(), s]));
  const sheetOf = (name?: string) => (name ? byName.get(name.toLowerCase()) : sheet);
  const valuesOf = (s: Sheet): Record<string, Value> => computed[s.id] ?? {};
  const here = parseKey(key);
  const top = block?.rect.r0 ?? here.r;
  const left = block?.rect.c0 ?? here.c;

  const ofRef = (n: Pick<RefNode, 'sheet' | 'key' | 'absCol' | 'absRow'>): Piece | null => {
    const s = sheetOf(n.sheet);
    if (!s) return null;
    const at = parseKey(n.key);
    const dr = at.r - here.r, dc = at.c - here.c;
    const i = !!block?.alongRows && !n.absRow;
    const j = !!block?.alongCols && !n.absCol;
    const base = { sheetId: s.id, keys: [n.key] };
    if (i && j) {
      // A field: the same block (or the block shifted) with both indices.
      const moved = shift(block!.rect, dr, dc);
      const name = blockName(wb, s, s.id === sheet.id && overlaps(moved, block!.rect) ? block!.rect : moved);
      return { ...base, name, di: dr, dj: dc, index: `${offsetIndex('i', dr)},${offsetIndex('j', dc)}` };
    }
    if (i) return { ...base, name: columnName(wb, s, valuesOf(s), at.c, top + dr), di: dr, dj: null, index: offsetIndex('i', dr) };
    if (j) return { ...base, name: rowName(wb, s, valuesOf(s), at.r, left + dc), di: null, dj: dc, index: offsetIndex('j', dc) };
    return { ...base, name: cellName(wb, s, valuesOf(s), n.key), di: null, dj: null, index: '' };
  };

  const ofRange = (n: RangeNode): Piece | null => {
    const s = sheetOf(n.sheet);
    if (!s) return null;
    const r = rectOfRange(n);
    const keys = [...rectKeys(r)].slice(0, MAX_KEYS);
    const base = { di: null, dj: null, index: '', sheetId: s.id, keys };
    // A row or column named as a whole matrix (a spilled vector u) keeps that name.
    if (wb.vars?.[blockVarId(s.id, `${toKey(r.r0, r.c0)}:${toKey(r.r1, r.c1)}`)]) return { ...base, name: blockName(wb, s, r) };
    const owner = namedMatrixAround(s, r);
    if (owner) {
      const name = blockName(wb, s, owner);
      // The row moves with a formula copied down when it isn't fixed with $ (and the same for columns).
      if (r.r0 === r.r1 && owner.c0 === r.c0 && owner.c1 === r.c1) {
        const moves = !!block?.alongRows && !n.abs?.fromRow;
        return { ...base, name, line: 'row', index: moves ? offsetIndex('i', r.r0 - here.r) : String(r.r0 - owner.r0 + 1) };
      }
      if (r.c0 === r.c1 && owner.r0 === r.r0 && owner.r1 === r.r1) {
        const moves = !!block?.alongCols && !n.abs?.fromCol;
        return { ...base, name, line: 'col', index: moves ? offsetIndex('j', r.c0 - here.c) : String(r.c0 - owner.c0 + 1) };
      }
    }
    if (r.c0 === r.c1) return { ...base, name: columnName(wb, s, valuesOf(s), r.c0, r.r0) };
    if (r.r0 === r.r1) return { ...base, name: rowName(wb, s, valuesOf(s), r.r0, r.c0) };
    return { ...base, name: blockName(wb, s, r) };
  };

  /** A block named in the dictionary that holds the range as one of its rows or columns. */
  function namedMatrixAround(s: Sheet, r: Rect): Rect | null {
    const prefix = `${s.id}!blk:`;
    for (const id of Object.keys(wb.vars ?? {})) {
      if (!id.startsWith(prefix)) continue;
      const [a, b] = id.slice(prefix.length).split(':').map(parseKey);
      if (!b) continue;
      const m = { r0: a.r, c0: a.c, r1: b.r, c1: b.c };
      if ((m.r0 !== m.r1 || r.r0 !== r.r1) && (m.c0 !== m.c1 || r.c0 !== r.c1) && m.r0 <= r.r0 && r.r1 <= m.r1 && m.c0 <= r.c0 && r.c1 <= m.c1) return m;
    }
    return null;
  }

  const pieces = new Map<Node, Piece>();
  for (const n of walk(tree)) {
    const p = n.t === 'ref' ? ofRef(n) : n.t === 'range' ? ofRange(n) : null;
    if (p) pieces.set(n, p);
  }
  return { self: ofRef({ key, absCol: false, absRow: false })!, pieces };
}

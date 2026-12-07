import { colName, parseKey, rectKeys, toKey, type Rect } from '../model/address';
import type { Sheet, Value, Workbook } from '../model/types';
import type { Computed } from '../engine/evaluate';
import { parseFormula, walk, type Node } from '../equations/parse';
import { blockSize, copiedBlock, type Block } from './blocks';
import { blockName, cellName, columnName, offsetIndex, rowName, withIndex, type LineName } from './naming';
import { formulaTex, type FnNode, type RangeNode, type RefNode } from './tex';

// The notation of one cell's formula, at a chosen level:
//
//   'cells'  the formula as written, with addresses:      E10 = C10 · D10
//   'names'  names with indices, for formulas copied:      Total_i = Cantidad_i · Precio_i
//
// Every symbol is wrapped in \htmlData{sym=N}{…}, N being its place in `symbols`, so the
// screen can light up its cells on hover and offer to rename it on right click.

export type Level = 'cells' | 'names';

export interface NotationSymbol {
  sheetId: string;
  /** The cells the symbol stands for in this formula. */
  keys: string[];
  /** Its name and where that name lives in the dictionary (level 'names' only). */
  name?: LineName;
}

export interface Notation {
  /** The whole equation in LaTeX: left side = right side. */
  tex: string;
  symbols: NotationSymbol[];
  /** The copied block the formula belongs to, if any. */
  block: Block | null;
  /** What the indices run over, in words (level 'names' with a block). */
  indexNote: string | null;
  /** Names read from headers and not confirmed yet, one per dictionary entry. */
  proposed: LineName[];
}

const MAX_KEYS = 5000;

const textTex = (s: string) => s.replace(/[\\{}$&#%^~_]/g, (c) => `\\${c === '\\' ? 'backslash' : c}`).replace(/ /g, '\\ ');

function rectOfRange(n: RangeNode): Rect {
  const a = parseKey(n.from), b = parseKey(n.to);
  return { r0: Math.min(a.r, b.r), c0: Math.min(a.c, b.c), r1: Math.max(a.r, b.r), c1: Math.max(a.c, b.c) };
}

const overlaps = (a: Rect, b: Rect) => a.r0 <= b.r1 && b.r0 <= a.r1 && a.c0 <= b.c1 && b.c0 <= a.c1;
const shift = (r: Rect, dr: number, dc: number): Rect => ({ r0: r.r0 + dr, r1: r.r1 + dr, c0: r.c0 + dc, c1: r.c1 + dc });

/** The notation of the formula in `key`, or null if the cell holds no formula Cells can read. */
export function notationOf(wb: Workbook, computed: Computed, sheet: Sheet, key: string, level: Level): Notation | null {
  const raw = sheet.cells[key]?.raw;
  if (!raw || raw.length < 2 || !raw.startsWith('=')) return null;
  let tree: Node;
  try {
    tree = parseFormula(raw);
  } catch {
    return null;
  }
  const byName = new Map(wb.sheets.map((s) => [s.name.toLowerCase(), s]));
  const sheetOf = (name?: string) => (name ? byName.get(name.toLowerCase()) : sheet);
  const valuesOf = (s: Sheet): Record<string, Value> => computed[s.id] ?? {};
  const symbols: NotationSymbol[] = [];
  const mark = (tex: string, sym: NotationSymbol) => {
    symbols.push(sym);
    const cls = sym.name?.status === 'proposed' ? 'nt-proposed' : sym.name?.status === 'address' && level === 'names' ? 'nt-address' : '';
    const body = cls ? `\\htmlClass{${cls}}{${tex}}` : tex;
    return `\\htmlData{sym=${symbols.length - 1}}{${body}}`;
  };

  if (level === 'cells') {
    const where = (s: Sheet | undefined, a: string) => (s && s.id !== sheet.id ? `${textTex(s.name)}!${a}` : a);
    const writer = {
      ref: (n: RefNode) => {
        const s = sheetOf(n.sheet);
        return mark(`\\mathrm{${where(s, n.key)}}`, { sheetId: s?.id ?? sheet.id, keys: s ? [n.key] : [] });
      },
      range: (n: RangeNode) => {
        const s = sheetOf(n.sheet);
        return mark(`\\mathrm{${where(s, `${n.from}{:}${n.to}`)}}`, { sheetId: s?.id ?? sheet.id, keys: s ? [...rectKeys(rectOfRange(n))].slice(0, MAX_KEYS) : [] });
      },
    };
    const lhs = mark(`\\mathrm{${key}}`, { sheetId: sheet.id, keys: [key] });
    return { tex: `${lhs} = ${formulaTex(tree, writer)}`, symbols, block: null, indexNote: null, proposed: [] };
  }

  // ── Level 'names' ──
  const block = copiedBlock(sheet, key);
  const here = parseKey(key);
  const top = block?.rect.r0 ?? here.r;
  const left = block?.rect.c0 ?? here.c;

  /** A reference's name and indices, before it's written. */
  interface Piece { name: LineName; index: string; sheetId: string; keys: string[] }

  const pieceOfRef = (n: Pick<RefNode, 'sheet' | 'key' | 'absCol' | 'absRow'>): Piece | null => {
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
      return { ...base, name, index: `${offsetIndex('i', dr)},${offsetIndex('j', dc)}` };
    }
    if (i) return { ...base, name: columnName(wb, s, valuesOf(s), at.c, top + dr), index: offsetIndex('i', dr) };
    if (j) return { ...base, name: rowName(wb, s, valuesOf(s), at.r, left + dc), index: offsetIndex('j', dc) };
    return { ...base, name: cellName(wb, s, valuesOf(s), n.key), index: '' };
  };

  const pieceOfRange = (n: RangeNode): Piece | null => {
    const s = sheetOf(n.sheet);
    if (!s) return null;
    const r = rectOfRange(n);
    const keys = [...rectKeys(r)].slice(0, MAX_KEYS);
    if (r.c0 === r.c1) return { name: columnName(wb, s, valuesOf(s), r.c0, r.r0), index: '', sheetId: s.id, keys };
    if (r.r0 === r.r1) return { name: rowName(wb, s, valuesOf(s), r.r0, r.c0), index: '', sheetId: s.id, keys };
    return { name: blockName(wb, s, r), index: '', sheetId: s.id, keys };
  };

  // 1. Every reference's piece, so names that read the same can be told apart before writing.
  const pieces = new Map<Node, Piece>();
  for (const n of walk(tree)) {
    const p = n.t === 'ref' ? pieceOfRef(n) : n.t === 'range' ? pieceOfRange(n) : null;
    if (p) pieces.set(n, p);
  }
  const self = pieceOfRef({ key, absCol: false, absRow: false })!;
  const all = [self, ...pieces.values()];
  const tags = new Map<string, string>(); // varId → tag added to its name
  const byTex = new Map<string, Set<string>>();
  for (const p of all) byTex.set(p.name.tex, (byTex.get(p.name.tex) ?? new Set()).add(p.name.varId));
  for (const ids of byTex.values()) {
    if (ids.size < 2) continue;
    // Tell single cells apart from a column of the same name first; if only lines clash, tag them all.
    const cells = [...ids].filter((id) => !/!(col|row|blk):/.test(id));
    // The address part of the entry: "C" for a column, "5" for a row, "B4" for a cell.
    for (const id of cells.length ? cells : ids) tags.set(id, `\\mathrm{${id.slice(id.indexOf('!') + 1).replace(/^(col|row|blk):/, '').replace(/:/g, '{:}')}}`);
  }
  const nameTex = (p: Piece) => withIndex(withIndex(p.name.tex, tags.get(p.name.varId) ?? ''), p.index);
  const write = (p: Piece) => mark(nameTex(p), { sheetId: p.sheetId, keys: p.keys, name: p.name });

  // 2. Sums and the like over a column or a row, written with Σ and their own index k.
  const series = (n: Node) => {
    if (n.t !== 'range') return null;
    const r = rectOfRange(n);
    if (r.c0 !== r.c1 && r.r0 !== r.r1) return null;
    const p = pieces.get(n);
    if (!p) return null;
    const down = r.c0 === r.c1;
    const from = down ? String(r.r0 + 1) : `\\mathrm{${colName(r.c0)}}`;
    const to = down ? String(r.r1 + 1) : `\\mathrm{${colName(r.c1)}}`;
    const count = down ? r.r1 - r.r0 + 1 : r.c1 - r.c0 + 1;
    // term() marks the symbol only when the Σ form is actually used.
    const term = () => write({ ...p, index: 'k' });
    return { term, from, to, count, down };
  };
  const fn = (n: FnNode): string | null => {
    const args = n.args.map(series);
    if (!args.length || args.some((a) => !a)) return null;
    const [a] = args as NonNullable<ReturnType<typeof series>>[];
    const limits = `_{k=${a.from}}^{${a.to}}`;
    switch (n.f) {
      case 'SUM': return args.length === 1 ? `\\sum${limits} ${a.term()}` : null;
      case 'AVERAGE': return args.length === 1 ? `\\frac{1}{${a.count}}\\sum${limits} ${a.term()}` : null;
      case 'MAX': return args.length === 1 ? `\\max_{${a.from} \\le k \\le ${a.to}} ${a.term()}` : null;
      case 'MIN': return args.length === 1 ? `\\min_{${a.from} \\le k \\le ${a.to}} ${a.term()}` : null;
      case 'SUMPRODUCT': {
        // Only when every range runs over the same rows (or columns): then it is Σ a_k · b_k.
        const same = args.every((x) => x!.count === a.count && x!.down === a.down && x!.from === a.from);
        return same ? `\\sum${limits} ${args.map((x) => x!.term()).join(' \\cdot ')}` : null;
      }
    }
    return null;
  };

  const lhs = write(self); // first, so the list of symbols reads left to right
  const body = formulaTex(tree, {
    ref: (n) => (pieces.has(n) ? write(pieces.get(n)!) : `\\mathrm{${n.key}}`),
    range: (n) => {
      const p = pieces.get(n);
      if (!p) return `\\mathrm{${n.from}{:}${n.to}}`;
      const r = rectOfRange(n);
      const span = r.c0 === r.c1 ? `${r.r0 + 1}\\ldots ${r.r1 + 1}` : r.r0 === r.r1 ? `\\mathrm{${colName(r.c0)}}\\ldots\\mathrm{${colName(r.c1)}}` : '';
      return write({ ...p, index: span });
    },
    fn,
  });
  const tex = `${lhs} = ${body}`;

  // 3. What the indices mean, and which names still wait for a yes.
  let indexNote: string | null = null;
  if (block) {
    const { r0, r1, c0, c1 } = block.rect;
    const parts: string[] = [];
    if (block.alongRows) parts.push(`i = ${r0 + 1} … ${r1 + 1} (filas)`);
    if (block.alongCols) parts.push(`j = ${colName(c0)} … ${colName(c1)} (columnas)`);
    parts.push(`fórmula copiada en ${toKey(r0, c0)}:${toKey(r1, c1)} (${blockSize(block)} celdas)`);
    indexNote = parts.join(' · ');
  }
  const proposed = [...new Map(symbols.filter((s) => s.name?.status === 'proposed').map((s) => [s.name!.varId, s.name!])).values()];
  return { tex, symbols, block, indexNote, proposed };
}

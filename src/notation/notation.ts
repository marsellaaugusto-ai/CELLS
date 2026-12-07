import { colName, parseKey, rectKeys, toKey, type Rect } from '../model/address';
import type { Sheet, Workbook } from '../model/types';
import type { Computed } from '../engine/evaluate';
import { parseFormula, type Node } from '../equations/parse';
import { blockSize, copiedBlock, type Block } from './blocks';
import { blockName, offsetIndex, withIndex, type LineName } from './naming';
import { asMatrix, matrixRanges } from './matrices';
import { spillKeys, spillRect, type SpillArea } from '../engine/spill';
import { recognize, type MathWriter, type PatternKind } from './patterns';
import { readPieces, rectOfRange, type Piece } from './pieces';
import { formulaTex, type FnNode, type RangeNode, type RefNode } from './tex';

// The notation of one cell's formula, at a chosen level:
//
//   'cells'  the formula as written, with addresses:       E10 = C10 · D10
//   'names'  names with indices, for formulas copied:       Total_i = Cantidad_i · Precio_i
//   'math'   what a copied formula approximates, marked ≈:  ∇²T = ∂²T/∂x² + ∂²T/∂y² ≈ 0
//
// At 'names' and 'math', variables can show by their names or by their cells (C_i instead of
// Cantidad_i): the indices and the Σ stay, only the names change.
//
// Every symbol is wrapped in \htmlData{sym=N}{…}, N being its place in `symbols`, so the
// screen can light up its cells on hover and offer to rename it on right click.

export type Level = 'cells' | 'names' | 'math';
export type VarStyle = 'names' | 'cells';

export interface NotationSymbol {
  sheetId: string;
  /** The cells the symbol stands for in this formula. */
  keys: string[];
  /** Its name and where that name lives in the dictionary (levels 'names' and 'math'). */
  name?: LineName;
}

export interface Notation {
  /** The whole equation in LaTeX. */
  tex: string;
  symbols: NotationSymbol[];
  /** The copied block the formula belongs to, if any. */
  block: Block | null;
  /** What the indices run over, in words. */
  indexNote: string | null;
  /** Names read from headers and not confirmed yet, one per dictionary entry. */
  proposed: LineName[];
  /** Columns, rows and blocks without a name yet (shown by their address), to invite naming them. */
  unnamed: LineName[];
  /** Level 'math': what was recognized (null if nothing was: then `tex` is the 'names' form). */
  interpretation: { kind: PatternKind; title: string; detail: string } | null;
  /** Level 'math': the formula with names, as written in the cells, to keep the math honest. */
  discrete: string | null;
}

const MAX_KEYS = 5000;

const textTex = (s: string) => s.replace(/[\\{}$&#%^~_]/g, (c) => `\\${c === '\\' ? 'backslash' : c}`).replace(/ /g, '\\ ');

/** The notation of the formula in `key`, or null if the cell holds no formula Cells can read. */
export function notationOf(
  wb: Workbook,
  computed: Computed,
  sheet: Sheet,
  key: string,
  level: Level,
  opts: { vars?: VarStyle; /** The matrix this cell spills, if it does. */ spill?: SpillArea } = {},
): Notation | null {
  const raw = sheet.cells[key]?.raw;
  if (!raw || raw.length < 2 || !raw.startsWith('=')) return null;
  let tree: Node;
  try {
    tree = parseFormula(raw);
  } catch {
    return null;
  }
  const byAddress = opts.vars === 'cells';
  const symbols: NotationSymbol[] = [];
  const mark = (tex: string, sym: NotationSymbol) => {
    symbols.push(sym);
    const status = sym.name?.status;
    const cls = byAddress ? '' : status === 'proposed' ? 'nt-proposed' : status === 'address' && level !== 'cells' ? 'nt-address' : '';
    const body = cls ? `\\htmlClass{${cls}}{${tex}}` : tex;
    return `\\htmlData{sym=${symbols.length - 1}}{${body}}`;
  };

  if (level === 'cells') return cellsLevel(wb, sheet, key, tree, mark, symbols, opts.spill);

  // ── Levels 'names' and 'math' ──
  const block = copiedBlock(sheet, key);
  const reading = readPieces(wb, computed, sheet, key, tree, block);
  const { pieces } = reading;
  // A cell that spills a matrix stands for the whole matrix: its name is the spilled block's.
  const self: Piece = opts.spill
    ? { sheetId: sheet.id, keys: spillKeys(key, opts.spill).slice(0, MAX_KEYS), name: blockName(wb, sheet, spillRect(key, opts.spill)), di: null, dj: null, index: '' }
    : reading.self;
  const matrices = matrixRanges(tree);

  // Names that read the same but are different things get their address as a tag.
  const shown = (p: Piece) => (byAddress ? p.name.addressTex : p.name.tex);
  const tags = new Map<string, string>(); // varId → tag
  const byTex = new Map<string, Set<string>>();
  for (const p of [self, ...pieces.values()]) byTex.set(shown(p), (byTex.get(shown(p)) ?? new Set()).add(p.name.varId));
  for (const ids of byTex.values()) {
    if (ids.size < 2) continue;
    // Tell single cells apart from a column of the same name first; if only lines clash, tag them all.
    const cells = [...ids].filter((id) => !/!(col|row|blk):/.test(id));
    // The address part of the entry: "C" for a column, "5" for a row, "B4" for a cell.
    for (const id of cells.length ? cells : ids) tags.set(id, `\\mathrm{${id.slice(id.indexOf('!') + 1).replace(/^(col|row|blk):/, '').replace(/:/g, '{:}')}}`);
  }
  const bare = (p: Piece) => withIndex(shown(p), tags.get(p.name.varId) ?? '');
  // The running index of a Σ: a letter no variable of the formula is called (k, unless k is a stiffness).
  const taken = new Set([self, ...pieces.values()].map((p) => shown(p).replace(/^\{|\}$/g, '').replace(/_.*$/, '')));
  const sumIndex = SUM_INDICES.find((x) => !taken.has(x)) ?? 'k';
  const indexText = (p: Piece, letters: { i?: string; j?: string } = {}) => {
    const i = letters.i ?? 'i', j = letters.j ?? 'j';
    if (p.di !== null && p.dj !== null) return `${offsetIndex(i, p.di)},${offsetIndex(j, p.dj)}`;
    if (p.di !== null) return offsetIndex(i, p.di);
    if (p.dj !== null) return offsetIndex(j, p.dj);
    return p.index;
  };
  const write = (p: Piece, letters?: { i?: string; j?: string }, index = indexText(p, letters)) =>
    mark(withIndex(bare(p), index), { sheetId: p.sheetId, keys: p.keys, name: p.name });
  const writeMatrix = (p: Piece) => mark(asMatrix(bare(p)), { sheetId: p.sheetId, keys: p.keys, name: p.name });
  const writeSelf = () => (opts.spill ? writeMatrix(self) : write(self));

  /** The formula (or part of it) with names and indices. */
  const namesTex = (n: Node, letters?: { i?: string; j?: string }) =>
    formulaTex(n, {
      ref: (r: RefNode) => (pieces.has(r) ? write(pieces.get(r)!, letters) : `\\mathrm{${r.key}}`),
      range: (r: RangeNode) => {
        const p = pieces.get(r);
        if (!p) return `\\mathrm{${r.from}{:}${r.to}}`;
        if (matrices.has(r)) return writeMatrix(p);
        if (p.line) return write(p, letters, p.line === 'row' ? `${p.index},\\bullet` : `\\bullet,${p.index}`);
        const g = rectOfRange(r);
        const span = g.c0 === g.c1 ? `${g.r0 + 1}\\ldots ${g.r1 + 1}` : g.r0 === g.r1 ? `\\mathrm{${colName(g.c0)}}\\ldots\\mathrm{${colName(g.c1)}}` : '';
        return write(p, letters, span);
      },
      // In a Σ, a row of a matrix runs over its columns: B_{i,m}.
      fn: (f: FnNode) => seriesTex(f, pieces, (p) => write(p, undefined, p.line === 'row' ? `${p.index},${sumIndex}` : p.line === 'col' ? `${sumIndex},${p.index}` : sumIndex), sumIndex),
    });

  const indexNote = block ? describeBlock(block) : null;
  let tex: string;
  let interpretation: Notation['interpretation'] = null;
  let discrete: string | null = null;
  const found = level === 'math' ? recognize(tree, self, pieces, block) : null;
  if (found) {
    const writer: MathWriter = {
      node: (n, letters) => namesTex(n, letters),
      term: (p, letters) => write(p, letters),
      variable: (p) => mark(bare(p), { sheetId: p.sheetId, keys: variableKeys(p, block), name: p.name }),
    };
    tex = found.tex(writer);
    interpretation = { kind: found.kind, title: found.title, detail: found.detail };
    discrete = `${writeSelf()} = ${namesTex(tree)}`;
  } else {
    const lhs = writeSelf(); // first, so the list of symbols reads left to right
    tex = `${lhs} = ${namesTex(tree)}`;
  }
  const proposed = byAddress ? [] : [...new Map(symbols.filter((s) => s.name?.status === 'proposed').map((s) => [s.name!.varId, s.name!])).values()];
  const unnamed = byAddress ? [] : [...new Map(symbols.filter((s) => s.name?.status === 'address' && /!(col|row|blk):/.test(s.name.varId)).map((s) => [s.name!.varId, s.name!])).values()];
  return { tex, symbols, block, indexNote, proposed, unnamed, interpretation, discrete };
}

/** Level 'cells': the formula as written. */
function cellsLevel(wb: Workbook, sheet: Sheet, key: string, tree: Node, mark: (tex: string, s: NotationSymbol) => string, symbols: NotationSymbol[], spill?: SpillArea): Notation {
  const byName = new Map(wb.sheets.map((s) => [s.name.toLowerCase(), s]));
  const sheetOf = (name?: string) => (name ? byName.get(name.toLowerCase()) : sheet);
  const where = (s: Sheet | undefined, a: string) => (s && s.id !== sheet.id ? `${textTex(s.name)}!${a}` : a);
  const area = spill ? spillRect(key, spill) : null;
  const lhs = area
    ? mark(`\\mathrm{${key}{:}${toKey(area.r1, area.c1)}}`, { sheetId: sheet.id, keys: spillKeys(key, spill!) })
    : mark(`\\mathrm{${key}}`, { sheetId: sheet.id, keys: [key] });
  const body = formulaTex(tree, {
    ref: (n) => {
      const s = sheetOf(n.sheet);
      return mark(`\\mathrm{${where(s, n.key)}}`, { sheetId: s?.id ?? sheet.id, keys: s ? [n.key] : [] });
    },
    range: (n) => {
      const s = sheetOf(n.sheet);
      return mark(`\\mathrm{${where(s, `${n.from}{:}${n.to}`)}}`, { sheetId: s?.id ?? sheet.id, keys: s ? [...rectKeys(rectOfRange(n))].slice(0, MAX_KEYS) : [] });
    },
  });
  return { tex: `${lhs} = ${body}`, symbols, block: null, indexNote: null, proposed: [], unnamed: [], interpretation: null, discrete: null };
}

/** Letters for the index of a Σ, in order of preference. */
const SUM_INDICES = ['k', 'm', 'l', 'p', 'q', 'r', 's'];

/** Sums and the like over a column or a row, written with Σ and their own index (k). */
function seriesTex(n: FnNode, pieces: Map<Node, Piece>, term: (p: Piece) => string, k = 'k'): string | null {
  const series = (a: Node) => {
    if (a.t !== 'range') return null;
    const r = rectOfRange(a);
    const p = pieces.get(a);
    if (!p || (r.c0 !== r.c1 && r.r0 !== r.r1)) return null;
    const down = r.c0 === r.c1;
    return {
      p,
      down,
      from: down ? String(r.r0 + 1) : `\\mathrm{${colName(r.c0)}}`,
      to: down ? String(r.r1 + 1) : `\\mathrm{${colName(r.c1)}}`,
      count: down ? r.r1 - r.r0 + 1 : r.c1 - r.c0 + 1,
    };
  };
  const args = n.args.map(series);
  if (!args.length || args.some((a) => !a)) return null;
  const all = args as NonNullable<ReturnType<typeof series>>[];
  const [a] = all;
  // Ranges side by side over the same rows (or columns) count by row (or column); otherwise 1…n.
  const aligned = all.every((x) => x.from === a.from);
  const limits = aligned ? `_{${k}=${a.from}}^{${a.to}}` : `_{${k}=1}^{${a.count}}`;
  const one = all.length === 1;
  switch (n.f) {
    case 'SUM': return one ? `\\sum${limits} ${term(a.p)}` : null;
    case 'AVERAGE': return one ? `\\frac{1}{${a.count}}\\sum${limits} ${term(a.p)}` : null;
    case 'MAX': return one ? `\\max_{${a.from} \\le ${k} \\le ${a.to}} ${term(a.p)}` : null;
    case 'MIN': return one ? `\\min_{${a.from} \\le ${k} \\le ${a.to}} ${term(a.p)}` : null;
    case 'SUMPRODUCT': {
      // Only when every range has as many cells, in the same direction: then it is Σ a_k · b_k.
      const same = all.every((x) => x.count === a.count && x.down === a.down);
      return same ? `\\sum${limits} ${all.map((x) => term(x.p)).join(' \\cdot ')}` : null;
    }
  }
  return null;
}

/** What the indices run over, in words. */
function describeBlock(block: Block): string {
  const { r0, r1, c0, c1 } = block.rect;
  const parts: string[] = [];
  if (block.alongRows) parts.push(`i = ${r0 + 1} … ${r1 + 1} (filas)`);
  if (block.alongCols) parts.push(`j = ${colName(c0)} … ${colName(c1)} (columnas)`);
  parts.push(`fórmula copiada en ${toKey(r0, c0)}:${toKey(r1, c1)} (${blockSize(block)} celdas)`);
  return parts.join(' · ');
}

/** All the cells of a variable, to light them up when its bare name (T, not T_{i,j}) is hovered. */
function variableKeys(p: Piece, block: Block | null): string[] {
  const what = p.name.varId.slice(p.name.varId.indexOf('!') + 1);
  const rect = (r: Rect) => [...rectKeys(r)].slice(0, MAX_KEYS);
  if (what.startsWith('blk:')) {
    const [a, b] = what.slice(4).split(':').map(parseKey);
    return rect({ r0: a.r, c0: a.c, r1: b.r, c1: b.c });
  }
  if (!block) return p.keys;
  const at = parseKey(p.keys[0]);
  if (what.startsWith('col:')) return rect({ r0: block.rect.r0 + (p.di ?? 0), r1: block.rect.r1 + (p.di ?? 0), c0: at.c, c1: at.c });
  if (what.startsWith('row:')) return rect({ r0: at.r, r1: at.r, c0: block.rect.c0 + (p.dj ?? 0), c1: block.rect.c1 + (p.dj ?? 0) });
  return p.keys;
}

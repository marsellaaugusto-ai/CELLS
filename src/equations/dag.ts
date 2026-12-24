import { parseKey, toKey } from '../model/address';
import type { Sheet, Value, Workbook } from '../model/types';
import { isError } from '../model/types';
import { evaluateWorkbook, type Computed } from '../engine/evaluate';
import { formulaTex, type TexStyle } from '../notation/tex';
import { blockSize, copiedBlock, relativeForms, type Block } from '../notation/blocks';
import { readPieces, type Reading } from '../notation/pieces';
import { blockName, withIndex } from '../notation/naming';
import { asMatrix, matrixRanges } from '../notation/matrices';
import { spillRect, spillTargets, spillTouches, type Spills } from '../engine/spill';
import { inRect, rectLabel } from '../model/address';
import { formulaRows, orderAndRoute } from './layout';
import { PRODUCER_COLORS } from './lines';
import { matrixEntryName, nameOf } from './names';
import { copyOrigin } from './copies';
import { parseFormula, walk, type Node } from './parse';
import { hasUnits, inferUnits } from '../units/infer';
import { cellsIn as cellsInText } from '../canvas/expr';
import { callTex, functionTex, isAnalytic, variableOf, type AnalyticKind } from './analytic';

// Turns one cell and the formulas that feed it into the diagram's state: each formula as an
// equation, each data cell as a draggable symbol, arrows from where a value is made to where
// it's used. Values come from Cells' own engine, run on just the cells in the diagram.
//
// A formula copied over a block of cells (down a column, or over a 2D field) is drawn once,
// as one card with indices (Total_i, T_{i,j}) standing for the whole block: the cells of the
// block it reads are written with their offsets (T_{i-1,j}) instead of a card each.

export interface DagCell {
  sheetId: string;
  key: string;
}

export interface DagRange {
  sheetId: string;
  /** As written: "E2:E8", or "'Hoja 2'!E2:E8" on another sheet. */
  ref: string;
  /** The range's cells, row by row. */
  keys: string[];
}

export interface Dag {
  state: Record<string, unknown>;
  /** Diagram names (c0…) → cells, to jump to a cell from the diagram. */
  formulaCell: Record<string, DagCell>;
  paramCell: Record<string, DagCell>;
  /** Formulas left out because the diagram reached its depth or size limit. */
  cut: number;
  /** Arrow crossings left after ordering the rows (0 = none). */
  crossings: number;
  /** For a card that stands for a copied block: every cell of the block (to check them all). */
  cardCells: Record<string, DagCell[]>;
  /** Ranges too big to draw cell by cell (SUM(E2:E8)), per formula: their data can be charted. */
  ranges: Record<string, DagRange[]>;
  /**
   * The calculus functions unfolded (DERIVADA("x^2 A1")): the function they take as text, as a
   * node of its own (f(x) = x²·A1) fed by the cells it names, that the calling formula uses.
   */
  analytic: Analytic[];
  /** Every arrow, from where a value is made to the formula that reads it (also when it reads it with an offset, T_{i-1}). */
  edges: [string, string][];
  /** Values of every formula with these data values (diagram names → value). */
  recompute(params: Record<string, number>): { outputs: Record<string, number | null>; errors: Record<string, string>; verdicts: Record<string, boolean> };
}

export interface Analytic {
  /** Its own name in the diagram (c3f1). */
  id: string;
  /** The formula that calls the function (c3). */
  of: string;
  kind: AnalyticKind;
  /** f, or f_{1}, f_{2}… when there are several. */
  symbol: string;
  /** The variable (x, t…). */
  v: string;
  /** The function in LaTeX, with \use{…} and \tangle{…} for the cells it names. */
  tex: string;
  /** The cell the text was typed in (B4), or null when it is written in the call itself. */
  source: string | null;
}

const INK = { light: '#25221d', dark: '#f2eee8' };

const SMALL_RANGE = 4;

function cellsIn(from: string, to: string): string[] {
  const a = parseKey(from), b = parseKey(to);
  const out: string[] = [];
  for (let r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r); r++)
    for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++) out.push(toKey(r, c));
  return out;
}

const isFormula = (raw?: string) => !!raw && raw.length > 1 && raw.startsWith('=');

function niceStep(v: number) {
  const span = Math.abs(v) || 1;
  return 10 ** (Math.floor(Math.log10(span)) - 2);
}

/**
 * The diagram of one cell, or of several (a selected range): each formula drawn as an equation,
 * with the formulas that feed it above, linked by arrows. Cells that aren't formulas are left out
 * of the roots; a range with no formula gives null.
 */
export function buildDag(wb: Workbook, computed: Computed, rootOrRoots: DagCell | DagCell[], opts: { depth: number; maxFormulas: number; /** Matrices that spilled: a matrix is drawn as one card. */ spills?: Spills; /** Functions as a textbook writes them, or as the cell does. */ style?: TexStyle }): Dag | null {
  const byId = new Map(wb.sheets.map((s) => [s.id, s]));
  const byName = new Map(wb.sheets.map((s) => [s.name.toLowerCase(), s]));
  const roots = (Array.isArray(rootOrRoots) ? rootOrRoots : [rootOrRoots]).filter((c) => isFormula(byId.get(c.sheetId)?.cells[c.key]?.raw));
  if (!roots.length) return null;
  const root = roots[0];

  const id = (c: DagCell) => `${c.sheetId}!${c.key}`;
  const valueOf = (c: DagCell): Value => computed[c.sheetId]?.[c.key] ?? null;
  const sheetOf = (c: DagCell) => byId.get(c.sheetId)!;
  const resolve = (from: Sheet, sheet: string | undefined) => (sheet ? byName.get(sheet.toLowerCase()) : from);
  /**
   * The function a calculus call takes as text: written in the call ("x^2 A1"), or typed in the
   * cell it names (B4 holds x sen(x)). Null when it comes from another formula's result.
   */
  const analyticText = (n: Extract<Node, { t: 'fn' }>, at: DagCell): string | null => {
    const a = n.args[0];
    if (a.t === 'str') return a.v;
    if (a.t !== 'ref') return null;
    const s = resolve(sheetOf(at), a.sheet);
    const raw = s?.cells[a.key]?.raw ?? '';
    return s && !isFormula(raw) && raw.trim() && !Number.isFinite(Number(raw.replace(',', '.'))) ? raw : null;
  };

  // Spilled matrices: the formula that wrote one is its card; its other cells point to it.
  const spills = opts.spills ?? {};
  const spillOf = (c: DagCell) => spills[c.sheetId]?.[c.key];
  const spilledInto = new Map(wb.sheets.map((s) => [s.id, spillTargets(spills[s.id])]));
  /** The anchors of the matrices a range reads from. */
  const anchorsIn = (sheetId: string, from: string, to: string): DagCell[] => {
    const a = parseKey(from), b = parseKey(to);
    return Object.entries(spills[sheetId] ?? {})
      .filter(([k, area]) => spillTouches(k, area, Math.min(a.r, b.r), Math.min(a.c, b.c), Math.max(a.r, b.r), Math.max(a.c, b.c)))
      .map(([key]) => ({ sheetId, key }));
  };
  /** The matrix a formula's cell stands for, written in bold with its block's name. */
  const matrixSymbol = (c: DagCell) => asMatrix(blockName(wb, sheetOf(c), spillRect(c.key, spillOf(c)!)).tex);

  // Copied blocks: one card per block, drawn from the first cell of it the walk meets.
  const formsBySheet = new Map<string, ReturnType<typeof relativeForms>>();
  const blockOf = (c: DagCell): Block | null => {
    const sheet = sheetOf(c);
    if (!isFormula(sheet.cells[c.key]?.raw)) return null;
    if (!formsBySheet.has(sheet.id)) formsBySheet.set(sheet.id, relativeForms(sheet));
    return copiedBlock(sheet, c.key, formsBySheet.get(sheet.id));
  };
  const blockKey = (c: DagCell, b: Block) => `${c.sheetId}!${rectLabel(b.rect)}`;
  const cardOfBlock = new Map<string, string>(); // block → the cell drawn for it
  const blocks = new Map<string, Block>(); // drawn cell → its block
  const readings = new Map<string, Reading>(); // drawn cell → its references with offsets
  /** Cells inside a drawn block: written with indices, not drawn; fixed while dragging. */
  const inner = new Set<string>();
  /** A cell of a block already drawn from another of its cells → that drawn cell. */
  const alias = new Map<string, string>();

  // 1. Walk up from the root through the formulas that feed it, level by level.
  const trees = new Map<string, Node | null>();
  const formulaIds: string[] = [];
  const depthOf = new Map<string, number>();
  const cells = new Map<string, DagCell>();
  let cut = 0;
  const queue: DagCell[] = [];
  for (const r of roots) {
    if (cells.has(id(r))) continue;
    // Several roots in one copied block: one card for the block.
    const rb = blockOf(r);
    const drawn = rb ? cardOfBlock.get(blockKey(r, rb)) : undefined;
    cells.set(id(r), r);
    if (drawn) {
      alias.set(id(r), drawn);
      continue;
    }
    if (rb) cardOfBlock.set(blockKey(r, rb), id(r));
    depthOf.set(id(r), 0);
    if (queue.length < opts.maxFormulas) queue.push(r);
    else cut++;
  }
  while (queue.length) {
    const cell = queue.shift()!;
    const cid = id(cell);
    formulaIds.push(cid);
    let tree: Node | null = null;
    try {
      tree = parseFormula(sheetOf(cell).cells[cell.key].raw);
    } catch {
      tree = null;
    }
    trees.set(cid, tree);
    if (!tree) continue;
    const matrices = matrixRanges(tree);
    const block = blockOf(cell);
    if (block) {
      blocks.set(cid, block);
      cardOfBlock.set(blockKey(cell, block), cid);
      readings.set(cid, readPieces(wb, computed, sheetOf(cell), cell.key, tree, block));
    }
    for (const n of walk(tree)) {
      const refs: DagCell[] = [];
      // DERIVADA("x^2 A1"): the cells its text names feed the unfolded function.
      if (isAnalytic(n)) {
        const text = analyticText(n as Extract<Node, { t: 'fn' }>, cell);
        if (text !== null) for (const key of cellsInText(text)) refs.push({ sheetId: cell.sheetId, key });
      }
      const s = n.t === 'ref' || n.t === 'range' ? resolve(sheetOf(cell), n.sheet) : null;
      if (s && n.t === 'ref') {
        // A cell of a spilled matrix comes from the formula that wrote the matrix.
        const anchor = spilledInto.get(s.id)?.get(n.key);
        refs.push({ sheetId: s.id, key: !isFormula(s.cells[n.key]?.raw) && anchor ? anchor : n.key });
      }
      if (s && n.t === 'range') {
        const ks = cellsIn(n.from, n.to);
        refs.push(...anchorsIn(s.id, n.from, n.to));
        // A whole matrix is one symbol (A, not a₁₁, a₁₂…): its cells aren't drawn one by one.
        if (ks.length <= SMALL_RANGE && !matrices.has(n)) refs.push(...ks.map((key) => ({ sheetId: s.id, key })));
      }
      for (const r of refs) {
        const rid = id(r);
        if (cells.has(rid)) continue;
        cells.set(rid, r);
        const d = depthOf.get(cid)! + 1;
        depthOf.set(rid, d);
        // A neighbour in the same copied block: an index, not a card (T_{i-1,j}).
        if (block && r.sheetId === cell.sheetId && inRect(block.rect, parseKey(r.key).r, parseKey(r.key).c) && isFormula(sheetOf(r).cells[r.key]?.raw)) {
          inner.add(rid);
          continue;
        }
        // A value copied down a column (=O5, =O6…) is a datum, not a chain of cards.
        if (copyOrigin(sheetOf(r), r.key)) continue;
        // A cell of another block that already has its card: an arrow from that card.
        const rb = blockOf(r);
        const drawn = rb ? cardOfBlock.get(blockKey(r, rb)) : undefined;
        if (drawn) {
          alias.set(rid, drawn);
          continue;
        }
        if (rb) cardOfBlock.set(blockKey(r, rb), rid);
        if (isFormula(sheetOf(r).cells[r.key]?.raw)) {
          if (d <= opts.depth && formulaIds.length + queue.length < opts.maxFormulas) queue.push(r);
          else cut++;
        }
      }
    }
  }
  const inDiagram = new Set(formulaIds);

  // 2. Names, with an address added where two different cells would read the same, and the
  // unit of the cell when the book uses units.
  const unitInfo = hasUnits(wb) ? inferUnits(wb) : null;
  const unitOf = (c: DagCell) => {
    // A unit read from the header is already in the label ("Temperatura (°C)").
    const found = unitInfo?.units[c.sheetId]?.[c.key];
    const u = found?.fromHeader ? undefined : found?.label;
    return u ? ` · ${u}` : '';
  };
  const names = new Map<string, { symbol: string; label: string }>();
  for (const [cid, c] of cells) {
    if (inner.has(cid) || alias.has(cid)) continue;
    const sheet = sheetOf(c);
    const n = nameOf(wb, sheet, computed[sheet.id] ?? {}, c.key);
    const where = sheet.id === root.sheetId ? c.key : `${sheet.name}!${c.key}`;
    names.set(cid, { symbol: n.symbol, label: `${n.label} · ${where}${unitOf(c)}` });
    const area = spillOf(c);
    // A formula that spills a matrix stands for the whole matrix.
    if (area && inDiagram.has(cid)) names.set(cid, { symbol: matrixSymbol(c), label: `${n.label} · matriz ${rectLabel(spillRect(c.key, area))}` });
  }
  // In a block's card, the formula and the data it reads by row or column carry indices.
  const indexed = new Map<string, string>(); // cell → its name with indices
  for (const [cid, reading] of readings) {
    const block = blocks.get(cid)!;
    const at = cells.get(cid)!;
    const range = rectLabel(block.rect);
    // An entry of a named matrix (K, k_1) keeps its matrix name (K_{3,3}), not a block index.
    const entry = matrixEntryName(wb, sheetOf(at), at.key);
    indexed.set(cid, entry ? entry.symbol : withIndex(reading.self.name.tex, reading.self.index));
    const n = names.get(cid)!;
    n.label = `${n.label} · fórmula copiada en ${at.sheetId === root.sheetId ? range : `${sheetOf(at).name}!${range}`} (${blockSize(block)} celdas)`;
    for (const [node, piece] of reading.pieces) {
      if (node.t !== 'ref' || (piece.di === null && piece.dj === null)) continue;
      const s = resolve(sheetOf(at), node.sheet);
      const rid = s ? id({ sheetId: s.id, key: node.key }) : '';
      const pieceEntry = s ? matrixEntryName(wb, s, node.key) : null;
      if (rid && !indexed.has(rid)) indexed.set(rid, pieceEntry ? pieceEntry.symbol : withIndex(piece.name.tex, piece.index));
    }
  }
  const bySymbol = new Map<string, string[]>();
  for (const [cid, n] of names) bySymbol.set(n.symbol, [...(bySymbol.get(n.symbol) ?? []), cid]);
  for (const ids of bySymbol.values()) {
    if (ids.length < 2) continue;
    // Tell them apart by what differs: the row (same column), the column (same row), or both.
    const keys = ids.map((cid) => parseKey(cells.get(cid)!.key));
    const sameCol = keys.every((k) => k.c === keys[0].c);
    const sameRow = keys.every((k) => k.r === keys[0].r);
    for (const cid of ids) {
      const n = names.get(cid)!;
      const key = cells.get(cid)!.key;
      const tag = sameCol ? key.replace(/^[A-Z]+/, '') : sameRow ? `\\mathrm{${key.replace(/\d+$/, '')}}` : `\\mathrm{${key}}`;
      const sub = /^(.*)_\{(.*)\}$/.exec(n.symbol);
      n.symbol = sub ? `${sub[1]}_{${sub[2]},${tag}}` : `${n.symbol}_{${tag}}`;
    }
  }

  // 3. Diagram names: formulas c0…, draggable data p0…
  const fname = new Map(formulaIds.map((cid, i) => [cid, `c${i}`]));
  const pname = new Map<string, string>();
  const parameters: Record<string, unknown> = {};
  const values: Record<string, number> = {};
  for (const [cid, c] of cells) {
    if (inDiagram.has(cid) || inner.has(cid) || alias.has(cid)) continue;
    const v = valueOf(c);
    if (typeof v !== 'number') continue; // text, empty cells and errors stay plain symbols
    const p = `p${pname.size}`;
    pname.set(cid, p);
    const step = niceStep(v);
    const digits = Math.max(0, Math.min(6, -Math.floor(Math.log10(step))));
    const copy = copyOrigin(sheetOf(c), c.key);
    const formulaBeyond = !copy && isFormula(sheetOf(c).cells[c.key]?.raw);
    parameters[p] = {
      value: v,
      min_value: v > 0 ? 0 : v < 0 ? v * 3 : -10,
      max_value: v > 0 ? v * 3 : v < 0 ? 0 : 10,
      step,
      digits,
      display: 'symbol',
      symbol: indexed.get(cid) ?? names.get(cid)!.symbol,
      label: names.get(cid)!.label + (formulaBeyond ? ' (fórmula, más arriba)' : copy ? ` (copia de ${copy.origin}: el mismo valor en ${copy.count} celdas)` : ''),
      pixels_per_step: 7,
      color: INK,
      order: pname.size - 1,
    };
    values[p] = v;
  }

  // 4. Each formula as LaTeX.
  const edges: [string, string][] = [];
  /** A range read as a matrix: its name (from the dictionary or a header), in bold. */
  const pieceTex = (n: Node, at: DagCell) => {
    const tree = trees.get(id(at));
    const p = tree ? readPieces(wb, computed, sheetOf(at), at.key, tree, null).pieces.get(n) : undefined;
    return p ? asMatrix(p.name.tex) : null;
  };
  const toTex = (tree: Node, at: DagCell): string => {
    const here = fname.get(id(at))!;
    const ref = (c: DagCell) => {
      const cid = alias.get(id(c)) ?? id(c);
      if (inner.has(cid)) return indexed.get(cid) ?? names.get(cid)?.symbol ?? `\\mathrm{${c.key}}`;
      if (inDiagram.has(cid) && cid !== id(at)) {
        const src = fname.get(cid)!;
        if (!edges.some(([a, b]) => a === src && b === here)) edges.push([src, here]);
        return `\\use{${src}}`;
      }
      if (pname.has(cid)) return `\\tangle{${pname.get(cid)}}`;
      return names.get(cid)?.symbol ?? `\\mathrm{${c.key}}`;
    };
    const matrices = matrixRanges(tree);
    /** An arrow from the card of a spilled matrix (or of anything) to this card. */
    const from = (cid: string) => {
      const src = fname.get(cid)!;
      if (!edges.some(([a, b]) => a === src && b === here)) edges.push([src, here]);
      return src;
    };
    return formulaTex(tree, {
      ref: (n) => {
        const s = resolve(sheetOf(at), n.sheet);
        // An entry of a spilled matrix: X_{row,column}, with an arrow from the formula that wrote it.
        const anchor = s && !isFormula(s.cells[n.key]?.raw) ? spilledInto.get(s.id)?.get(n.key) : undefined;
        const aid = anchor ? id({ sheetId: s!.id, key: anchor }) : '';
        if (anchor && inDiagram.has(aid)) {
          from(aid);
          const p = parseKey(n.key), q = parseKey(anchor);
          return `${names.get(aid)!.symbol}_{${p.r - q.r + 1},${p.c - q.c + 1}}`;
        }
        // Inside a block's card, a neighbour of the block reads with its offset (T_{i-1,j}),
        // unless it is an entry of a named matrix: then it keeps that name (k^{(1)}_{3,3}).
        const named = s && matrixEntryName(wb, s, n.key);
        const piece = named ? undefined : readings.get(id(at))?.pieces.get(n);
        const rid = s ? id({ sheetId: s.id, key: n.key }) : '';
        if (piece && (inner.has(rid) || alias.get(rid) === id(at))) return withIndex(piece.name.tex, piece.index);
        // Another block's card read with an offset (t_{i-1}): keep the offset, the arrow still comes from that card.
        const cid = alias.get(rid) ?? rid;
        if (piece && (piece.di || piece.dj) && inDiagram.has(cid) && cid !== id(at)) {
          const src = fname.get(cid)!;
          const here = fname.get(id(at))!;
          if (!edges.some(([a, b]) => a === src && b === here)) edges.push([src, here]);
          return withIndex(piece.name.tex, piece.index);
        }
        return s ? ref({ sheetId: s.id, key: n.key }) : `\\mathrm{${n.key}}`;
      },
      range: (n) => {
        const s = resolve(sheetOf(at), n.sheet);
        const ks = cellsIn(n.from, n.to);
        if (s && matrices.has(n)) {
          // Exactly a spilled matrix drawn in the diagram: its card, with an arrow.
          const whole = anchorsIn(s.id, n.from, n.to).find((a) => rectLabel(spillRect(a.key, spillOf(a)!)) === `${n.from}:${n.to}` && inDiagram.has(id(a)));
          if (whole) return `\\use{${from(id(whole))}}`;
          for (const a of anchorsIn(s.id, n.from, n.to)) if (inDiagram.has(id(a))) from(id(a));
          return pieceTex(n, at) ?? `\\boldsymbol{\\mathrm{[${n.from}{:}${n.to}]}}`;
        }
        if (s && ks.length <= SMALL_RANGE) return ks.map((key) => ref({ sheetId: s.id, key })).join(',\\,');
        return `\\mathrm{${n.from}{:}${n.to}}`;
      },
      // SUM of a long range as Σ; of a few cells, written out as a sum.
      fn: (n, go) => {
        if (isAnalytic(n)) {
          const v = variableOf(n);
          const args = (i: number) => (n.args[i] && n.args[i].t !== 'str' ? go(n.args[i]) : null);
          const text = analyticText(n, at);
          // The function is another formula's result (EVALUAR(B7; x₀), B7 = DERIVADA(…)): its card is f.
          if (text === null) return callTex(n.f as AnalyticKind, go(n.args[0]), v, args);
          const source = n.args[0].t === 'ref' ? n.args[0].key : null;
          const a: Analytic = { id: `${here}f${analytic.length + 1}`, of: here, kind: n.f as AnalyticKind, symbol: '', v, tex: '', source };
          a.tex = functionTex(text, v, (key) => ref({ sheetId: at.sheetId, key }));
          analytic.push(a);
          // The calling formula uses the function like any other producer: \use{c3f1}.
          return callTex(a.kind, `\\use{${a.id}}`, v, args);
        }
        if (n.f !== 'SUM' || opts.style === 'planilla') return null;
        const [only] = n.args;
        if (n.args.length === 1 && only.t === 'range' && cellsIn(only.from, only.to).length > SMALL_RANGE) return `\\sum ${go(only)}`;
        return n.args.map(go).join(' + ').replace(/,\\,/g, ' + ');
      },
    }, opts.style);
  };
  const analytic: Analytic[] = [];
  const formulas = formulaIds.map((cid) => {
    const tree = trees.get(cid);
    const at = cells.get(cid)!;
    const body = tree ? toTex(tree, at) : `\\text{(no se pudo leer la fórmula)}`;
    return { cid, name: fname.get(cid)!, symbol: indexed.get(cid) ?? names.get(cid)!.symbol, label: names.get(cid)!.label, body };
  });
  // f when there is one function in the diagram; f₁, f₂… when there are several.
  analytic.forEach((a, i) => (a.symbol = analytic.length === 1 ? 'f' : `f_{${i + 1}}`));

  // Big ranges each formula reads, to chart their data on request.
  const ranges: Record<string, DagRange[]> = {};
  for (const f of formulas) {
    const tree = trees.get(f.cid);
    if (!tree) continue;
    const at = cells.get(f.cid)!;
    for (const n of walk(tree)) {
      if (n.t !== 'range') continue;
      const s = resolve(sheetOf(at), n.sheet);
      const keys = cellsIn(n.from, n.to);
      if (!s || keys.length <= SMALL_RANGE) continue;
      const ref = `${s.id === at.sheetId ? '' : `'${s.name}'!`}${n.from}:${n.to}`;
      if (!(ranges[f.name] ??= []).some((r) => r.ref === ref)) ranges[f.name].push({ sheetId: s.id, ref, keys });
    }
  }

  // 5. Which data each formula depends on, directly or through other formulas.
  const directParams = new Map<string, Set<string>>();
  for (const f of formulas) directParams.set(f.name, new Set([...f.body.matchAll(/\\tangle\{(\w+)\}/g)].map((m) => m[1])));
  const inputsOf = (name: string, seen = new Set<string>()): Set<string> => {
    if (seen.has(name)) return new Set();
    seen.add(name);
    const out = new Set(directParams.get(name));
    for (const [src, dst] of edges) if (dst === name) inputsOf(src, seen).forEach((p) => out.add(p));
    return out;
  };

  // 6. Rows and crossings (layout.ts), and a color for each producer.
  const order = formulas.map((f) => f.name).reverse(); // data first, the root last
  const rows = formulaRows(order, edges);
  // Where each arrow lands in its target: uses written further left take arrows further left.
  const ports: Record<string, number> = {};
  for (const f of formulas) {
    const used = [...new Set([...f.body.matchAll(/\\use\{([^}]*)\}/g)].map((m) => m[1]))];
    used.forEach((src, i) => (ports[`${src}>${f.name}`] = (i + 1) / (used.length + 1) - 0.5));
  }
  // In a loop the arrow that closes it would point up: it is left out of the drawing.
  const down = edges.filter(([src, dst]) => rows[src] < rows[dst]);
  const { layers, routes, crossings } = orderAndRoute(order, rows, down, { ports });
  const producers = order.filter((n) => edges.some(([src]) => src === n));
  const colorOf = (n: string) => (producers.includes(n) ? { light: PRODUCER_COLORS[producers.indexOf(n) % PRODUCER_COLORS.length].light, dark: PRODUCER_COLORS[producers.indexOf(n) % PRODUCER_COLORS.length].dark } : INK);

  // 7. A small workbook with only the cells in the diagram, to recalculate quickly while dragging.
  const formulaCell: Record<string, DagCell> = {};
  const paramCell: Record<string, DagCell> = {};
  for (const f of formulas) formulaCell[f.name] = cells.get(f.cid)!;
  for (const [cid, p] of pname) paramCell[p] = cells.get(cid)!;
  const fixedRaw = (v: Value) => (v === null ? '' : isError(v) ? v.error : typeof v === 'string' ? `'${v}` : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : String(v));
  const recompute = (params: Record<string, number>) => {
    const mini: Workbook = { ...wb, sheets: wb.sheets.map((s) => ({ ...s, cells: {} })) };
    const target = new Map(mini.sheets.map((s) => [s.id, s]));
    // Big ranges and cells beyond the diagram keep the values they have in the sheet.
    for (const cid of formulaIds) {
      const tree = trees.get(cid);
      const at = cells.get(cid)!;
      if (!tree) continue;
      for (const n of walk(tree)) {
        if (n.t !== 'range') continue;
        const s = resolve(sheetOf(at), n.sheet);
        if (!s) continue;
        const used = Object.keys(s.cells).filter((k) => {
          const p = parseKey(k), a = parseKey(n.from), b = parseKey(n.to);
          return p.r >= Math.min(a.r, b.r) && p.r <= Math.max(a.r, b.r) && p.c >= Math.min(a.c, b.c) && p.c <= Math.max(a.c, b.c);
        });
        for (const k of used) {
          // Cells a matrix in the diagram spills into stay empty, so it can spill again.
          const anchor = spilledInto.get(s.id)?.get(k);
          if (anchor && inDiagram.has(id({ sheetId: s.id, key: anchor }))) continue;
          target.get(s.id)!.cells[k] = { raw: fixedRaw(computed[s.id]?.[k] ?? null) };
        }
      }
    }
    for (const [cid, c] of cells) {
      const sheet = target.get(c.sheetId)!;
      if (inDiagram.has(cid)) sheet.cells[c.key] = { raw: sheetOf(c).cells[c.key].raw };
      else sheet.cells[c.key] = { raw: pname.has(cid) ? String(params[pname.get(cid)!] ?? valueOf(c)) : fixedRaw(valueOf(c)) };
    }
    const out = evaluateWorkbook(mini).values;
    const outputs: Record<string, number | null> = {};
    const errors: Record<string, string> = {};
    // A formula that answers VERDADERO or FALSO is a check: its card says if it holds.
    const verdicts: Record<string, boolean> = {};
    for (const f of formulas) {
      const c = cells.get(f.cid)!;
      const v = out[c.sheetId]?.[c.key] ?? null;
      outputs[f.name] = typeof v === 'number' ? v : null;
      if (typeof v === 'boolean') verdicts[f.name] = v;
      if (isError(v)) errors[f.name] = v.error;
    }
    return { outputs, errors, verdicts };
  };

  const first = recompute(values);
  const state = {
    formulas: formulas.map((f) => ({
      name: f.name,
      lhs: f.symbol,
      tex: f.body,
      out_note: null,
      inputs: [...inputsOf(f.name)].sort(),
      label: f.label,
      symbol: f.symbol,
      digits: 3,
      has_fn: true,
      color: colorOf(f.name),
    })),
    layers,
    routes,
    parameters,
    notes: {},
    values,
    committed_values: { ...values },
    outputs: first.outputs,
    committed_outputs: first.outputs,
    output_errors: first.errors,
    verdicts: first.verdicts,
    dragging: false,
    legend: true,
    theme: 'auto',
    selected: '',
    hovered: '',
    error: '',
    interactive: true,
  };
  const cardCells: Record<string, DagCell[]> = {};
  for (const [cid, block] of blocks) {
    const at = cells.get(cid)!;
    const all: DagCell[] = [];
    for (let r = block.rect.r0; r <= block.rect.r1; r++)
      for (let c = block.rect.c0; c <= block.rect.c1; c++) all.push({ sheetId: at.sheetId, key: toKey(r, c) });
    cardCells[fname.get(cid)!] = all;
  }
  return { state, formulaCell, paramCell, cardCells, cut, crossings, ranges, analytic, edges, recompute };
}

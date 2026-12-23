import { colName, toKey, type Rect } from '../model/address';
import type { Sheet, Value, Workbook } from '../model/types';
import { isError } from '../model/types';
import { blockVarId, cellVarId, colVarId, headerFor, isUnitHeader, rowVarId, symbolFromHeader, symbolToTex } from '../equations/names';

// What a column, a row or a block of cells is called in the notation.
//
// A name is either CONFIRMED (the person wrote it in the variable dictionary) or PROPOSED
// (Cells read it from a header). Proposed names are shown, but marked as such until the
// person confirms or changes them (right click on the symbol in the notation bar).
// With neither, the address is used: the column letter, the row number, the block's range.

export interface LineName {
  /** LaTeX of the name, without indices. */
  tex: string;
  /** LaTeX of its address (C, fila 5, [B2:F10], B4), to show variables as cells instead. */
  addressTex: string;
  /** The dictionary entry that holds (or would hold) this name. */
  varId: string;
  /** Where it applies, in words: "columna C", "fila 5", "bloque B2:F10". */
  scope: string;
  status: 'confirmed' | 'proposed' | 'address';
  /** The symbol as a person types it ("Cantidad", "K_zt"): the confirmed or the proposed one. */
  symbol?: string;
  /** The header it was read from, or the label written in the dictionary. */
  label?: string;
}

const STOPWORDS = /^(de|del|la|el|en|y|a|al|por|con|las|los|un|una|para)$/i;

/**
 * A short name proposed from a header: "b (m)" → b, "J=b*h3/12" → J, "Cantidad" → Cantidad,
 * "Precio unitario ($)" → Precio. Null when nothing in the header looks like a name.
 */
export function proposeFromHeader(header: string): string | null {
  if (isUnitHeader(header)) return null; // «ton/m2» is a unit, not a name (it gave t_on)
  const short = symbolFromHeader(header);
  if (short) return short;
  const words = header.replace(/\([^)]*\)/g, ' ').split(/[\s·:/,;]+/).filter((w) => /^[A-Za-zÁÉÍÓÚÑáéíóúñα-ωΑ-Ω][\wÁÉÍÓÚÑáéíóúñ']*$/.test(w) && !STOPWORDS.test(w));
  const first = words[0];
  return first ? first.slice(0, 14) : null;
}

const isText = (v: Value | undefined): v is string => typeof v === 'string' && v.trim() !== '' && !isError(v as Value);

function named(wb: Workbook, varId: string, scope: string, header: string | null, fallbackTex: string): LineName {
  const own = wb.vars?.[varId];
  if (own?.symbol) return { tex: symbolToTex(own.symbol), addressTex: fallbackTex, varId, scope, status: 'confirmed', symbol: own.symbol, label: own.label };
  const proposal = header ? proposeFromHeader(header) : null;
  if (proposal) return { tex: symbolToTex(proposal), addressTex: fallbackTex, varId, scope, status: 'proposed', symbol: proposal, label: header! };
  return { tex: fallbackTex, addressTex: fallbackTex, varId, scope, status: 'address' };
}

/** The name of column `c`, read from the header above row `fromRow` (the top of the block). */
export function columnName(wb: Workbook, sheet: Sheet, values: Record<string, Value>, c: number, fromRow: number): LineName {
  const letter = colName(c);
  return named(wb, colVarId(sheet.id, `${letter}1`), `columna ${letter}`, headerFor(sheet, values, toKey(fromRow, c), true), `\\mathrm{${letter}}`);
}

/** The name of row `r`, read from the text to the left of column `fromCol`. */
export function rowName(wb: Workbook, sheet: Sheet, values: Record<string, Value>, r: number, fromCol: number): LineName {
  let header: string | null = null;
  for (let c = fromCol - 1; c >= Math.max(0, fromCol - 8) && !header; c--) {
    const v = values[toKey(r, c)];
    if (isText(v)) header = v;
  }
  return named(wb, rowVarId(sheet.id, r), `fila ${r + 1}`, header, `\\mathrm{fila\\,${r + 1}}`);
}

/** The name of a block of cells (a 2D field). No header proposes it: only the dictionary. */
export function blockName(wb: Workbook, sheet: Sheet, rect: Rect): LineName {
  const range = `${toKey(rect.r0, rect.c0)}:${toKey(rect.r1, rect.c1)}`;
  return named(wb, blockVarId(sheet.id, range), `bloque ${range}`, null, `\\mathrm{[${range.replace(':', '{:}')}]}`);
}

/** Adds indices to a name, keeping a subscript it already has: J_{alma} + i → J_{alma,i}. */
export function withIndex(tex: string, index: string): string {
  if (!index) return tex;
  const sub = /^(.*)_\{([^{}]*)\}$/.exec(tex);
  // A header that already carries the index («Wi», «Qi»: W_i) takes it once, not twice (W_{i,i}).
  const letter = /^([ij])([+-]\d+)?$/.exec(index)?.[1];
  if (sub && letter && sub[2] === letter) return `${sub[1]}_{${index}}`;
  return sub ? `${sub[1]}_{${sub[2]},${index}}` : `{${tex}}_{${index}}`;
}

/** An index with its offset: ("i", 0) → i, ("i", -1) → i-1, ("j", 2) → j+2. */
export const offsetIndex = (name: string, d: number) => (d === 0 ? name : `${name}${d > 0 ? '+' : '-'}${Math.abs(d)}`);

/** The name of one fixed cell: its own entry, its column's, a header near it, or its address. */
export function cellName(wb: Workbook, sheet: Sheet, values: Record<string, Value>, key: string): LineName {
  const own = wb.vars?.[cellVarId(sheet.id, key)];
  const addressTex = `\\mathrm{${key}}`;
  if (own?.symbol) return { tex: symbolToTex(own.symbol), addressTex, varId: cellVarId(sheet.id, key), scope: `celda ${key}`, status: 'confirmed', symbol: own.symbol, label: own.label };
  const col = wb.vars?.[colVarId(sheet.id, key)];
  if (col?.symbol) return { tex: symbolToTex(col.symbol), addressTex, varId: colVarId(sheet.id, key), scope: `columna ${key.replace(/\d+$/, '')}`, status: 'confirmed', symbol: col.symbol, label: col.label };
  return named(wb, cellVarId(sheet.id, key), `celda ${key}`, headerFor(sheet, values, key), `\\mathrm{${key}}`);
}

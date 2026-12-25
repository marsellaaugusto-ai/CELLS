// The detail of the account chosen in the diagram (the formula it starts from): what it is, its
// equation with the numbers in place of the symbols, what it reads and what reads it in the
// book, and whether it holds. Also the glossary of every symbol in the diagram. Pure: the panel
// (CardDetail.tsx) and the PDF (exportDiagrams.ts) draw from these.

import type { Workbook } from '../model/types';
import { parseKey } from '../model/address';
import { formulaRefs } from '../components/formulaRefs';
import type { Dag, DagCell } from './dag';
import type { MotorModel } from './motorModel';
import { diagramNumber } from './numbers';

export interface DetailInput {
  id: string;
  /** Its symbol, in LaTeX (a range: its reference as text). */
  symbol: string;
  what: string;
  cell: string;
  /** Where it is, to go there (not for a range). */
  at?: DagCell;
  value: string;
}

export interface CardDetail {
  id: string;
  title: string;
  cell: string;
  /** The equation as written, and with the numbers in place of the symbols (LaTeX). */
  tex: string;
  texNumbers: string;
  value: string;
  inputs: DetailInput[];
  /** The cells of the book whose formulas read this one ("F7", "'Hoja 2'!B3"). */
  usedBy: { name: string; at: DagCell }[];
  /** VERDADERO / FALSO formulas: whether it holds. */
  holds: boolean | null;
  error: string | null;
}

/** What each node of a diagram shows: its value as text, for numbers, results and ranges. */
export function valueTexts(dag: Dag, model: MotorModel, text?: (id: string) => string | null): (id: string) => string {
  const values = dag.state.values as Record<string, number>;
  const outputs = dag.state.outputs as Record<string, number | null>;
  const errors = (dag.state.output_errors ?? {}) as Record<string, string>;
  const verdicts = (dag.state.verdicts ?? {}) as Record<string, boolean>;
  const digits = new Map(model.datos.map((d) => [d.id, d.digits]));
  return (id) => {
    if (id in values) return diagramNumber(values[id], digits.get(id) ?? 3);
    if (errors[id]) return errors[id];
    if (id in verdicts) return verdicts[id] ? 'VERDADERO' : 'FALSO';
    const v = outputs[id];
    if (v !== null && v !== undefined && Number.isFinite(v)) return diagramNumber(v, 3);
    const o = model.objects.find((x) => x.id === id);
    if (o) return `${o.ref} (${o.dim})`;
    return text?.(id) ?? '—';
  };
}

/** A number written in LaTeX: the decimal comma without the space TeX puts after a comma. */
export const texNumber = (s: string) => s.replace(/,/g, '{,}').replace(/\./g, '{.}').replace(/\s/g, '\\,');

/** A body with \use{id} and \tangle{id} replaced by each value (in parentheses when negative). */
export function withNumbers(body: string, shown: (id: string) => string): string {
  return body.replace(/\\(?:use|tangle)\{(\w+)\}/g, (match, id: string) => {
    const s = shown(id);
    if (s === '—') return match; // no number (a function, f′(2)): its symbol stays
    if (!/^[−-]?[\d.,\s]+(e[−-]?\d+)?$/i.test(s)) return `\\text{${s.replace(/[{}\\]/g, '')}}`;
    const t = texNumber(s.replace('−', '-'));
    return s.startsWith('-') || s.startsWith('−') ? `\\left(${t}\\right)` : `{${t}}`;
  });
}

/** Where a cell is, as written in the diagram: "B4", or "'Hoja 2'!B4" on another sheet. */
export function cellName(wb: Workbook, c: DagCell | undefined, here: string): string {
  if (!c) return '';
  if (c.sheetId === here) return c.key;
  const name = wb.sheets.find((s) => s.id === c.sheetId)?.name ?? '';
  return `${/^[\p{L}_][\p{L}\d_]*$/u.test(name) ? name : `'${name}'`}!${c.key}`;
}

/** The cells of the book whose formulas read `cell` (directly, or through a range that holds it). At most `max`. */
export function usersOf(wb: Workbook, cell: DagCell, max = 30): DagCell[] {
  const at = parseKey(cell.key);
  const sheetName = wb.sheets.find((s) => s.id === cell.sheetId)?.name.toLowerCase();
  const out: DagCell[] = [];
  for (const s of wb.sheets) {
    for (const [key, c] of Object.entries(s.cells)) {
      const raw = c?.raw;
      if (typeof raw !== 'string' || !raw.startsWith('=')) continue;
      if (s.id === cell.sheetId && key === cell.key) continue;
      const hit = formulaRefs(raw).some((r) => {
        const target = r.sheet ? r.sheet.toLowerCase() : s.name.toLowerCase();
        if (target !== sheetName) return false;
        return at.r >= r.rect.r0 && at.r <= r.rect.r1 && at.c >= r.rect.c0 && at.c <= r.rect.c1;
      });
      if (hit) out.push({ sheetId: s.id, key });
      if (out.length >= max) return out;
    }
  }
  return out.sort((a, b) => (a.sheetId === b.sheetId ? parseKey(a.key).r - parseKey(b.key).r || parseKey(a.key).c - parseKey(b.key).c : 0));
}

/** A card's title without the cell it already ends with ("Celda B1 · B1" → "Celda B1"). */
export const titleOnly = (title: string, key?: string) => (key && title.endsWith(` · ${key}`) ? title.slice(0, -(key.length + 3)) : title);

/** The detail of one formula's card. */
export function cardDetail(wb: Workbook, dag: Dag, model: MotorModel, id: string, shown: (id: string) => string): CardDetail | null {
  const card = model.cards.find((c) => c.id === id);
  if (!card) return null;
  const cell = dag.formulaCell[id];
  const here = cell?.sheetId ?? '';
  const verdicts = (dag.state.verdicts ?? {}) as Record<string, boolean>;
  const errors = (dag.state.output_errors ?? {}) as Record<string, string>;
  const inputs: DetailInput[] = card.inputs.map((x) => {
    const d = model.datos.find((p) => p.id === x);
    const o = model.objects.find((p) => p.id === x);
    const f = model.cards.find((p) => p.id === x);
    return {
      id: x,
      symbol: o ? `\\text{${o.ref}}` : model.symbols[x] ?? '?',
      what: d ? titleOnly(d.label, d.cell?.key) : (o ? `${o.kind === 'vector' ? 'rango' : 'matriz'} ${o.dim}` : titleOnly(f?.title ?? '', dag.formulaCell[x]?.key)),
      cell: o ? o.ref : cellName(wb, dag.formulaCell[x] ?? dag.paramCell[x], here),
      at: o ? { sheetId: o.sheetId, key: o.keys[0] } : dag.formulaCell[x] ?? dag.paramCell[x],
      value: o ? o.dim : shown(x),
    };
  });
  const withSymbols = (body: string) => body.replace(/\\(?:use|tangle)\{(\w+)\}/g, (_, x: string) => {
    const o = model.objects.find((y) => y.id === x);
    return `{${model.symbols[x] ?? (o ? `\\text{${o.ref}}` : '?')}}`;
  });
  return {
    id,
    title: titleOnly(card.title, cell?.key),
    cell: cellName(wb, cell, here),
    tex: `${card.symbol} = ${withSymbols(card.body)}`,
    texNumbers: `${card.symbol} = ${withSymbols(withNumbers(card.body, (x) => model.objects.find((o) => o.id === x)?.ref ?? shown(x)))}`,
    value: shown(id),
    inputs,
    usedBy: cell ? usersOf(wb, cell).map((c) => ({ name: cellName(wb, c, here), at: c })) : [],
    holds: id in verdicts ? verdicts[id] : null,
    error: errors[id] ?? null,
  };
}

export interface GlossaryRow {
  /** LaTeX (a range: \text{A1:A9}). */
  symbol: string;
  what: string;
  cell: string;
  value: string;
  kind: 'dato' | 'resultado' | 'rango';
}

/** Every symbol of a diagram: its numbers, its ranges and its results, in that order. */
export function glossaryRows(wb: Workbook, model: MotorModel, shown: (id: string) => string, here: string): GlossaryRow[] {
  return [
    ...model.datos.map((d): GlossaryRow => ({ symbol: d.symbol, what: titleOnly(d.label, d.cell?.key), cell: cellName(wb, d.cell, here), value: shown(d.id), kind: 'dato' })),
    ...model.objects.map((o): GlossaryRow => ({ symbol: `\\text{${o.ref}}`, what: o.kind === 'vector' ? 'rango que se usa entero' : 'matriz que se usa entera', cell: o.ref, value: o.dim, kind: 'rango' })),
    ...model.cards.map((c): GlossaryRow => ({ symbol: c.symbol, what: titleOnly(c.title, c.code), cell: c.code, value: c.kind === 'function' ? `función de ${c.v ?? 'x'}` : shown(c.id), kind: 'resultado' })),
  ];
}

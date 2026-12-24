// What the equation diagram draws with motor-esquemas, read from a Dag: a pill for each number
// (it can be dragged), a card for each formula, and a card for each calculus function unfolded
// from its text (f(x) = …). Pure: the page is built from this in motorMount.ts.
// A big range a formula reads (SUMA(E2:E80), a matrix) is an object of its own: a vector or
// matrix pill with its dimension, wired to every card that reads it.

import type { Dag, DagCell } from './dag';
import { parseKey } from '../model/address';

export interface MotorDato {
  id: string;
  /** Its symbol, in LaTeX. */
  symbol: string;
  label: string;
  cell: DagCell;
  value: number;
  min: number;
  max: number;
  step: number;
  digits: number;
}

export interface MotorCard {
  id: string;
  kind: 'formula' | 'function';
  title: string;
  /** The cell, as the card's code («B12»); the function's own cell for an unfolded function. */
  code: string;
  /** Its symbol (the left side), in LaTeX. */
  symbol: string;
  /** The right side, in LaTeX, with \use{id} and \tangle{id} for what it reads. */
  body: string;
  /** What it reads, in the order it appears. */
  inputs: string[];
  /** For a function: the variable it is written in. */
  v?: string;
  /** For a function: the cell its text was typed in, if not in the call. */
  source?: string | null;
}

/** A big range read whole: drawn as a vector (one row or column) or a matrix pill. */
export interface MotorObject {
  id: string;
  /** As written: "E2:E8", or "'Hoja 2'!E2:E8". */
  ref: string;
  sheetId: string;
  /** Its cells, row by row. */
  keys: string[];
  rows: number;
  cols: number;
  kind: 'vector' | 'matriz';
  /** "n = 7" or "[3×4]". */
  dim: string;
}

export interface MotorModel {
  datos: MotorDato[];
  cards: MotorCard[];
  objects: MotorObject[];
  /** Inputs that close a loop (an iterative calculation), drawn as dashed return cables: [from, to]. */
  loops: [string, string][];
  /** Every symbol by id (data, formulas and functions), in LaTeX. */
  symbols: Record<string, string>;
  /** The color (0 to 7) of each id that goes along a cable. */
  colors: Map<string, number>;
}

type Param = { value: number; min_value: number; max_value: number; step: number; digits: number; symbol: string; label: string };
type Formula = { name: string; lhs: string; tex: string; label: string };

/** The ids a body reads, in order, once each. */
export const inputsOf = (body: string) => [...new Set([...body.matchAll(/\\(?:use|tangle)\{(\w+)\}/g)].map((m) => m[1]))];

const VERB: Record<string, string> = { DERIVATIVE: 'deriva', NDERIV: 'deriva', INTEGRATE: 'integra', EVALEXPR: 'evalúa' };

export function motorModel(dag: Dag): MotorModel {
  const params = dag.state.parameters as Record<string, Param>;
  const formulas = dag.state.formulas as Formula[];
  const datos: MotorDato[] = Object.entries(params).map(([id, p]) => ({
    id,
    symbol: p.symbol,
    label: p.label,
    cell: dag.paramCell[id],
    value: p.value,
    min: p.min_value,
    max: p.max_value,
    step: p.step,
    digits: p.digits,
  }));
  const cards: MotorCard[] = [];
  for (const f of formulas) {
    // The functions a formula unfolds go just before it.
    for (const a of dag.analytic.filter((x) => x.of === f.name)) {
      cards.push({
        id: a.id,
        kind: 'function',
        title: `La función que ${VERB[a.kind]} ${dag.formulaCell[f.name]?.key ?? ''}`.trim(),
        code: dag.formulaCell[f.name]?.key ?? '',
        symbol: `${a.symbol}(${a.v})`,
        body: a.tex,
        inputs: inputsOf(a.tex),
        v: a.v,
        source: a.source,
      });
    }
    // What it reads by symbol, then what it reads with an offset (T_{i-1}: an arrow, no marker).
    const read = inputsOf(f.tex);
    for (const [src, dst] of dag.edges) if (dst === f.name && src !== f.name && !read.includes(src)) read.push(src);
    cards.push({ id: f.name, kind: 'formula', title: f.label, code: dag.formulaCell[f.name]?.key ?? '', symbol: f.lhs, body: f.tex, inputs: read });
  }
  // Big ranges: one object each (two formulas reading E2:E80 share it), read after the symbols.
  const objects: MotorObject[] = [];
  for (const c of cards) {
    for (const r of dag.ranges[c.id] ?? []) {
      let o = objects.find((x) => x.sheetId === r.sheetId && x.ref === r.ref);
      if (!o) {
        o = { id: `rng${objects.length}`, ref: r.ref, sheetId: r.sheetId, keys: r.keys, ...shapeOf(r.keys) };
        objects.push(o);
      }
      if (!c.inputs.includes(o.id)) c.inputs.push(o.id);
    }
  }
  const dropped = dropLoops(cards);
  // A few loops are drawn as return cables; many (a field solved by iterating) would only be noise.
  const loops = dropped.length <= MAX_LOOPS ? dropped : [];
  for (const [from, to] of loops) cards.find((c) => c.id === to)?.inputs.push(from);
  const symbols: Record<string, string> = {};
  datos.forEach((d) => (symbols[d.id] = d.symbol));
  formulas.forEach((f) => (symbols[f.name] = f.lhs));
  dag.analytic.forEach((a) => (symbols[a.id] = a.symbol));
  // A color per symbol, in order (the glossary and the detail only tell them apart).
  const colors = new Map([...cards.map((c) => c.id), ...datos.map((d) => d.id), ...objects.map((o) => o.id)].map((id, i) => [id, i % 8]));
  return { datos, cards, objects, loops, symbols, colors };
}

/** At most this many loop inputs are drawn as return cables. */
export const MAX_LOOPS = 4;

/** Rows, columns, kind and dimension of a range's cells (row by row). */
export function shapeOf(keys: string[]): Pick<MotorObject, 'rows' | 'cols' | 'kind' | 'dim'> {
  if (!keys.length) return { rows: 0, cols: 0, kind: 'vector', dim: 'n = 0' };
  const a = parseKey(keys[0]), b = parseKey(keys[keys.length - 1]);
  const rows = Math.abs(b.r - a.r) + 1, cols = Math.abs(b.c - a.c) + 1;
  const vector = rows === 1 || cols === 1;
  return { rows, cols, kind: vector ? 'vector' : 'matriz', dim: vector ? `n = ${rows * cols}` : `[${rows}×${cols}]` };
}

/** A grid of at most `max`×`max`, taking evenly spaced rows and columns of a bigger one. */
export function sampleGrid<T>(grid: T[][], max = 20): T[][] {
  const pick = (n: number) => (n <= max ? [...Array(n).keys()] : Array.from({ length: max }, (_, i) => Math.round((i * (n - 1)) / (max - 1))));
  const rows = pick(grid.length), cols = pick(Math.max(0, ...grid.map((r) => r.length)));
  return rows.map((i) => cols.map((j) => grid[i][j]));
}

/**
 * Formulas in a loop (a plate, a flow solved by iterating) read each other: the input that
 * closes each loop is taken out of the inputs and returned. The engine draws a few of them as
 * return cables; the symbol always shows in the equation.
 */
function dropLoops(cards: MotorCard[]): [string, string][] {
  const dropped: [string, string][] = [];
  const byId = new Map(cards.map((c) => [c.id, c]));
  const state = new Map<string, 'open' | 'done'>();
  const visit = (c: MotorCard) => {
    state.set(c.id, 'open');
    c.inputs = c.inputs.filter((id) => {
      const from = byId.get(id);
      if (!from) return true;
      if (state.get(id) === 'open') {
        dropped.push([id, c.id]); // back to a card still being visited: a loop
        return false;
      }
      if (!state.has(id)) visit(from);
      return true;
    });
    state.set(c.id, 'done');
  };
  for (const c of [...cards].reverse()) if (!state.has(c.id)) visit(c);
  return dropped;
}

// What the equation diagram draws with motor-esquemas, read from a Dag: a pill for each number
// (it can be dragged), a card for each formula, and a card for each calculus function unfolded
// from its text (f(x) = …). Pure: the page is built from this in motorMount.ts.

import type { Dag, DagCell } from './dag';
import { colorear } from '../vendor/motor-esquemas/colores';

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

export interface MotorModel {
  datos: MotorDato[];
  cards: MotorCard[];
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
  dropLoops(cards);
  const symbols: Record<string, string> = {};
  datos.forEach((d) => (symbols[d.id] = d.symbol));
  formulas.forEach((f) => (symbols[f.name] = f.lhs));
  dag.analytic.forEach((a) => (symbols[a.id] = a.symbol));
  const colors = colorear(cards.map((c) => ({ id: c.id, entradas: c.inputs })));
  return { datos, cards, symbols, colors };
}

/**
 * Formulas in a loop (a plate, a flow solved by iterating) read each other: the input that
 * closes each loop is left out of the cables (the engine lays cards out by depth, and a loop has
 * none). Its symbol still shows in the equation.
 */
function dropLoops(cards: MotorCard[]) {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const state = new Map<string, 'open' | 'done'>();
  const visit = (c: MotorCard) => {
    state.set(c.id, 'open');
    c.inputs = c.inputs.filter((id) => {
      const from = byId.get(id);
      if (!from) return true;
      if (state.get(id) === 'open') return false; // back to a card still being visited: a loop
      if (!state.has(id)) visit(from);
      return true;
    });
    state.set(c.id, 'done');
  };
  for (const c of [...cards].reverse()) if (!state.has(c.id)) visit(c);
}

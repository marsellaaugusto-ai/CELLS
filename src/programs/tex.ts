import { parseFormula } from '../equations/parse';
import { formulaTex } from '../notation/tex';
import { analyze } from './structure';
import type { Program, ProgramNode } from './types';

// A program's formulas written as math, as the Ecuación diagram writes a sheet's: n/b as a
// fraction, RESIDUO(n; b) as n mod b, and a frame's state read in a round as nₖ (its new value,
// where a Por tramos node gives it, as nₖ₊₁).

/** A variable as math: one letter in italics (n), a word upright (condición), a state with its round (nₖ). */
export function varTex(name: string, sub?: string): string {
  const base = /^[A-Za-zÀ-ɏ]$/.test(name) ? name : `\\text{${name.replace(/[\\{}$#%&_^~]/g, (c) => (c === '_' ? '\\_' : ''))}}`;
  return sub ? `${base}_{${sub}}` : base;
}

/** A formula as LaTeX, its variables written by `symbol`; null when it can't be read. */
export function programTex(formula: string, symbol: (name: string) => string): string | null {
  if (!formula.trim()) return null;
  try {
    return formulaTex(parseFormula(formula), {
      ref: (n) => `\\text{${n.key}}`,
      range: (n) => `\\text{${n.from}:${n.to}}`,
      name: symbol,
    });
  } catch {
    return null;
  }
}

/**
 * How a node's variables are written: one wired from an Iterar frame's state (or read by its
 * name inside the frame) is that state in the round, nₖ; the round's number is k.
 */
export function symbolsOf(program: Program, node: ProgramNode): (name: string) => string {
  const a = analyze(program);
  const states = new Map<string, string>();
  // The frames around the node, nearest last, so the nearest wins.
  const frames: ProgramNode[] = [];
  for (let s = a.scopeOf(node), g = 0; s && g < 50; s = a.scopeOf(a.byId.get(s)!), g++) frames.unshift(a.byId.get(s)!);
  for (const f of frames) if (f.kind === 'iterate') for (const s of f.states) states.set(s.toLowerCase(), s);
  return (name) => {
    const w = a.wireTo.get(`${node.id}:${name}`);
    const from = w && a.byId.get(w.from.node);
    if (w && from?.kind === 'iterate') {
      const m = /^cur:(.+)$/.exec(w.from.port);
      if (m) return m[1] === 'k' ? 'k' : varTex(m[1], 'k');
    }
    if (!w && states.has(name.toLowerCase())) return varTex(states.get(name.toLowerCase())!, 'k');
    return varTex(name);
  };
}

/** What a node's result is called, when it is a frame's new state (nₖ₊₁ =); else null. */
export function resultTex(program: Program, node: ProgramNode): string | null {
  for (const w of program.wires) {
    if (w.from.node !== node.id) continue;
    const m = /^next:(.+)$/.exec(w.to.port);
    if (m) return varTex(m[1], 'k+1');
  }
  return null;
}

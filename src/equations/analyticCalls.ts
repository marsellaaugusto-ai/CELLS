// DERIVADA, DERIVAR, INTEGRAR and EVALUAR as motor-esquemas' Cells adapter reads them. The engine
// writes them as math (f′(x₀), ∫ₐᵇ f(x) dx) but takes the variable as the second argument, always
// written; in Cells it goes last and is optional, and parseFormula gives the English names. Pure.

import { ErrorFormula, leerFormula } from '../vendor/motor-esquemas';
import type { Node } from './parse';

/** The four functions by their Spanish name: for a call the engine can't write as math. */
export const ANALYTIC_NAMES: Record<string, string> = { NDERIV: 'DERIVAR', DERIVATIVE: 'DERIVADA', INTEGRATE: 'INTEGRAR', EVALEXPR: 'EVALUAR' };

const CELL = /\$?\b([A-Z]{1,3})\$?(\d+)\b/g;

/** The cells a function written as text names: «x^2*B4» → B4. */
export const cellsInText = (src: string): string[] => [...src.matchAll(CELL)].map((m) => m[1] + m[2]);

/** What the engine reads in the text; null when it can't. */
function read(src: string): string[] | null {
  try {
    return leerFormula(src.replace(CELL, '$1_$2')).variables;
  } catch (e) {
    if (e instanceof ErrorFormula) return null;
    throw e;
  }
}

const isName = (n: Node | undefined): n is Extract<Node, { t: 'str' }> => n?.t === 'str' && /^[a-zA-Zα-ω]\w*$/.test(n.v.trim()) && !/^\+?inf/i.test(n.v.trim());

/** A limit: "-inf" is −∞; the rest as it is. */
function limit(n: Node | undefined): Node {
  const m = n?.t === 'str' ? /^\s*([-−+]?)\s*(?:inf|infinito|infinity|∞)\s*$/i.exec(n.v) : null;
  if (!m) return n ?? { t: 'str', v: '' };
  const inf: Node = { t: 'ext', text: '∞' };
  return m[1] === '-' || m[1] === '−' ? { t: 'neg', a: inf } : inf;
}

/**
 * The tree with its calls to the four functions in the engine's order. `textOf` gives the function
 * written in a cell (=INTEGRAR(B4; 0; 1), with B4 = «x^2»); null when that cell isn't a text.
 */
export function engineCalls(n: Node, textOf: (ref: Extract<Node, { t: 'ref' }>) => string | null): Node {
  const go = (x: Node): Node => engineCalls(x, textOf);
  switch (n.t) {
    case 'op': return { ...n, a: go(n.a), b: go(n.b) };
    case 'neg': case 'pct': case 'par': return { ...n, a: go(n.a) };
    case 'fn': break;
    default: return n;
  }
  const args = n.args.map(go);
  const same: Node = { ...n, args };
  if (!(n.f in ANALYTIC_NAMES)) return same;
  const first = args[0];
  const src = first?.t === 'str' ? first.v : first?.t === 'ref' ? textOf(first) : null;
  if (src === null) return same;
  const used = read(src);
  if (!used) return same;

  let rest = args.slice(1);
  // DERIVADA and EVALUAR take the variable before the number too.
  if ((n.f === 'DERIVATIVE' || n.f === 'EVALEXPR') && isName(rest[0]) && rest[1]) rest = [rest[1], rest[0], ...rest.slice(2)];
  const at = n.f === 'NDERIV' || n.f === 'INTEGRATE' ? 2 : 1;
  const typed = rest[at];
  const v: Node = { t: 'str', v: isName(typed) ? typed.v.trim() : ['x', 't', 'y', 'z'].find((x) => used.includes(x)) ?? 'x' };
  const f: Node = { t: 'str', v: src };
  // The engine has no order: a second derivative stays with its name.
  const order = n.f === 'NDERIV' ? rest[1] : n.f === 'DERIVATIVE' ? rest[0] : undefined;
  if (order && !(order.t === 'num' && order.v === 1)) return same;
  switch (n.f) {
    // the engine's DERIVADA is the derivative at a point, and its DERIVAR the derivative itself
    case 'NDERIV': return { t: 'fn', f: 'DERIVADA', args: [f, v, rest[0] ?? v] };
    case 'DERIVATIVE': return { t: 'fn', f: 'DERIVAR', args: [f, v] };
    case 'INTEGRATE': return { t: 'fn', f: 'INTEGRAR', args: [f, v, limit(rest[0]), limit(rest[1])] };
    default: return { t: 'fn', f: 'EVALUAR', args: [f, v, rest[0] ?? v] };
  }
}

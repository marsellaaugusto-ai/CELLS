// DERIVADA, DERIVAR, INTEGRAR and EVALUAR take their function as text («x^2*B4»), or from a cell
// that has that text. motor-esquemas reads those texts itself (sen, SENO, RAIZ, LOG10…); Cells accepts
// a few more ways of writing them (xy, x², cbrt(x), commas between arguments). Those are read here
// with Cells' own reader and go to the engine as a tree in place of the text. Pure.

import { parse as parseText, type Node as TextNode } from '../canvas/expr';
import { walk, type Node } from './parse';

const CALLS = new Set(['NDERIV', 'DERIVATIVE', 'INTEGRATE', 'EVALEXPR']);

// (LOG10(x) is a function, not a cell)
const CELL = /\$?\b([A-Z]{1,3})\$?(\d+)\b(?!\s*\()/g;

/** The cells a function written as text names: «x^2*B4» → B4. */
export const cellsInText = (src: string): string[] => [...src.matchAll(CELL)].map((m) => m[1] + m[2]);

/** The functions of one argument the engine's reader of texts knows, in small or capital letters. */
const ENGINE_WORDS = new Set(
  ('sen sin seno cos coseno tg tan tangente arcsen arcsin asin asen aseno arccos acos acoseno arctg arctan atan ' +
    'senh sinh senoh cosh tgh tanh ln log log10 exp raiz raíz sqrt abs pi').split(' '),
);

/** Does the engine read this text as Cells does? Every word is a function it knows with its parentheses, pi or one letter. */
function engineReads(src: string): boolean {
  if (/[²³[\]×=]/.test(src)) return false;
  for (const m of src.replace(CELL, ' ').matchAll(/([A-Za-zÁÉÍÓÚáéíóúñÑ_$][\w$.ÁÉÍÓÚáéíóúñÑ]*)\s*(\(?)/g)) {
    const w = m[1].toLowerCase();
    if (w.length > 1 && !(ENGINE_WORDS.has(w) && (w === 'pi' || m[2]))) return false;
  }
  return true;
}

/** Cells' functions of a text by the sheet's name, when it isn't the same in capitals. */
const SHEET_NAME: Record<string, string> = { floor: 'INT', ceil: 'CEILING' };

const num = (v: number): Node => {
  // The reader of texts gives the constants as their value.
  if (v === Math.PI) return { t: 'fn', f: 'PI', args: [] };
  if (v === 2 * Math.PI) return { t: 'op', o: '*', a: num(2), b: num(Math.PI) };
  if (v === Math.E) return { t: 'fn', f: 'EXP', args: [num(1)] };
  return { t: 'num', v, src: String(v) };
};
const isSum = (n: Node) => n.t === 'neg' || (n.t === 'op' && (n.o === '+' || n.o === '-'));
/** In parentheses when it is a sum: the engine writes the tree as it comes. */
const grouped = (n: Node): Node => (isSum(n) ? { t: 'par', a: n } : n);

function toTree(n: TextNode): Node {
  switch (n.k) {
    case 'num': return num(n.v);
    case 'var': return { t: 'name', name: n.name };
    case 'cell': return { t: 'ref', key: n.ref, absCol: false, absRow: false };
    case 'neg': return { t: 'neg', a: grouped(toTree(n.a)) };
    case 'bin': {
      const a = toTree(n.a), b = toTree(n.b);
      // e^x: the engine writes e with its power
      if (n.op === '^' && n.a.k === 'num' && n.a.v === Math.E) return { t: 'fn', f: 'EXP', args: [b] };
      if (n.op === '*') return { t: 'op', o: '*', a: a.t === 'neg' ? a : grouped(a), b: grouped(b) };
      if (n.op === '-') return { t: 'op', o: '-', a, b: grouped(b) };
      if (n.op === '+') return { t: 'op', o: '+', a, b: b.t === 'neg' ? grouped(b) : b };
      return { t: 'op', o: n.op, a, b };
    }
    case 'call': {
      const args = n.args.map(toTree);
      if (n.name === 'pow' && args.length === 2) return { t: 'op', o: '^', a: args[0], b: args[1] };
      if (n.name === 'cbrt') return { t: 'op', o: '^', a: args[0], b: { t: 'op', o: '/', a: num(1), b: num(3) } };
      if (n.name === 'log' && args.length === 1) return { t: 'fn', f: 'LOG10', args };
      return { t: 'fn', f: SHEET_NAME[n.name] ?? n.name.toUpperCase(), args };
    }
  }
}

/** The function's tree, with the variable typed or the one the text uses; null when Cells can't read it. */
function readText(src: string, typed: string | undefined): Node | null {
  for (const v of typed ? [typed] : ['x', 't', 'y', 'z'])
    try {
      return toTree(parseText(src, [v]));
    } catch {
      // not with this variable
    }
  return null;
}

type TextOf = (ref: Extract<Node, { t: 'ref' }>) => string | null;

/** The variable an argument names, if it is one (a number written as text or «inf» isn't). */
function variableIn(args: Node[], textOf: TextOf): string | undefined {
  for (const a of args) {
    const s = (a.t === 'str' ? a.v : a.t === 'ref' ? textOf(a) : null)?.trim();
    if (s && /^[A-Za-zα-ω]\w*$/.test(s) && !/^(inf|infinit[oy]|pi)$/i.test(s)) return s.toLowerCase();
  }
  return undefined;
}

/**
 * The formula for the engine: a call whose function is written in a way only Cells reads gets the
 * function's tree as its first argument. `textOf` gives the text of a cell, or null.
 */
export function withReadableCalls(n: Node, textOf: TextOf): Node {
  const go = (x: Node): Node => withReadableCalls(x, textOf);
  switch (n.t) {
    case 'op': return { ...n, a: go(n.a), b: go(n.b) };
    case 'neg': case 'pct': case 'par': return { ...n, a: go(n.a) };
    case 'fn': break;
    default: return n;
  }
  const args = n.args.map(go);
  const first = args[0];
  const src = !CALLS.has(n.f) ? null : first?.t === 'str' ? first.v : first?.t === 'ref' ? textOf(first) : null;
  if (src && !engineReads(src)) {
    const tree = readText(src, variableIn(args.slice(1), textOf));
    if (tree) args[0] = tree;
  }
  return { ...n, args };
}

/** The cells named by the functions written as text of a formula's calls, their text typed there or in a cell. */
export function cellsOfTexts(tree: Node, textOf: TextOf): string[] {
  const out: string[] = [];
  for (const n of walk(tree)) {
    if (n.t !== 'fn' || !CALLS.has(n.f)) continue;
    for (const a of n.args) {
      const src = a.t === 'str' ? a.v : a.t === 'ref' ? textOf(a) : null;
      if (src) out.push(...cellsInText(src));
    }
  }
  return out;
}

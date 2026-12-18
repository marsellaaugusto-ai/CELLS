// The calculus functions written as math. DERIVADA("x^2 sen(A1 x)"), DERIVAR, INTEGRAR and
// EVALUAR take their function as text; the diagram unfolds that text into a node of its own,
// f(x) = x²·sen(A1·x), fed by the cells it names, and the formula that calls the function reads
// it as math: d f/dx, f′(x₀), ∫ₐᵇ f(x) dx, f(x₀). Pure: no DOM, no engine.

import { parse, type Node as Expr } from '../canvas/expr';
import type { Node } from './parse';

/** The engine's names (after translateFormula) of the functions that take a function as text. */
export const ANALYTIC_FUNCTIONS = ['DERIVATIVE', 'NDERIV', 'INTEGRATE', 'EVALEXPR'] as const;
export type AnalyticKind = (typeof ANALYTIC_FUNCTIONS)[number];

/** A call to DERIVADA, DERIVAR, INTEGRAR or EVALUAR, whose function comes as text or from a cell. */
export const isAnalytic = (n: Node): boolean =>
  n.t === 'fn' && (ANALYTIC_FUNCTIONS as readonly string[]).includes(n.f) && (n.args[0]?.t === 'str' || n.args[0]?.t === 'ref');

/** The variable the function is written in: the last text argument that is a single letter (default x). */
export function variableOf(n: Extract<Node, { t: 'fn' }>): string {
  const at = n.f === 'DERIVATIVE' ? 2 : n.f === 'NDERIV' ? 3 : n.f === 'INTEGRATE' ? 3 : 2;
  const a = n.args[at];
  return a?.t === 'str' && /^[a-zA-Zθ]$/.test(a.v.trim()) ? a.v.trim() : 'x';
}

const FN_TEX: Record<string, string> = {
  sin: '\\operatorname{sen}', cos: '\\cos', tan: '\\tan', asin: '\\operatorname{asen}', acos: '\\arccos', atan: '\\arctan',
  sinh: '\\operatorname{senh}', cosh: '\\cosh', tanh: '\\tanh', ln: '\\ln', log: '\\log', exp: '\\exp',
};

const prec = (n: Expr) => (n.k === 'bin' ? (n.op === '+' || n.op === '-' ? 1 : n.op === '^' ? 4 : 2) : n.k === 'neg' ? 3 : 5);

function numTex(v: number): string {
  if (v === Math.PI) return '\\pi';
  if (v === Math.E) return 'e';
  return String(+v.toPrecision(12)).replace('.', '{,}');
}

/** An expression tree in LaTeX; each cell through `cell` (its symbol, or a marker for the diagram). */
export function exprTex(n: Expr, cell: (ref: string) => string): string {
  const go = (x: Expr): string => exprTex(x, cell);
  const wrap = (x: Expr, p: number) => (prec(x) < p ? `\\left(${go(x)}\\right)` : go(x));
  switch (n.k) {
    case 'num': return numTex(n.v);
    case 'var': return n.name === 't' ? 't' : n.name;
    case 'cell': return cell(n.ref.replace(/\$/g, '').toUpperCase());
    case 'neg': return `-${wrap(n.a, 3)}`;
    case 'call': {
      const [a, b] = n.args;
      if (n.name === 'sqrt') return `\\sqrt{${go(a)}}`;
      if (n.name === 'abs') return `\\left|${go(a)}\\right|`;
      if (n.name === 'exp' && a) return `e^{${go(a)}}`;
      if (n.name === 'pow' && b) return `${wrap(a, 5)}^{${go(b)}}`;
      return `${FN_TEX[n.name] ?? `\\operatorname{${n.name}}`}\\left(${n.args.map(go).join(';\\ ')}\\right)`;
    }
    case 'bin': {
      const { a, b } = n;
      if (n.op === '+') return `${go(a)} + ${go(b)}`;
      if (n.op === '-') return `${go(a)} - ${wrap(b, 2)}`;
      if (n.op === '*') {
        // 3x, 2·sen(x): a number before a letter goes without the dot.
        const tight = a.k === 'num' && a.v >= 0 && a.v !== Math.PI && a.v !== Math.E && (b.k === 'var' || (b.k === 'bin' && b.op === '^' && b.a.k === 'var'));
        return `${wrap(a, 2)}${tight ? '' : ' \\cdot '}${wrap(b, 2)}`;
      }
      if (n.op === '/') return `\\frac{${go(a)}}{${go(b)}}`;
      return `${wrap(a, 5)}^{${go(b)}}`;
    }
  }
}

/** The text of a function ("x^2 sen(A1 x)") in LaTeX, or the text itself in quotes if it can't be read. */
export function functionTex(src: string, v: string, cell: (ref: string) => string): string {
  try {
    return exprTex(parse(src, [...new Set([v, 'x', 'y', 'z', 't'])]), cell);
  } catch {
    return `\\text{«${src.replace(/[\\{}$#%&_^~]/g, '')}»}`;
  }
}

const ORDER_TEX = (k: number) => (k === 1 ? '' : `^{${k}}`);

/**
 * How the formula that calls the function reads, with the function's symbol `f`:
 * d²f/dx², f″(x₀), ∫ₐᵇ f(x) dx, f(x₀). `arg(i)` writes the i-th argument of the call.
 */
export function callTex(kind: AnalyticKind, f: string, v: string, arg: (i: number) => string | null): string {
  const order = (i: number) => {
    const t = arg(i);
    const k = t ? Number(t.replace('{,}', '.')) : 1;
    return Number.isInteger(k) && k > 0 ? k : 1;
  };
  if (kind === 'DERIVATIVE') {
    const k = order(1);
    return `\\frac{d${ORDER_TEX(k)}${f}}{d${v}${ORDER_TEX(k)}}`;
  }
  if (kind === 'NDERIV') {
    const k = order(2);
    const primes = k <= 3 ? "'".repeat(k) : `^{(${k})}`;
    return `${f}${primes}\\left(${arg(1) ?? v}\\right)`;
  }
  if (kind === 'INTEGRATE') return `\\int_{${arg(1) ?? 'a'}}^{${arg(2) ?? 'b'}} ${f}(${v})\\,d${v}`;
  return `${f}\\left(${arg(1) ?? v}\\right)`;
}

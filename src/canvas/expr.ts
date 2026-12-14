// Small math expressions for the canvas: "x^2 - 2x + 1", "sen(3θ)", "A1*x + $B$2",
// "x^2 + y^2 = 4". Compiled once into a plain function, so a curve can be sampled thousands of
// times while it is dragged. Written the way people write on paper and in Spanish Excel:
//   • ^ powers, implicit products (2x, 3(x+1), 2sen(x), (x+1)(x-1));
//   • Spanish or English function names (sen/sin, raiz/sqrt, ln, log…), ';' or ',' between arguments;
//   • a decimal comma between digits (0,5) as well as a point;
//   • cells by address (A1, $B$2), read from the sheet when the expression is compiled;
//   • an "=" makes an equation F = G, compiled as F − G (for implicit curves).

import { gamma, hardyZ, zeta } from '../engine/zeta';
import { psiH, radialH, realYlm } from '../engine/hydrogen';

export type Env = Record<string, number>;
export type Compiled = (env: Env) => number;

export class ExprError extends Error {}

export const FUNCS: Record<string, (...a: number[]) => number> = {
  sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan,
  sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  exp: Math.exp, ln: Math.log, log: (x, b = 10) => Math.log(x) / Math.log(b),
  sqrt: Math.sqrt, cbrt: Math.cbrt, abs: Math.abs, sign: Math.sign,
  floor: Math.floor, ceil: Math.ceil, round: (x, d = 0) => Math.round(x * 10 ** d) / 10 ** d,
  min: Math.min, max: Math.max, pow: Math.pow, mod: (a, b) => a - b * Math.floor(a / b),
  atan2: Math.atan2, sec: (x) => 1 / Math.cos(x), csc: (x) => 1 / Math.sin(x), cot: (x) => 1 / Math.tan(x),
  // Parts of a complex number; on real numbers they are what they should be.
  re: (x) => x, im: () => 0, conj: (x) => x, arg: (x) => (x < 0 ? Math.PI : 0),
  // Riemann's ζ and Euler's Γ on the real line (NaN at their poles).
  zeta: (x) => realOf(zeta, x), gamma: (x) => realOf(gamma, x),
  // Hardy's Z(t): real, |Z(t)| = |ζ(½ + it)|, and it changes sign at each zero of the critical line.
  hardy: hardyZ,
  // The hydrogen atom: ψ(n, l, m, x, y, z), the real harmonic Y(l, m, θ, φ) and Rₙₗ(r).
  psi: psiH, ylm: realYlm, radial: radialH,
};

function realOf(f: (z: { re: number; im: number }) => { re: number; im: number }, x: number): number {
  try {
    return f({ re: x, im: 0 }).re;
  } catch {
    return NaN;
  }
}

/** Spanish (and Excel) spellings of the same functions. */
const ALIASES: Record<string, string> = {
  orbital: 'psi', armonico: 'ylm', 'armónico': 'ylm',
  sen: 'sin', seno: 'sin', asen: 'asin', aseno: 'asin', arcsen: 'asin', arcsin: 'asin', arccos: 'acos', arctan: 'atan',
  tg: 'tan', senh: 'sinh', senoh: 'sinh', raiz: 'sqrt', 'raíz': 'sqrt', rcuad: 'sqrt', potencia: 'pow', power: 'pow',
  signo: 'sign', residuo: 'mod', entero: 'floor', redondear: 'round', cosec: 'csc', cotg: 'cot', cotan: 'cot',
  real: 're', imag: 'im', conjugado: 'conj', conjugada: 'conj', angulo: 'arg', 'ángulo': 'arg',
};

const CONSTS: Record<string, number> = { pi: Math.PI, 'π': Math.PI, e: Math.E, tau: 2 * Math.PI };

/** Names of the variables a canvas uses; θ and t are the same thing in polar curves. */
const VAR_ALIASES: Record<string, string> = { 'θ': 't', theta: 't', tita: 't', zeta: 't', 'φ': 't' };

const CELL = /^\$?([A-Za-z]{1,3})\$?(\d+)$/;

/** A parsed expression. Functions keep their name, so the same tree can be read with complex numbers. */
export type Node =
  | { k: 'num'; v: number }
  | { k: 'var'; name: string }
  | { k: 'cell'; ref: string }
  | { k: 'neg'; a: Node }
  | { k: 'bin'; op: string; a: Node; b: Node }
  | { k: 'call'; name: string; f: (...a: number[]) => number; args: Node[] };

interface Token {
  t: 'num' | 'id' | 'op' | '(' | ')' | 'sep' | 'eq';
  v: string;
}

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (/[0-9.]/.test(ch) || (ch === ',' && /\d/.test(src[i - 1] ?? '') && /\d/.test(src[i + 1] ?? '') && !/\s/.test(src[i + 1]))) {
      let j = i;
      while (j < src.length && (/[0-9.]/.test(src[j]) || (src[j] === ',' && /\d/.test(src[j - 1]) && /\d/.test(src[j + 1] ?? '')))) j++;
      if (/[eE]/.test(src[j] ?? '') && /[-+\d]/.test(src[j + 1] ?? '') && /\d/.test(src[j + (/\d/.test(src[j + 1]) ? 1 : 2)] ?? '')) {
        j += /\d/.test(src[j + 1]) ? 1 : 2;
        while (/\d/.test(src[j] ?? '')) j++;
      }
      out.push({ t: 'num', v: src.slice(i, j).replace(',', '.') });
      i = j;
      continue;
    }
    if (/[A-Za-zÁÉÍÓÚáéíóúñÑθπφ_$]/.test(ch)) {
      let j = i + 1;
      // Greek letters stand alone, so "2πr" and "3θ" read as products.
      if (!/[θπφ]/.test(ch)) while (j < src.length && /[A-Za-zÁÉÍÓÚáéíóúñÑ_0-9$.]/.test(src[j])) j++;
      out.push({ t: 'id', v: src.slice(i, j) });
      i = j;
      continue;
    }
    if ('+-*/^·×'.includes(ch)) { out.push({ t: 'op', v: ch === '·' || ch === '×' ? '*' : ch }); i++; continue; }
    if (ch === '(' || ch === '[') { out.push({ t: '(', v: '(' }); i++; continue; }
    if (ch === ')' || ch === ']') { out.push({ t: ')', v: ')' }); i++; continue; }
    if (ch === ';' || ch === ',') { out.push({ t: 'sep', v: ch }); i++; continue; }
    if (ch === '=') { out.push({ t: 'eq', v: '=' }); i++; continue; }
    if (ch === '²' || ch === '³') { out.push({ t: 'op', v: '^' }, { t: 'num', v: ch === '²' ? '2' : '3' }); i++; continue; }
    throw new ExprError(`No entiendo «${ch}».`);
  }
  return out;
}

/**
 * Splits identifiers the way people write them: "xy" is x·y, "2x" was already split by the
 * tokenizer, "sen" stays a function, "A1" stays a cell.
 */
function identifier(word: string, vars: Set<string>): string[] {
  const lower = word.toLowerCase();
  if (CELL.test(word) || FUNCS[lower] || ALIASES[lower] || lower in CONSTS || vars.has(VAR_ALIASES[lower] ?? lower)) return [word];
  // A product of single-letter variables and constants, e.g. "xy", "pix".
  const parts: string[] = [];
  let rest = lower;
  while (rest) {
    const c = ['pi', ...vars].find((v) => rest.startsWith(v));
    if (!c) return [word];
    parts.push(c);
    rest = rest.slice(c.length);
  }
  return parts;
}

class Parser {
  private i = 0;
  constructor(private tokens: Token[], private vars: Set<string>) {}

  parse(): Node {
    const a = this.sum();
    if (this.peek()?.t === 'eq') {
      this.i++;
      const b = this.sum();
      this.end();
      return { k: 'bin', op: '-', a, b };
    }
    this.end();
    return a;
  }

  private end() {
    const t = this.peek();
    if (t) throw new ExprError(t.t === ')' ? 'Sobra un paréntesis.' : `Sobra «${t.v}».`);
  }

  private peek(): Token | undefined {
    return this.tokens[this.i];
  }

  private sum(): Node {
    let a = this.product();
    for (let t = this.peek(); t?.t === 'op' && (t.v === '+' || t.v === '-'); t = this.peek()) {
      this.i++;
      a = { k: 'bin', op: t.v, a, b: this.product() };
    }
    return a;
  }

  /** Products and quotients, written or implicit: "2x", "3(x+1)", "x sen(x)". */
  private product(): Node {
    let a = this.unary();
    for (;;) {
      const t = this.peek();
      if (t?.t === 'op' && (t.v === '*' || t.v === '/')) {
        this.i++;
        a = { k: 'bin', op: t.v, a, b: this.unary() };
      } else if (t && (t.t === 'num' || t.t === 'id' || t.t === '(')) {
        a = { k: 'bin', op: '*', a, b: this.power() };
      } else return a;
    }
  }

  private unary(): Node {
    const t = this.peek();
    if (t?.t === 'op' && (t.v === '-' || t.v === '+')) {
      this.i++;
      const a = this.unary();
      return t.v === '-' ? { k: 'neg', a } : a;
    }
    return this.power();
  }

  /** Powers bind tighter than a leading minus (−x² = −(x²)) and group to the right (2^3^2 = 2^9). */
  private power(): Node {
    const base = this.atom();
    const t = this.peek();
    if (t?.t === 'op' && t.v === '^') {
      this.i++;
      return { k: 'bin', op: '^', a: base, b: this.unary() };
    }
    return base;
  }

  private atom(): Node {
    const t = this.tokens[this.i++];
    if (!t) throw new ExprError('Falta un número o una variable al final.');
    if (t.t === 'num') {
      const v = Number(t.v);
      if (!Number.isFinite(v)) throw new ExprError(`«${t.v}» no es un número.`);
      return { k: 'num', v };
    }
    if (t.t === '(') {
      const a = this.sum();
      if (this.tokens[this.i++]?.t !== ')') throw new ExprError('Falta cerrar un paréntesis.');
      return a;
    }
    if (t.t === 'id') {
      const parts = identifier(t.v, this.vars);
      if (parts.length > 1) {
        // "xy" → x·y: put the pieces back as separate tokens.
        this.tokens.splice(this.i - 1, 1, ...parts.map((v): Token => ({ t: 'id', v })));
        this.i--;
        return this.atom();
      }
      const word = t.v, lower = word.toLowerCase();
      const fname = ALIASES[lower] ?? lower;
      if (FUNCS[fname] && this.peek()?.t === '(') {
        this.i++;
        const args: Node[] = [];
        if (this.peek()?.t !== ')') {
          args.push(this.sum());
          while (this.peek()?.t === 'sep') {
            this.i++;
            args.push(this.sum());
          }
        }
        if (this.tokens[this.i++]?.t !== ')') throw new ExprError(`Falta cerrar el paréntesis de ${word}.`);
        return { k: 'call', name: fname, f: FUNCS[fname], args };
      }
      if (FUNCS[fname] && !this.vars.has(VAR_ALIASES[lower] ?? '')) {
        // "sen x", "sen 2x": the function of the next factor, as written on paper.
        const arg = this.power();
        return { k: 'call', name: fname, f: FUNCS[fname], args: [arg] };
      }
      const v = VAR_ALIASES[lower] ?? lower;
      if (this.vars.has(v)) return { k: 'var', name: v };
      if (lower in CONSTS) return { k: 'num', v: CONSTS[lower] };
      if (CELL.test(word)) return { k: 'cell', ref: word.replace(/\$/g, '').toUpperCase() };
      throw new ExprError(`No sé qué es «${word}». Usá ${[...this.vars].join(', ')}, números o celdas como A1.`);
    }
    throw new ExprError(t.t === ')' ? 'Hay un paréntesis de más o vacío.' : `Falta algo antes de «${t.v}».`);
  }
}

function toFunction(n: Node, cell: (ref: string) => number): Compiled {
  const toFunctionAt = (m: Node) => toFunction(m, cell);
  switch (n.k) {
    case 'num': { const v = n.v; return () => v; }
    // Cells are read once, when the expression is compiled.
    case 'cell': { const v = cell(n.ref); return () => v; }
    case 'var': { const name = n.name; return (env) => env[name]; }
    case 'neg': { const a = toFunctionAt(n.a); return (env) => -a(env); }
    case 'call': {
      const f = n.f, args = n.args.map(toFunctionAt);
      if (args.length === 1) { const a = args[0]; return (env) => f(a(env)); }
      return (env) => f(...args.map((a) => a(env)));
    }
    case 'bin': {
      const a = toFunctionAt(n.a), b = toFunctionAt(n.b);
      switch (n.op) {
        case '+': return (env) => a(env) + b(env);
        case '-': return (env) => a(env) - b(env);
        case '*': return (env) => a(env) * b(env);
        case '/': return (env) => a(env) / b(env);
        default: return (env) => {
          const x = a(env), y = b(env);
          // A negative number to an odd root (x^(1/3)) is real on paper.
          if (x < 0 && !Number.isInteger(y)) {
            const q = 1 / y;
            if (Number.isInteger(Math.round(q)) && Math.abs(q - Math.round(q)) < 1e-9 && Math.round(q) % 2 !== 0) return -((-x) ** y);
          }
          return x ** y;
        };
      }
    }
  }
}

/** Which cells an expression reads (to show them and to know when it changes). */
export function cellsIn(src: string): string[] {
  try {
    return [...new Set(tokenize(src).filter((t) => t.t === 'id' && CELL.test(t.v)).map((t) => t.v.replace(/\$/g, '').toUpperCase()))];
  } catch {
    return [];
  }
}

/**
 * Compiles `src` with the given variables (x; x and y; t). Cells are read once, through `cell`;
 * a cell that isn't a number reads as NaN. Throws ExprError with a message in Spanish.
 */
export function compile(src: string, vars: string[], cell: (ref: string) => number = () => NaN): Compiled {
  return toFunction(parse(src, vars), cell);
}

/** The expression's tree, with the given variables. Throws ExprError with a message in Spanish. */
export function parse(src: string, vars: string[]): Node {
  if (!src.trim()) throw new ExprError('Escribí una expresión.');
  // "y = …", "f(x) = …", "r = …": the name of the result isn't part of it (unless it is one of
  // the variables, as in the implicit curve y = x²).
  const lhs = /^\s*([a-zA-Zθ])\s*(\([a-zθ]\))?\s*=(?!.*=)/.exec(src);
  const body = lhs && !vars.includes(VAR_ALIASES[lhs[1].toLowerCase()] ?? lhs[1].toLowerCase()) ? src.slice(lhs[0].length) : src;
  return new Parser(tokenize(body), new Set(vars)).parse();
}

/** Like compile, but gives the message instead of throwing. */
export function tryCompile(src: string | undefined, vars: string[], cell?: (ref: string) => number): { f: Compiled } | { error: string } {
  try {
    return { f: compile(src ?? '', vars, cell) };
  } catch (e) {
    return { error: e instanceof ExprError ? e.message : 'No se pudo leer la expresión.' };
  }
}

/** A constant like "2*pi" or "-1": for intervals. */
export function constant(src: string | undefined, fallback: number, cell?: (ref: string) => number): number {
  const r = tryCompile(src, [], cell);
  if ('error' in r) return fallback;
  const v = r.f({});
  return Number.isFinite(v) ? v : fallback;
}

// Symbolic derivatives of the expressions people write ("x^2 sen(x)", "e^(-x²)", "ln(A1 x)"):
// the tree from canvas/expr.ts is derived with the usual rules (sum, product, quotient, chain),
// simplified (numbers folded, like terms and equal factors gathered, 0 and 1 dropped) and written
// back in the same notation, so the result can be derived again, evaluated by DERIVAR or INTEGRAR,
// or drawn on a canvas. Variables other than the one derived, and cells, are constants.

import { ExprError, FUNCS, parse, type Node } from '../canvas/expr';

const num = (v: number): Node => ({ k: 'num', v });
const call = (name: string, ...args: Node[]): Node => ({ k: 'call', name, f: FUNCS[name], args });
const bin = (op: string, a: Node, b: Node): Node => ({ k: 'bin', op, a, b });
const neg = (a: Node): Node => ({ k: 'neg', a });
const add = (a: Node, b: Node) => bin('+', a, b);
const sub = (a: Node, b: Node) => bin('-', a, b);
const mul = (a: Node, b: Node) => bin('*', a, b);
const div = (a: Node, b: Node) => bin('/', a, b);
const pow = (a: Node, b: Node) => bin('^', a, b);

/** π and e stay as letters: never folded into a decimal. */
const special = (v: number) => v === Math.PI || v === Math.E;
const isNum = (n: Node): n is { k: 'num'; v: number } => n.k === 'num';
/** Whether the node is that number (not a type guard: a node that isn't 1 may still be a number). */
const isValue = (n: Node, v: number): boolean => n.k === 'num' && n.v === v;

/** Whether the node depends on the variable. */
function has(n: Node, v: string): boolean {
  switch (n.k) {
    case 'var': return n.name === v;
    case 'num': case 'cell': return false;
    case 'neg': return has(n.a, v);
    case 'bin': return has(n.a, v) || has(n.b, v);
    case 'call': return n.args.some((a) => has(a, v));
  }
}

/** f′(u) for each function, as a function of its argument u. */
const OUTER: Record<string, (u: Node) => Node> = {
  sin: (u) => call('cos', u),
  cos: (u) => neg(call('sin', u)),
  tan: (u) => div(num(1), pow(call('cos', u), num(2))),
  asin: (u) => div(num(1), call('sqrt', sub(num(1), pow(u, num(2))))),
  acos: (u) => neg(div(num(1), call('sqrt', sub(num(1), pow(u, num(2)))))),
  atan: (u) => div(num(1), add(num(1), pow(u, num(2)))),
  sinh: (u) => call('cosh', u),
  cosh: (u) => call('sinh', u),
  tanh: (u) => div(num(1), pow(call('cosh', u), num(2))),
  exp: (u) => call('exp', u),
  ln: (u) => div(num(1), u),
  sqrt: (u) => div(num(1), mul(num(2), call('sqrt', u))),
  cbrt: (u) => div(num(1), mul(num(3), pow(call('cbrt', u), num(2)))),
  abs: (u) => call('sign', u),
  sec: (u) => mul(call('sec', u), call('tan', u)),
  csc: (u) => neg(mul(call('csc', u), call('cot', u))),
  cot: (u) => neg(div(num(1), pow(call('sin', u), num(2)))),
  re: () => num(1),
  conj: () => num(1),
};

/** The derivative of n with respect to v, not yet simplified. */
export function d(n: Node, v: string): Node {
  if (!has(n, v)) return num(0);
  switch (n.k) {
    case 'var': return num(1);
    case 'neg': return neg(d(n.a, v));
    case 'bin': {
      const { a, b } = n;
      switch (n.op) {
        case '+': return add(d(a, v), d(b, v));
        case '-': return sub(d(a, v), d(b, v));
        case '*': return add(mul(d(a, v), b), mul(a, d(b, v)));
        case '/':
          if (!has(b, v)) return div(d(a, v), b);
          return div(sub(mul(d(a, v), b), mul(a, d(b, v))), pow(b, num(2)));
        default: // ^
          if (!has(b, v)) return mul(mul(b, pow(a, sub(b, num(1)))), d(a, v));
          if (!has(a, v)) return mul(mul(n, call('ln', a)), d(b, v));
          return mul(n, add(mul(d(b, v), call('ln', a)), div(mul(b, d(a, v)), a)));
      }
    }
    case 'call': {
      const [u, w] = n.args;
      if (n.name === 'pow' && n.args.length === 2) return d(pow(u, w), v);
      if (n.name === 'log') {
        // log(u) is base 10; log(u; b) base b.
        const base = w ?? num(10);
        if (has(base, v)) return d(div(call('ln', u), call('ln', base)), v);
        return div(d(u, v), mul(u, call('ln', base)));
      }
      const outer = OUTER[n.name];
      if (!outer || n.args.length !== 1) throw new ExprError(`No sé derivar ${spanish(n.name)} con símbolos; DERIVAR la calcula con números.`);
      return mul(outer(u), d(u, v));
    }
    default: return num(0);
  }
}

// ── Simplifying ──────────────────────────────────────────────────────────────

/** Folds a number result only when it stays exact enough to read (no 0,333… nor 6,28…). */
function fold(op: string, x: number, y: number): number | null {
  if (special(x) || special(y)) return null;
  let r: number;
  switch (op) {
    case '+': r = x + y; break;
    case '-': r = x - y; break;
    case '*': r = x * y; break;
    case '/': r = x / y; if (!Number.isInteger(r)) return null; break;
    default: r = x ** y; if (!Number.isInteger(r) || Math.abs(r) > 1e15) return null;
  }
  return Number.isFinite(r) ? +r.toPrecision(15) : null;
}

const same = (a: Node, b: Node) => print(a) === print(b);

/** A product as a number times factors with their exponents (x·x² → x³). */
function factors(n: Node, out: { c: number; fs: { base: Node; exp: Node }[] }, sign = 1) {
  if (n.k === 'bin' && n.op === '*') {
    factors(n.a, out, sign);
    factors(n.b, out, sign);
  } else if (n.k === 'neg') {
    out.c = -out.c;
    factors(n.a, out, sign);
  } else if (isNum(n) && !special(n.v)) {
    out.c *= n.v;
  } else {
    const base = n.k === 'bin' && n.op === '^' ? n.a : n;
    const exp = n.k === 'bin' && n.op === '^' ? n.b : num(1);
    const old = out.fs.find((f) => same(f.base, base));
    if (old) old.exp = simplify(add(old.exp, exp));
    else out.fs.push({ base, exp });
  }
}

function product(n: Node): Node {
  const p = { c: 1, fs: [] as { base: Node; exp: Node }[] };
  factors(n, p);
  if (p.c === 0) return num(0);
  const parts = p.fs.filter((f) => !isValue(f.exp, 0)).map((f) => (isValue(f.exp, 1) ? f.base : pow(f.base, f.exp)));
  // Numbers and letters first, then powers, then functions: 2x²·sen(x).
  const rank = (m: Node) => (m.k === 'num' ? 0 : m.k === 'var' || (m.k === 'bin' && m.op === '^' && m.a.k === 'var') ? 1 : m.k === 'cell' ? 1 : 2);
  parts.sort((a, b) => rank(a) - rank(b));
  const c = Math.abs(p.c);
  if (!parts.length) return num(p.c);
  // Left to right, so 3x²·y prints without brackets.
  const body = (c !== 1 ? [num(c), ...parts] : parts).reduce((acc, m) => mul(acc, m));
  return p.c < 0 ? neg(body) : body;
}

/** A sum as terms with their numeric coefficients, like terms gathered (2x + 3x → 5x). */
function sum(n: Node): Node {
  const terms: { c: number; body: Node | null }[] = [];
  const collect = (m: Node, s: number) => {
    if (m.k === 'bin' && (m.op === '+' || m.op === '-')) {
      collect(m.a, s);
      collect(m.b, m.op === '-' ? -s : s);
      return;
    }
    if (m.k === 'neg') return collect(m.a, -s);
    let c = s, body: Node | null = m;
    if (isNum(m) && !special(m.v)) { c = s * m.v; body = null; }
    else if (m.k === 'bin' && m.op === '*' && isNum(m.a) && !special(m.a.v)) { c = s * m.a.v; body = m.b; }
    const old = terms.find((t) => (t.body === null ? body === null : body !== null && same(t.body, body)));
    if (old) old.c = +(old.c + c).toPrecision(15);
    else terms.push({ c, body });
  };
  collect(n, 1);
  // The number goes last: x² + 1.
  const kept = terms.filter((t) => t.c !== 0).sort((a, b) => (a.body === null ? 1 : 0) - (b.body === null ? 1 : 0));
  if (!kept.length) return num(0);
  let out: Node | null = null;
  for (const t of kept) {
    const mag = Math.abs(t.c);
    const term = t.body === null ? num(mag) : mag === 1 ? t.body : product(mul(num(mag), t.body));
    if (!out) out = t.c < 0 ? (t.body === null ? num(t.c) : neg(term)) : term;
    else out = t.c < 0 ? sub(out, term) : add(out, term);
  }
  return out!;
}

/** Simplifies until nothing changes. */
export function simplify(n: Node): Node {
  let cur = n;
  for (let i = 0; i < 6; i++) {
    const next = step(cur);
    if (print(next) === print(cur)) return next;
    cur = next;
  }
  return cur;
}

function step(n: Node): Node {
  switch (n.k) {
    case 'num': case 'var': case 'cell': return n;
    case 'neg': {
      const a = step(n.a);
      if (isNum(a) && !special(a.v)) return num(-a.v);
      if (a.k === 'neg') return a.a;
      return neg(a);
    }
    case 'call': {
      const args = n.args.map(step);
      // ln(e) = 1, cos(0) = 1, ln(1) = 0: a whole number comes out.
      if (args.every((a) => isNum(a))) {
        const v = n.f(...args.map((a) => (a as { v: number }).v));
        if (Number.isInteger(v)) return num(v);
      }
      if (n.name === 'exp' && args[0].k === 'call' && args[0].name === 'ln') return args[0].args[0];
      if (n.name === 'ln' && args[0].k === 'call' && args[0].name === 'exp') return args[0].args[0];
      return { ...n, args };
    }
    case 'bin': {
      const a = step(n.a), b = step(n.b);
      if (isNum(a) && isNum(b)) {
        const r = fold(n.op, a.v, b.v);
        if (r !== null) return num(r);
      }
      switch (n.op) {
        case '+': case '-': return sum(bin(n.op, a, b));
        case '*': return product(mul(a, b));
        case '/': {
          if (isValue(a, 0)) return num(0);
          if (isValue(b, 1)) return a;
          if (same(a, b)) return num(1);
          if (a.k === 'neg') return neg(div(a.a, b));
          if (isNum(a) && a.v < 0) return neg(div(num(-a.v), b));
          if (b.k === 'neg') return neg(div(a, b.a));
          // (2x)/2 → x; a·b/b → a: the quotient as a product with a negative power, when it's
          // all powers of the same things (no sums below).
          if (b.k !== 'bin' || b.op === '^' || b.op === '*') {
            const p = { c: 1, fs: [] as { base: Node; exp: Node }[] };
            factors(a, p);
            const q = { c: 1, fs: [] as { base: Node; exp: Node }[] };
            factors(b, q);
            const shared = q.fs.some((f) => p.fs.some((g) => same(f.base, g.base)));
            const c = fold('/', p.c, q.c);
            if (shared || (c !== null && q.c !== 1)) {
              for (const f of q.fs) {
                const g = p.fs.find((x) => same(x.base, f.base));
                if (g) g.exp = simplify(sub(g.exp, f.exp));
                else p.fs.push({ base: f.base, exp: simplify(neg(f.exp)) });
              }
              const top = p.fs.filter((f) => !(isNum(f.exp) && f.exp.v <= 0) && f.exp.k !== 'neg');
              const bottom = p.fs.filter((f) => (isNum(f.exp) && f.exp.v < 0) || f.exp.k === 'neg');
              const build = (fs: typeof top, k: number) => product(fs.reduce<Node>((acc, f) => mul(acc, pow(f.base, f.exp)), num(k)));
              const num_ = c ?? p.c, den = c === null ? q.c : 1;
              const flip = bottom.map((f) => ({ base: f.base, exp: simplify(neg(f.exp)) }));
              const lower = build(flip, den);
              return isValue(lower, 1) ? build(top, num_) : div(build(top, num_), lower);
            }
          }
          return div(a, b);
        }
        default: {
          if (isValue(b, 0)) return num(1);
          if (isValue(b, 1)) return a;
          if (isValue(a, 1)) return num(1);
          if (a.k === 'bin' && a.op === '^') return pow(a.a, step(mul(a.b, b)));
          if (a.k === 'call' && a.name === 'sqrt' && isValue(b, 2)) return a.args[0];
          return pow(a, b);
        }
      }
    }
  }
}

// ── Writing it back ──────────────────────────────────────────────────────────

const NAMES: Record<string, string> = { sin: 'sen', asin: 'asen', sinh: 'senh', sqrt: 'raiz', sign: 'signo', pow: 'potencia' };
const spanish = (name: string) => NAMES[name] ?? name;

const SUPER: Record<string, string> = { 2: '²', 3: '³' };

function numText(v: number): string {
  if (v === Math.PI) return 'π';
  if (v === Math.E) return 'e';
  return String(+v.toPrecision(12)).replace('.', ',');
}

/** Precedence: 1 sums, 2 products, 3 a leading minus, 4 powers, 5 atoms. */
function prec(n: Node): number {
  if (n.k === 'bin') return n.op === '+' || n.op === '-' ? 1 : n.op === '^' ? 4 : 2;
  if (n.k === 'neg') return 3;
  if (n.k === 'num' && n.v < 0) return 3;
  return 5;
}

const wrap = (n: Node, min: number) => (prec(n) < min ? `(${print(n)})` : print(n));

/** Whether a product starts with a letter or a power of one (so 3x² needs no dot). */
function letterFirst(n: Node): boolean {
  if (n.k === 'var' || n.k === 'cell') return true;
  if (n.k === 'bin' && n.op === '^') return n.a.k === 'var';
  if (n.k === 'bin' && n.op === '*') return letterFirst(n.a);
  return false;
}

/** Writes the tree in the notation it was read in: 2x·sen(x) + x²·cos(x). */
export function print(n: Node): string {
  switch (n.k) {
    case 'num': return numText(n.v);
    case 'var': return n.name;
    case 'cell': return n.ref;
    case 'neg': return `-${wrap(n.a, 2)}`;
    case 'call': return `${spanish(n.name)}(${n.args.map(print).join('; ')})`;
    case 'bin': {
      const { a, b } = n;
      if (n.op === '+') return `${print(a)} + ${print(b)}`;
      if (n.op === '-') return `${print(a)} - ${wrap(b, 2)}`;
      if (n.op === '*') {
        // A number before a letter or a power of one: 3x², without a dot.
        const tight = isNum(a) && !special(a.v) && a.v >= 0 && letterFirst(b);
        return `${wrap(a, 2)}${tight ? '' : '·'}${wrap(b, 3)}`;
      }
      if (n.op === '/') return `${wrap(a, 2)}/${wrap(b, 4)}`;
      const sup = isNum(b) ? SUPER[b.v] : undefined;
      const base = a.k === 'call' || prec(a) === 5 ? print(a) : `(${print(a)})`;
      return sup ? `${base}${sup}` : `${base}^${prec(b) === 5 ? print(b) : `(${print(b)})`}`;
    }
  }
}

/** The n-th derivative of the expression with respect to `v`, written back as text. */
export function derivativeText(src: string, v = 'x', n = 1): string {
  // Other letters are constants: x² + a·x derived by x.
  let tree = simplify(parse(src, [...new Set([v, 'x', 'y', 'z', 't'])]));
  for (let i = 0; i < n; i++) tree = simplify(d(tree, v));
  return print(tree);
}

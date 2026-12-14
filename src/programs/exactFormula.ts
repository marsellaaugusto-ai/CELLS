import { complexValue, type Complex } from '../engine/complex';
import { translateFormula } from '../engine/translate';
import { parseFormula, type Node } from '../equations/parse';
import { ExactError, ONE, ZERO, add, cmp, div, isInteger, isZero, mul, neg, parseRat, rat, sub, toNumber, type Rat } from '../exact/rational';
import { exactComplexValueText, parseExactComplex, toComplexNumber, type RComplex } from '../exact/complexText';
import { isError, type Value } from '../model/types';
import type { Bindings } from './formula';
import type { PValue } from './types';

// A node's formula calculated with fractions, for an Iterar with «fracciones exactas»: halving
// 3+4i two hundred times gives 1824800363140073127359051977856583921/2¹⁵¹ exactly, where
// decimals lose the last digits after some 50 halvings. Arithmetic, the IM functions that stay
// in fractions (IM.REAL, COMPLEJO, IM.SUSTR…), REDONDEAR, RESIDUO, ES.PAR, SI… are exact; what
// can't be a fraction (IM.ABS of 1+i is √2) comes out as a decimal, which is fine to compare.
// A formula with a function this calculator doesn't know throws Unsupported, and the caller
// runs it with decimals instead (and says so).

export class Unsupported extends Error {}

/** A value while calculating: an exact complex number, a decimal one, a truth value or text. */
type X = { k: 'q'; z: RComplex } | { k: 'f'; z: Complex } | { k: 'b'; v: boolean } | { k: 's'; v: string };

class Failed extends Error {
  constructor(readonly code: string) {
    super(code);
  }
}

const real = (r: Rat): X => ({ k: 'q', z: { re: r, im: ZERO } });
const float = (re: number, im = 0): X => ({ k: 'f', z: { re, im } });

const cAdd = (a: RComplex, b: RComplex): RComplex => ({ re: add(a.re, b.re), im: add(a.im, b.im) });
const cSub = (a: RComplex, b: RComplex): RComplex => ({ re: sub(a.re, b.re), im: sub(a.im, b.im) });
const cMul = (a: RComplex, b: RComplex): RComplex => ({ re: sub(mul(a.re, b.re), mul(a.im, b.im)), im: add(mul(a.re, b.im), mul(a.im, b.re)) });
function cDiv(a: RComplex, b: RComplex): RComplex {
  const d = add(mul(b.re, b.re), mul(b.im, b.im));
  if (isZero(d)) throw new Failed('#DIV/0!');
  return { re: div(add(mul(a.re, b.re), mul(a.im, b.im)), d), im: div(sub(mul(a.im, b.re), mul(a.re, b.im)), d) };
}
function cPow(a: RComplex, k: number): RComplex {
  if (k < 0) return cDiv({ re: ONE, im: ZERO }, cPow(a, -k));
  let out: RComplex = { re: ONE, im: ZERO }, base = a;
  while (k) {
    if (k & 1) out = cMul(out, base);
    base = cMul(base, base);
    k >>= 1;
  }
  return out;
}

const toFloat = (x: X): Complex => {
  if (x.k === 'q') return toComplexNumber(x.z);
  if (x.k === 'f') return x.z;
  if (x.k === 'b') return { re: +x.v, im: 0 };
  throw new Failed('#VALUE!');
};
const exactOf = (x: X): RComplex | null => (x.k === 'q' ? x.z : x.k === 'b' ? { re: x.v ? ONE : ZERO, im: ZERO } : null);

/** A real number exactly, or null when it is a decimal; complex or text → #VALUE!/#NUM!. */
function realOf(x: X): Rat | null {
  if (x.k === 's') {
    const z = parseExactComplex(x.v);
    if (!z) throw new Failed('#VALUE!');
    x = { k: 'q', z };
  }
  if (x.k === 'b') return x.v ? ONE : ZERO;
  if (x.k === 'f') {
    if (x.z.im !== 0) throw new Failed('#NUM!');
    return null;
  }
  if (!isZero(x.z.im)) throw new Failed('#NUM!');
  return x.z.re;
}
/** A real number as a decimal (for the functions that leave fractions). */
function num(x: X): number {
  const r = realOf(x);
  return r ? toNumber(r) : (x as { z: Complex }).z.re;
}
/** A complex argument of an IM function: text like "3+2i" is read too. */
function complexArg(x: X): X {
  if (x.k !== 's') return x;
  const z = parseExactComplex(x.v);
  if (!z) throw new Failed('#NUM!');
  return { k: 'q', z };
}

const floorRat = (r: Rat): bigint => {
  const q = r.n / r.d;
  return r.n < 0n && q * r.d !== r.n ? q - 1n : q;
};
const truncRat = (r: Rat): bigint => r.n / r.d;

/** REDONDEAR and its kin, exactly: half away from zero (as Excel), up, down. */
function roundRat(r: Rat, digits: number, mode: 'half' | 'up' | 'down'): Rat {
  const scale = rat(10n ** BigInt(Math.abs(digits)));
  const s = digits >= 0 ? mul(r, scale) : div(r, scale);
  const a = s.n < 0n ? neg(s) : s;
  const whole = truncRat(a);
  const rest = sub(a, rat(whole));
  const up = mode === 'up' ? !isZero(rest) : mode === 'down' ? false : cmp(rest, rat(1n, 2n)) >= 0;
  const k = rat(s.n < 0n ? -(whole + (up ? 1n : 0n)) : whole + (up ? 1n : 0n));
  return digits >= 0 ? div(k, scale) : mul(k, scale);
}

const truthy = (x: X): boolean => {
  if (x.k === 'b') return x.v;
  if (x.k === 's') throw new Failed('#VALUE!');
  if (x.k === 'f') return x.z.re !== 0 || x.z.im !== 0;
  return !isZero(x.z.re) || !isZero(x.z.im);
};

function arith(o: string, a: X, b: X): X {
  if (a.k === 's') a = complexArg(a);
  if (b.k === 's') b = complexArg(b);
  const ea = exactOf(a), eb = exactOf(b);
  if (o === '^') {
    if (eb && isZero(eb.im) && isInteger(eb.re) && ea && (eb.re.n < 1000n && eb.re.n > -1000n)) return { k: 'q', z: cPow(ea, Number(eb.re.n)) };
    const fa = toFloat(a), fb = toFloat(b);
    if (fa.im || fb.im) throw new Unsupported();
    return float(fa.re ** fb.re);
  }
  if (ea && eb) {
    const z = o === '+' ? cAdd(ea, eb) : o === '-' ? cSub(ea, eb) : o === '*' ? cMul(ea, eb) : cDiv(ea, eb);
    return { k: 'q', z };
  }
  const fa = toFloat(a), fb = toFloat(b);
  if (fa.im || fb.im) throw new Unsupported();
  if (o === '/' && fb.re === 0) throw new Failed('#DIV/0!');
  return float(o === '+' ? fa.re + fb.re : o === '-' ? fa.re - fb.re : o === '*' ? fa.re * fb.re : fa.re / fb.re);
}

function compare(o: string, a: X, b: X): X {
  let c: number;
  if (a.k === 's' && b.k === 's') c = a.v.toLowerCase() < b.v.toLowerCase() ? -1 : a.v.toLowerCase() > b.v.toLowerCase() ? 1 : 0;
  else {
    const ea = exactOf(a), eb = exactOf(b);
    if (ea && eb && (o === '=' || o === '<>')) {
      const same = cmp(ea.re, eb.re) === 0 && cmp(ea.im, eb.im) === 0;
      return { k: 'b', v: o === '=' ? same : !same };
    }
    const ra = realOf(a), rb = realOf(b);
    c = ra && rb ? cmp(ra, rb) : Math.sign(num(a) - num(b));
  }
  const v = o === '=' ? c === 0 : o === '<>' ? c !== 0 : o === '<' ? c < 0 : o === '>' ? c > 0 : o === '<=' ? c <= 0 : c >= 0;
  return { k: 'b', v };
}

type Fn = (args: Node[], ev: (n: Node) => X) => X;

const each = (args: Node[], ev: (n: Node) => X) => args.map(ev);
const sumOf = (xs: X[], f: (a: X, b: X) => X, start: X) => xs.reduce(f, start);

const FUNCTIONS: Record<string, Fn> = {
  IMREAL: ([z], ev) => {
    const x = complexArg(ev(z));
    return x.k === 'q' ? real(x.z.re) : float(toFloat(x).re);
  },
  IMAGINARY: ([z], ev) => {
    const x = complexArg(ev(z));
    return x.k === 'q' ? real(x.z.im) : float(toFloat(x).im);
  },
  COMPLEX: ([a, b], ev) => {
    const ra = realOf(ev(a)), rb = b ? realOf(ev(b)) : ZERO;
    if (ra && rb) return { k: 'q', z: { re: ra, im: rb } };
    return { k: 'f', z: { re: num(ev(a)), im: b ? num(ev(b)) : 0 } };
  },
  IMSUM: (args, ev) => sumOf(each(args, ev), (a, b) => arith('+', a, b), real(ZERO)),
  IMPRODUCT: (args, ev) => sumOf(each(args, ev), (a, b) => arith('*', a, b), real(ONE)),
  IMSUB: ([a, b], ev) => arith('-', ev(a), ev(b)),
  IMDIV: ([a, b], ev) => arith('/', ev(a), ev(b)),
  IMCONJUGATE: ([z], ev) => {
    const x = complexArg(ev(z));
    if (x.k === 'q') return { k: 'q', z: { re: x.z.re, im: neg(x.z.im) } };
    const f = toFloat(x);
    return float(f.re, -f.im);
  },
  IMPOWER: ([z, n], ev) => arith('^', complexArg(ev(z)), ev(n)),
  IMABS: ([z], ev) => {
    const x = complexArg(ev(z));
    if (x.k === 'q') {
      if (isZero(x.z.im)) return real(x.z.re.n < 0n ? neg(x.z.re) : x.z.re);
      if (isZero(x.z.re)) return real(x.z.im.n < 0n ? neg(x.z.im) : x.z.im);
    }
    const f = toFloat(x);
    return float(Math.hypot(f.re, f.im));
  },
  ABS: ([a], ev) => {
    const x = ev(a), r = realOf(x);
    return r ? real(r.n < 0n ? neg(r) : r) : float(Math.abs(num(x)));
  },
  SIGN: ([a], ev) => real(rat(BigInt(Math.sign(num(ev(a)))))),
  ROUND: ([a, d], ev) => rounding(ev(a), d ? num(ev(d)) : 0, 'half'),
  ROUNDUP: ([a, d], ev) => rounding(ev(a), d ? num(ev(d)) : 0, 'up'),
  ROUNDDOWN: ([a, d], ev) => rounding(ev(a), d ? num(ev(d)) : 0, 'down'),
  TRUNC: ([a, d], ev) => rounding(ev(a), d ? num(ev(d)) : 0, 'down'),
  INT: ([a], ev) => {
    const x = ev(a), r = realOf(x);
    return r ? real(rat(floorRat(r))) : float(Math.floor(num(x)));
  },
  MOD: ([a, b], ev) => {
    const x = ev(a), y = ev(b), rx = realOf(x), ry = realOf(y);
    if (rx && ry) {
      if (isZero(ry)) throw new Failed('#DIV/0!');
      return real(sub(rx, mul(ry, rat(floorRat(div(rx, ry))))));
    }
    const p = num(x), q = num(y);
    if (q === 0) throw new Failed('#DIV/0!');
    return float(p - q * Math.floor(p / q));
  },
  QUOTIENT: ([a, b], ev) => {
    const rx = realOf(ev(a)), ry = realOf(ev(b));
    if (!rx || !ry) throw new Unsupported();
    if (isZero(ry)) throw new Failed('#DIV/0!');
    return real(rat(truncRat(div(rx, ry))));
  },
  ISEVEN: ([a], ev) => parity(ev(a), 0n),
  ISODD: ([a], ev) => parity(ev(a), 1n),
  POWER: ([a, b], ev) => arith('^', ev(a), ev(b)),
  SUM: (args, ev) => sumOf(each(args, ev), (a, b) => arith('+', a, b), real(ZERO)),
  PRODUCT: (args, ev) => sumOf(each(args, ev), (a, b) => arith('*', a, b), real(ONE)),
  MAX: (args, ev) => each(args, ev).reduce((a, b) => (truthy(compare('>=', a, b)) ? a : b)),
  MIN: (args, ev) => each(args, ev).reduce((a, b) => (truthy(compare('<=', a, b)) ? a : b)),
  IF: ([c, t, f], ev) => (truthy(ev(c)) ? (t ? ev(t) : { k: 'b', v: true }) : f ? ev(f) : { k: 'b', v: false }),
  AND: (args, ev) => ({ k: 'b', v: args.every((a) => truthy(ev(a))) }),
  OR: (args, ev) => ({ k: 'b', v: args.some((a) => truthy(ev(a))) }),
  NOT: ([a], ev) => ({ k: 'b', v: !truthy(ev(a)) }),
  TRUE: () => ({ k: 'b', v: true }),
  FALSE: () => ({ k: 'b', v: false }),
};

function rounding(x: X, digits: number, mode: 'half' | 'up' | 'down'): X {
  const r = realOf(x);
  const d = Math.trunc(digits);
  if (r && Math.abs(d) <= 300) return real(roundRat(r, d, mode));
  const v = num(x), s = 10 ** d;
  const f = mode === 'half' ? Math.round(Math.abs(v) * s) : mode === 'up' ? Math.ceil(Math.abs(v) * s) : Math.floor(Math.abs(v) * s);
  return float((Math.sign(v) * f) / s);
}

/** ES.PAR / ES.IMPAR: the whole part (towards zero, as Excel) is even / odd. */
function parity(x: X, want: bigint): X {
  const r = realOf(x);
  const whole = r ? truncRat(r) : BigInt(Math.trunc(num(x)));
  return { k: 'b', v: ((whole % 2n) + 2n) % 2n === want };
}

/** A value from a wire, read exactly: 0,1 is 1/10, "3+4i" is 3+4i, "(37/32)+(1/2)i" as it says. */
function fromWire(v: PValue): X {
  if (Array.isArray(v)) throw new Unsupported();
  if (v === null) return real(ZERO);
  if (typeof v === 'boolean') return { k: 'b', v };
  if (typeof v === 'object' && isError(v as Value)) throw new Failed((v as { error: string }).error);
  const z = parseExactComplex(v);
  if (z) return { k: 'q', z };
  return { k: 's', v: String(v) };
}

const MAX_SAFE = BigInt(Number.MAX_SAFE_INTEGER);

/** Back onto a wire: a whole number as a number, a fraction or a complex one as its exact text. */
function toWire(x: X): PValue {
  if (x.k === 'b') return x.v;
  if (x.k === 's') return x.v;
  if (x.k === 'f') return complexValue(x.z);
  if (isZero(x.z.im) && isInteger(x.z.re) && x.z.re.n <= MAX_SAFE && x.z.re.n >= -MAX_SAFE) return Number(x.z.re.n);
  return exactComplexValueText(x.z);
}

/** A formula ready to run exactly many times. */
export interface ExactRunnable {
  run(b: Bindings): PValue;
}

const cache = new Map<string, Node>();

/** Prepares the formula; throws Unsupported when it can't be calculated with fractions. */
export function prepareExact(formula: string): ExactRunnable {
  let tree = cache.get(formula);
  if (!tree) {
    try {
      tree = parseFormula(translateFormula(formula.replace(/^=/, '')));
    } catch {
      throw new Unsupported();
    }
    check(tree);
    if (cache.size > 500) cache.clear();
    cache.set(formula, tree);
  }
  const root = tree;
  return {
    run(b: Bindings): PValue {
      const ev = (n: Node): X => {
        switch (n.t) {
          case 'num': {
            const r = parseRat(n.src);
            return r ? real(r) : float(n.v);
          }
          case 'str':
            return { k: 's', v: n.v };
          case 'bool':
            return { k: 'b', v: n.v };
          case 'par':
            return ev(n.a);
          case 'neg':
            return arith('-', real(ZERO), ev(n.a));
          case 'pct':
            return arith('/', ev(n.a), real(rat(100n)));
          case 'name':
          case 'ref': {
            const key = (n.t === 'name' ? n.name : n.key).toLowerCase();
            const v = b.get(key);
            if (v === undefined) throw new Failed('#NAME?');
            return fromWire(v);
          }
          case 'fn':
            return FUNCTIONS[n.f](n.args, ev);
          case 'op':
            if (['+', '-', '*', '/', '^'].includes(n.o)) return arith(n.o, ev(n.a), ev(n.b));
            return compare(n.o, ev(n.a), ev(n.b));
          default:
            throw new Failed('#VALUE!');
        }
      };
      try {
        return toWire(ev(root));
      } catch (e) {
        if (e instanceof Failed) return { error: e.code } as Value;
        if (e instanceof ExactError) return { error: /cero/.test(e.message) ? '#DIV/0!' : '#NUM!' } as Value;
        throw e;
      }
    },
  };
}

/** Every function and operator of the formula has an exact version here. */
function check(n: Node): void {
  switch (n.t) {
    case 'fn':
      if (!FUNCTIONS[n.f]) throw new Unsupported();
      n.args.forEach(check);
      return;
    case 'op':
      if (!['+', '-', '*', '/', '^', '=', '<>', '<', '>', '<=', '>='].includes(n.o)) throw new Unsupported();
      check(n.a);
      check(n.b);
      return;
    case 'neg':
    case 'pct':
    case 'par':
      check(n.a);
      return;
    case 'range':
    case 'ext':
    case 'err':
      throw new Unsupported();
    default:
      return;
  }
}

/** A value of an exact frame as a decimal, for a formula that runs with decimals instead. */
export function wireToDecimal(v: PValue): PValue {
  if (typeof v !== 'string' || !/\//.test(v)) return v;
  const z = parseExactComplex(v);
  return z ? complexValue(toComplexNumber(z)) : v;
}

import { ExactError, ZERO, fromNumber, isZero, neg, parseRat, toNumber, type Rat } from './rational';

// Complex numbers with fractions for parts, exactly: (37/32)+(27/32)i. This is how an Iterar
// with «fracciones exactas» writes its values (in the sheet, on the wires, in the Gráfico), and
// how they are read back. Each part with a fraction goes in brackets and the sign stays outside,
// as a = q/v and b = p/m in a + bi.

export interface RComplex {
  re: Rat;
  im: Rat;
}

/** Splits "a+bi" at the signs that separate terms: not inside brackets, not after an e. */
function terms(s: string): string[] | null {
  const out: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(') depth++;
    else if (ch === ')') {
      if (--depth < 0) return null;
    } else if ((ch === '+' || ch === '-') && depth === 0 && i > start && !/[eE]/.test(s[i - 1])) {
      out.push(s.slice(start, i));
      start = i;
    }
  }
  if (depth) return null;
  out.push(s.slice(start));
  return out;
}

/** One signed term: 3, -1/2, (5/7), -(1/3), 2,5e-3. */
function ratTerm(t: string): Rat | null {
  let sign = 1;
  if (t[0] === '+' || t[0] === '-') {
    if (t[0] === '-') sign = -1;
    t = t.slice(1);
  }
  if (t.startsWith('(') && t.endsWith(')')) t = t.slice(1, -1);
  const r = t === '' ? null : parseRat(t);
  return r && (sign < 0 ? neg(r) : r);
}

/**
 * A value read exactly: a number (as the shortest decimal that gives it), a fraction ("37/32") or
 * a complex number whose parts are decimals or fractions ("(3/2)-(5/7)i", "1,5+2i", "-i").
 * Null when it isn't one.
 */
export function parseExactComplex(v: unknown): RComplex | null {
  if (typeof v === 'number') return Number.isFinite(v) ? { re: fromNumber(v), im: ZERO } : null;
  if (typeof v === 'boolean') return { re: v ? parseRat('1')! : ZERO, im: ZERO };
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, '').replace(/\*(?=[ij]$)/, '');
  if (!s || s.length > 50_000) return null;
  const parts = terms(s);
  if (!parts || parts.length > 2) return null;
  let re: Rat | null = null, im: Rat | null = null;
  for (const p of parts) {
    if (/[ij]$/.test(p)) {
      if (im) return null;
      const body = p.slice(0, -1);
      im = body === '' || body === '+' ? parseRat('1') : body === '-' ? parseRat('-1') : ratTerm(body);
      if (!im) return null;
    } else {
      if (re || im) return null;
      re = ratTerm(p);
      if (!re) return null;
    }
  }
  return { re: re ?? ZERO, im: im ?? ZERO };
}

const isPowerOfTwo = (d: bigint) => d > 0n && (d & (d - 1n)) === 0n;
const SUP: Record<string, string> = { 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
/** 2¹⁵¹. */
export const twoTo = (k: number) => `2${String(k).replace(/\d/g, (c) => SUP[c])}`;

/**
 * A fraction to read: 37/32, and with a large power of two below it as one (…/2¹⁵¹), since its
 * 46 digits say nothing. Only for showing: the value keeps its digits (fracText).
 */
export function ratLabel(r: Rat): string {
  if (r.d === 1n) return r.n.toString();
  if (isPowerOfTwo(r.d) && r.d > 65_536n) return `${r.n}/${twoTo(r.d.toString(2).length - 1)}`;
  return `${r.n}/${r.d}`;
}

const frac = (r: Rat) => (r.d === 1n ? r.n.toString() : `${r.n}/${r.d}`);

/** Writes a + bi with `part` for each part's absolute value: (3/2)-(5/7)i, 2+i, -(1/3)i. */
function write(z: RComplex, part: (r: Rat) => string): string {
  const abs = (r: Rat) => (r.n < 0n ? neg(r) : r);
  const wrap = (r: Rat) => {
    const t = part(abs(r));
    return /\//.test(t) ? `(${t})` : t;
  };
  if (isZero(z.im)) return `${z.re.n < 0n ? '-' : ''}${part(abs(z.re))}`;
  const one = z.im.d === 1n && (z.im.n === 1n || z.im.n === -1n);
  const im = `${one ? '' : wrap(z.im)}i`;
  if (isZero(z.re)) return `${z.im.n < 0n ? '-' : ''}${im}`;
  return `${z.re.n < 0n ? '-' : ''}${wrap(z.re)}${z.im.n < 0n ? '-' : '+'}${im}`;
}

/** The text of an exact complex number, with every digit (what goes on the wires and in the sheet). */
export const exactComplexValueText = (z: RComplex) => write(z, frac);

/** The same, to read: big powers of two below the line written as 2ᵏ. */
export const exactComplexLabel = (z: RComplex) => write(z, ratLabel);

/** The nearest double of each part (to draw it). */
export const toComplexNumber = (z: RComplex) => ({ re: toNumber(z.re), im: toNumber(z.im) });

/** Text that only an exact calculation writes (a fraction in it), so the reader knows to keep it. */
export const isExactText = (v: unknown): v is string => typeof v === 'string' && /\d\/\d/.test(v) && parseExactComplex(v) !== null;

export { ExactError };

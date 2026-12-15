// Exact forms of a computed number: 0,333… → 1/3, 2,356… → 3π/4, 0,707… → √2/2,
// 1,618… → (1+√5)/2. The sheet keeps calculating with decimals (doubles); this only finds the
// simple number a result most likely is, to SHOW it (the «Exacto» mode and the Fracción format).
// A form is accepted only when it matches to about 12 significant digits and is small (a
// denominator up to 10 000, a root of a number up to 10 000), so ordinary measured data don't turn
// into strange fractions. It is a recognition, not a proof: the decimal stays one click away.

import { parseComplex, type Complex } from './complex';
import { exactComplexLabel, parseExactComplex, twoTo } from '../exact/complexText';
import type { Value } from '../model/types';

/** Matching tolerance, relative to the size of the number. */
const TOL = 1e-12;
const MAX_DEN = 10_000;

const close = (a: number, b: number) => Math.abs(a - b) <= TOL * Math.max(1, Math.abs(a));

const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};

/** The simplest fraction p/q (q ≤ maxDen) equal to x within the tolerance, by continued fractions. */
export function toFraction(x: number, maxDen = MAX_DEN): [number, number] | null {
  if (!Number.isFinite(x)) return null;
  let h0 = 0, h1 = 1, k0 = 1, k1 = 0;
  let y = x;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(y);
    [h0, h1] = [h1, a * h1 + h0];
    [k0, k1] = [k1, a * k1 + k0];
    if (k1 > maxDen) return null;
    if (close(x, h1 / k1)) return [h1, k1];
    const rest = y - a;
    if (rest < 1e-15) return null;
    y = 1 / rest;
  }
  return null;
}

/** The nearest fraction with a denominator up to maxDen (what Excel's # ?????/????? shows). */
export function nearestFraction(x: number, maxDen = MAX_DEN): [number, number] {
  let best: [number, number] = [Math.round(x), 1];
  let h0 = 0, h1 = 1, k0 = 1, k1 = 0, y = x;
  for (let i = 0; i < 40; i++) {
    const a = Math.floor(y);
    const h = a * h1 + h0, k = a * k1 + k0;
    if (k > maxDen) break;
    [h0, h1, k0, k1] = [h1, h, k1, k];
    best = [h, k];
    const rest = y - a;
    if (rest < 1e-15) break;
    y = 1 / rest;
  }
  return best;
}

/** √n as s·√r with r free of squares. */
function rootParts(n: number): [number, number] {
  let s = 1, r = n;
  for (let f = 2; f * f <= r; f++)
    while (r % (f * f) === 0) {
      r /= f * f;
      s *= f;
    }
  return [s, r];
}

/** A coefficient in front of a symbol: 1 → '', −1 → '−', 3 → '3'. */
const coef = (p: number) => (p === 1 ? '' : p === -1 ? '-' : String(p));

/** p·sym/q, with the sign in front: 3π/4, −π, √2/2. */
function times(p: number, sym: string, q: number) {
  const g = gcd(p, q);
  p /= g;
  q /= g;
  return `${coef(p)}${sym}${q === 1 ? '' : `/${q}`}`;
}

/** x as (m ± s√r)/q, a root of a small quadratic (the golden ratio, 2 − √3…). */
function quadratic(x: number): string | null {
  for (let q = 1; q <= 24; q++) {
    const t = x * q;
    const m0 = Math.round(t);
    for (let m = m0 - 60; m <= m0 + 60; m++) {
      const d = t - m;
      const n = Math.round(d * d);
      if (n < 2 || n > 10_000 || !close(d * d, n)) continue;
      const [s, r] = rootParts(n);
      if (r === 1) continue;
      const sign = d < 0 ? '-' : '+';
      // A common factor of m, s and q comes out: (2+2√5)/4 → (1+√5)/2.
      const g = gcd(gcd(m, s), q);
      const [mm, ss, qq] = [m / g, s / g, q / g];
      const root = `${ss === 1 ? '' : ss}√${r}`;
      const top = mm === 0 ? `${sign === '-' ? '-' : ''}${root}` : `${mm}${sign}${root}`;
      return qq === 1 ? top : mm === 0 ? `${top}/${qq}` : `(${top})/${qq}`;
    }
  }
  return null;
}

const cache = new Map<number, string | null>();

/**
 * The exact form of a number, or null when it has none worth showing (an integer, or no simple
 * form matches). Uses '/' and the Spanish minus sign is left to the caller's font.
 */
export function exactText(x: number): string | null {
  if (!Number.isFinite(x) || Number.isInteger(x) || Math.abs(x) < 1e-11 || Math.abs(x) > 1e9) return null;
  const hit = cache.get(x);
  if (hit !== undefined) return hit;
  const out = find(x);
  if (cache.size > 5000) cache.clear();
  cache.set(x, out);
  return out;
}

function find(x: number): string | null {
  const f = toFraction(x);
  if (f) return `${f[0]}/${f[1]}`;
  const h = halves(x);
  if (h) return h;
  // A multiple of π (angles), then a root (√2/2), then e, then a quadratic number.
  const pi = toFraction(x / Math.PI, 360);
  if (pi && pi[0] !== 0 && Math.abs(pi[0]) <= 10_000) return times(pi[0], 'π', pi[1]);
  const sq = toFraction(x * x, 1000);
  // (A number next to 0, what rounding leaves, squares to 0: it isn't √0.)
  if (sq && sq[0] > 0 && sq[0] <= 10_000_000) {
    // √(a/b) = √(a·b)/b.
    const [s, r] = rootParts(sq[0] * sq[1]);
    if (r !== 1) return times(Math.sign(x) * s, `√${r}`, sq[1]);
  }
  const e = toFraction(x / Math.E, 100);
  if (e && e[0] !== 0 && Math.abs(e[0]) <= 1000) return times(e[0], 'e', e[1]);
  return quadratic(x);
}

/**
 * A fraction whose denominator is a power of two, as halving again and again gives: 781/1024,
 * 37/2²⁰. A double holds these exactly, so it isn't a guess; to keep ordinary decimals (0,1 is
 * also some p/2ᵏ, with p of 53 bits) from turning into one, p has to be short (up to 2⁴⁰).
 */
function halves(x: number): string | null {
  let p = x, k = 0;
  while (!Number.isInteger(p) && k < 80) {
    p *= 2;
    k++;
  }
  if (!Number.isInteger(p) || k === 0 || Math.abs(p) > 2 ** 40) return null;
  return k <= 16 ? `${p}/${2 ** k}` : `${p}/${twoTo(k)}`;
}

/** A complex number with its parts in exact form where they have one: 1/2+√3/2i. */
export function exactComplexText(z: Complex): string | null {
  const re = exactText(z.re), im = exactText(z.im);
  if (re === null && im === null) return null;
  const part = (v: number, t: string | null) => t ?? String(Math.round(v * 1e10) / 1e10).replace('.', ',');
  if (z.im === 0) return re;
  // Each part with a fraction or a root goes in brackets, the sign outside: (3/2)-(5/7)i, as
  // a = q/v and b = p/m.
  const wrap = (t: string) => (/[/√π]/.test(t) ? `(${t})` : t);
  const imAbs = Math.abs(z.im) === 1 ? '' : wrap(part(Math.abs(z.im), im === null ? null : im.replace(/^-/, '')));
  if (z.re === 0) return `${z.im < 0 ? '-' : ''}${imAbs}i`;
  return `${wrap(part(z.re, re))}${z.im < 0 ? '-' : '+'}${imAbs}i`;
}

/** A cell's value in exact form (a number, or a complex number written as text), or null. */
export function exactValueText(v: Value): string | null {
  if (typeof v === 'number') return exactText(v);
  if (typeof v !== 'string') return null;
  // Written by an exact calculation: its own digits, not a guess from the decimal.
  if (/\d\/\d/.test(v)) {
    const q = parseExactComplex(v);
    if (q) return exactComplexLabel(q);
  }
  if (!/i$/.test(v.trim())) return null;
  const z = parseComplex(v);
  return z ? exactComplexText(z) : null;
}

// The «Exacto» switch, for the places that write numbers outside the grid (Programas, the
// selection's totals, the Gráfico of a program). App sets it on each render.
let exactOn = false;
const listeners = new Set<() => void>();
export const setExactDisplay = (on: boolean) => {
  if (on === exactOn) return;
  exactOn = on;
  // App sets it while it renders: the others hear of it after that render, not during it.
  queueMicrotask(() => listeners.forEach((f) => f()));
};
export const exactDisplay = () => exactOn;
/** Called when the switch changes (for a component to show it: useSyncExternalStore). */
export const onExactDisplay = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
// The switch lives in the app's settings; App gives the way to flip it, so a button anywhere
// (the Gráfico of Programas) flips the same one and both always agree.
let flip: (() => void) | null = null;
export const setExactToggle = (f: (() => void) | null) => {
  flip = f;
};
export const toggleExactDisplay = () => flip?.();

/** A number as the switch says: its exact form when on and it has one, else `decimal(x)`. */
export function shownNumber(x: number, decimal: (x: number) => string): string {
  return (exactOn && exactText(x)) || decimal(x);
}

/** A complex number as the switch says (complexLabel otherwise). */
export function shownComplex(z: Complex, decimal: (z: Complex) => string): string {
  return (exactOn && exactComplexText(z)) || decimal(z);
}

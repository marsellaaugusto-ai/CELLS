// Complex numbers as the sheet writes them: text like "3+2i", "-i", "0.5-2j" (as in Excel), or a
// plain number when the imaginary part is 0. One reader and one writer, so the IM functions, the
// eigenvalues and the canvas's Argand plane all agree.

import { parseExactComplex, toComplexNumber } from '../exact/complexText';

export interface Complex {
  re: number;
  im: number;
}

// 15 digits, as Excel: enough that a value read back (π written as text) stays exact.
const short = (x: number) => String(Number(x.toPrecision(15)));

/** Rounds away float noise: 1e-17 next to 1 is 0. */
export function tidyComplex(z: Complex): Complex {
  const scale = Math.max(Math.abs(z.re), Math.abs(z.im), 1e-300);
  const clean = (v: number) => (Math.abs(v) < 1e-13 * scale ? 0 : Number(v.toPrecision(14)));
  return { re: clean(z.re), im: clean(z.im) };
}

/** A complex number as Excel writes it: 3+2i, 3-2i, 2i, -i. A real one stays a number. */
export function complexValue(z: Complex, suffix: 'i' | 'j' = 'i'): number | string {
  const t = tidyComplex(z);
  if (t.im === 0) return t.re;
  const im = Math.abs(t.im) === 1 ? '' : short(Math.abs(t.im));
  if (t.re === 0) return `${t.im < 0 ? '-' : ''}${im}${suffix}`;
  return `${short(t.re)}${t.im < 0 ? '-' : '+'}${im}${suffix}`;
}

const NUM = String.raw`(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:[eE][-+]?\d+)?`;
const FULL = new RegExp(String.raw`^([-+]?${NUM})?(?:([-+])(${NUM})?\*?([ij]))?$|^([-+]?)(${NUM})?\*?([ij])$`);

const toNum = (s: string) => Number(s.replace(',', '.'));

/** Reads a complex number from a cell value; null if it isn't one ("3+2i", "i", 4, "2.5"). */
export function parseComplex(v: unknown): Complex | null {
  if (typeof v === 'number') return Number.isFinite(v) ? { re: v, im: 0 } : null;
  if (typeof v === 'boolean') return { re: +v, im: 0 };
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, '').replace(/^\+/, '');
  if (!s) return null;
  const m = FULL.exec(s);
  if (!m) {
    // Parts written as fractions, as an exact calculation gives them: (37/32)+(27/32)i.
    if (!/\d\/\d/.test(s)) return null;
    const z = parseExactComplex(s);
    return z ? toComplexNumber(z) : null;
  }
  if (m[7]) {
    // Only an imaginary part: "2i", "-i".
    const mag = m[6] ? toNum(m[6]) : 1;
    return { re: 0, im: m[5] === '-' ? -mag : mag };
  }
  if (!m[1] && !m[4]) return null;
  const re = m[1] ? toNum(m[1]) : 0;
  const im = m[4] ? (m[2] === '-' ? -1 : 1) * (m[3] ? toNum(m[3]) : 1) : 0;
  return Number.isFinite(re) && Number.isFinite(im) ? { re, im } : null;
}

export const add = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
export const sub = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im });
export const mul = (a: Complex, b: Complex): Complex => ({ re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re });
export function div(a: Complex, b: Complex): Complex {
  const d = b.re * b.re + b.im * b.im;
  if (d === 0) throw new RangeError('división por cero');
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
}
export const abs = (z: Complex) => Math.hypot(z.re, z.im);
export const arg = (z: Complex) => Math.atan2(z.im, z.re);
export const conj = (z: Complex): Complex => ({ re: z.re, im: -z.im });
export const polar = (r: number, t: number): Complex => ({ re: r * Math.cos(t), im: r * Math.sin(t) });
export const exp = (z: Complex): Complex => polar(Math.exp(z.re), z.im);
export function ln(z: Complex): Complex {
  if (z.re === 0 && z.im === 0) throw new RangeError('ln 0');
  return { re: Math.log(abs(z)), im: arg(z) };
}

/** zⁿ by De Moivre (any real n; whole n gives exact results for small cases). */
export function pow(z: Complex, n: number): Complex {
  if (Number.isInteger(n) && Math.abs(n) <= 64) {
    let out: Complex = { re: 1, im: 0 };
    for (let k = 0; k < Math.abs(n); k++) out = mul(out, z);
    return n < 0 ? div({ re: 1, im: 0 }, out) : out;
  }
  if (z.re === 0 && z.im === 0) return n > 0 ? z : { re: Infinity, im: 0 };
  return polar(abs(z) ** n, arg(z) * n);
}

/** The n n-th roots of z, by increasing angle from the principal one: a regular n-gon. */
export function roots(z: Complex, n: number): Complex[] {
  const r = abs(z) ** (1 / n), t = arg(z);
  return Array.from({ length: n }, (_, k) => polar(r, (t + 2 * Math.PI * k) / n));
}

export const sin = (z: Complex): Complex => ({ re: Math.sin(z.re) * Math.cosh(z.im), im: Math.cos(z.re) * Math.sinh(z.im) });
export const cos = (z: Complex): Complex => ({ re: Math.cos(z.re) * Math.cosh(z.im), im: -Math.sin(z.re) * Math.sinh(z.im) });

/**
 * CCR, the real joint coefficient: a + b for z = a + bi. Dividing the imaginary term by i
 * leaves its coefficient, so a + (bi)/i = a + b.
 */
export const ccr = (z: Complex) => z.re + z.im;

/** "r∠θ°": the polar form in degrees, as engineers write it. */
export function polarText(z: Complex): string {
  const t = tidyComplex(z);
  const deg = (arg(t) * 180) / Math.PI;
  return `${short(Number(abs(t).toPrecision(6)))}∠${short(Number(deg.toPrecision(6)))}°`;
}

/** A short label for drawings: 4 significant digits and a decimal comma, "−1,442+0,4684i". */
export function complexLabel(z: Complex, digits = 4): string {
  const t = tidyComplex(z);
  const f = (v: number) => String(Number(v.toPrecision(digits))).replace('.', ',');
  if (t.im === 0) return f(t.re).replace('-', '−');
  const im = Math.abs(t.im) === 1 ? '' : f(Math.abs(t.im));
  const text = t.re === 0 ? `${t.im < 0 ? '-' : ''}${im}i` : `${f(t.re)}${t.im < 0 ? '-' : '+'}${im}i`;
  return text.replace(/-/g, '−');
}

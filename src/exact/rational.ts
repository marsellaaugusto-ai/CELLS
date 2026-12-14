// Exact rational numbers n/d with BigInt: no rounding at any step, so 0,1 + 0,2 is exactly 3/10
// and the inverse of a Hilbert matrix comes out in whole numbers. The «Exacto» display mode
// (engine/exact.ts) only RECOGNIZES the fraction a decimal result probably is; this CALCULATES
// with fractions from the start. Numbers from the sheet enter as the decimal they are written
// with (0,1 is 1/10, not the nearest double), as the person typed them.

export interface Rat {
  /** Numerator, with the sign. */
  n: bigint;
  /** Denominator, always > 0; n/d in lowest terms. */
  d: bigint;
}

export class ExactError extends Error {}

const abs = (x: bigint) => (x < 0n ? -x : x);

export function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export function rat(n: bigint, d: bigint = 1n): Rat {
  if (d === 0n) throw new ExactError('División por cero');
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcd(n, d) || 1n;
  return { n: n / g, d: d / g };
}

export const ZERO = rat(0n), ONE = rat(1n);
export const isZero = (a: Rat) => a.n === 0n;
export const isInteger = (a: Rat) => a.d === 1n;

export const add = (a: Rat, b: Rat) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Rat, b: Rat) => rat(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Rat, b: Rat) => rat(a.n * b.n, a.d * b.d);
export const neg = (a: Rat): Rat => ({ n: -a.n, d: a.d });
export function div(a: Rat, b: Rat): Rat {
  if (b.n === 0n) throw new ExactError('División por cero');
  return rat(a.n * b.d, a.d * b.n);
}
export const cmp = (a: Rat, b: Rat) => {
  const x = a.n * b.d - b.n * a.d;
  return x < 0n ? -1 : x > 0n ? 1 : 0;
};

/** Numbers past this many digits stop being useful on a sheet (and take long to print). */
export const MAX_DIGITS = 20_000;
const tooBig = (x: bigint) => abs(x).toString(2).length > MAX_DIGITS * 3.33;

/** a^k for a whole k (negative too); an exponent that isn't whole has no exact answer here. */
export function pow(a: Rat, k: Rat): Rat {
  if (!isInteger(k)) throw new ExactError('Una potencia exacta necesita un exponente entero (la raíz no es racional en general)');
  let e = k.n;
  if (e < 0n) {
    a = div(ONE, a);
    e = -e;
  }
  if (e > 100_000n) throw new ExactError('Exponente demasiado grande para calcularlo exacto');
  let n = 1n, d = 1n, bn = a.n, bd = a.d;
  while (e > 0n) {
    if (e & 1n) {
      n *= bn;
      d *= bd;
    }
    e >>= 1n;
    if (e) {
      bn *= bn;
      bd *= bd;
    }
    if (tooBig(n) || tooBig(d)) throw new ExactError(`El resultado pasa de ${MAX_DIGITS.toLocaleString('es')} cifras`);
  }
  return rat(n, d);
}

/** A decimal as written ("0,1", "-2.5e-3", "1/3", "12"), exactly. */
export function parseRat(text: string): Rat | null {
  const t = text.trim().replace(/\s/g, '');
  const frac = /^([+-]?\d+)\/(\d+)$/.exec(t);
  if (frac) return frac[2] === '0' ? null : rat(BigInt(frac[1]), BigInt(frac[2]));
  // A repeating decimal as DECIMAL.EXACTO writes it: 0,1(6) = 1/6.
  const rep = /^([+-]?)(\d+)[.,](\d*)\((\d+)\)$/.exec(t);
  if (rep) {
    const [, sign, int, head, cycle] = rep;
    const n = BigInt(int + head + cycle) - BigInt(int + head);
    const d = (10n ** BigInt(cycle.length) - 1n) * 10n ** BigInt(head.length);
    return rat(sign === '-' ? -n : n, d);
  }
  const m = /^([+-]?)(\d*)(?:[.,](\d*))?(?:[eE]([+-]?\d+))?$/.exec(t);
  if (!m || (!m[2] && !m[3])) return null;
  const [, sign, int = '', fracPart = '', exp = '0'] = m;
  let n = BigInt((int || '0') + fracPart);
  let d = 10n ** BigInt(fracPart.length);
  const e = Number(exp);
  if (Math.abs(e) > 10_000) return null;
  if (e > 0) n *= 10n ** BigInt(e);
  else if (e < 0) d *= 10n ** BigInt(-e);
  return rat(sign === '-' ? -n : n, d);
}

/**
 * A double from the sheet, as the shortest decimal that gives it back (what was typed: 0.1 is
 * 1/10). A result of a decimal calculation (1/3 as 0,333…) comes in as that decimal, exactly.
 */
export function fromNumber(x: number): Rat {
  if (!Number.isFinite(x)) throw new ExactError('El número no es finito');
  return parseRat(String(x))!;
}

/** Back to a double (the nearest one), for the rest of the sheet. */
export function toNumber(a: Rat): number {
  // Scale so both fit in a double's range without losing the leading digits.
  const shift = Math.max(0, abs(a.n).toString(2).length - 1000, a.d.toString(2).length - 1000);
  if (!shift) return Number(a.n) / Number(a.d);
  const s = BigInt(shift);
  return Number(a.n >> s) / Number(a.d >> s);
}

/** "-7/3", or "5" when whole. */
export const fracText = (a: Rat) => (a.d === 1n ? a.n.toString() : `${a.n}/${a.d}`);

/** "-2 1/3": the whole part and what is left. */
export function mixedText(a: Rat): string {
  if (a.d === 1n || abs(a.n) < a.d) return fracText(a);
  const q = abs(a.n) / a.d, r = abs(a.n) % a.d;
  return `${a.n < 0n ? '-' : ''}${q} ${r}/${a.d}`;
}

/**
 * The exact decimal, with the repeating part in parentheses: 1/6 → "0,1(6)", 1/8 → "0,125",
 * 22/7 → "3,(142857)". A period longer than `maxPeriod` digits is cut with "…".
 */
export function periodicText(a: Rat, comma = ',', maxPeriod = 60): string {
  const sign = a.n < 0n ? '-' : '';
  const n = abs(a.n), d = a.d;
  const int = n / d;
  let r = n % d;
  if (r === 0n) return sign + int.toString();
  const seen = new Map<bigint, number>();
  const digits: string[] = [];
  while (r !== 0n && !seen.has(r)) {
    if (digits.length > 2000 + maxPeriod) return `${sign}${int}${comma}${digits.slice(0, 40).join('')}…`;
    seen.set(r, digits.length);
    r *= 10n;
    digits.push((r / d).toString());
    r %= d;
  }
  if (r === 0n) return `${sign}${int}${comma}${digits.join('')}`;
  const at = seen.get(r)!;
  const period = digits.slice(at);
  const shown = period.length > maxPeriod ? `${period.slice(0, maxPeriod).join('')}…` : period.join('');
  return `${sign}${int}${comma}${digits.slice(0, at).join('')}(${shown})`;
}

/** The length of the repeating part of a/b (0 when the decimal ends). */
export function periodLength(a: Rat): number {
  let d = a.d;
  while (d % 2n === 0n) d /= 2n;
  while (d % 5n === 0n) d /= 5n;
  if (d === 1n) return 0;
  // The order of 10 modulo d.
  let k = 1, x = 10n % d;
  while (x !== 1n) {
    x = (x * 10n) % d;
    if (++k > 1_000_000) return -1;
  }
  return k;
}

/** n decimal digits, rounded half away from zero ("3,1415926536"). */
export function decimalText(a: Rat, digits: number, comma = ','): string {
  const scale = 10n ** BigInt(digits);
  const n = abs(a.n) * scale * 2n + a.d;
  const q = n / (2n * a.d);
  const s = q.toString().padStart(digits + 1, '0');
  const body = digits ? `${s.slice(0, -digits)}${comma}${s.slice(-digits)}` : s;
  return (a.n < 0n && q !== 0n ? '-' : '') + body;
}

// ---------------------------------------------------------------------------------------------
// Matrices of rationals: Gauss–Jordan without any rounding.

export type RMatrix = Rat[][];

/** Determinant by fraction-free elimination (Bareiss): whole numbers stay whole along the way. */
export function det(m: RMatrix): Rat {
  const n = m.length;
  if (!n || m.some((r) => r.length !== n)) throw new ExactError('La matriz tiene que ser cuadrada');
  // Bring to a common denominator so Bareiss runs on integers.
  let L = 1n;
  for (const row of m) for (const x of row) L = (L / gcd(L, x.d)) * x.d;
  const a = m.map((row) => row.map((x) => (x.n * L) / x.d));
  let sign = 1n, prev = 1n;
  for (let k = 0; k < n - 1; k++) {
    if (a[k][k] === 0n) {
      const p = a.findIndex((r, i) => i > k && r[k] !== 0n);
      if (p < 0) return ZERO;
      [a[k], a[p]] = [a[p], a[k]];
      sign = -sign;
    }
    for (let i = k + 1; i < n; i++)
      for (let j = k + 1; j < n; j++) a[i][j] = (a[i][j] * a[k][k] - a[i][k] * a[k][j]) / prev;
    prev = a[k][k];
  }
  return rat(sign * a[n - 1][n - 1], L ** BigInt(n));
}

/** Reduced row echelon form of [A | B]; returns the reduced matrix and the pivot columns. */
export function rref(m: RMatrix): { m: RMatrix; pivots: number[] } {
  const a = m.map((r) => r.slice());
  const rows = a.length, cols = a[0]?.length ?? 0;
  const pivots: number[] = [];
  let r = 0;
  for (let c = 0; c < cols && r < rows; c++) {
    const p = a.findIndex((row, i) => i >= r && !isZero(row[c]));
    if (p < 0) continue;
    [a[r], a[p]] = [a[p], a[r]];
    const inv = div(ONE, a[r][c]);
    a[r] = a[r].map((x) => mul(x, inv));
    for (let i = 0; i < rows; i++) {
      if (i === r || isZero(a[i][c])) continue;
      const f = a[i][c];
      a[i] = a[i].map((x, j) => sub(x, mul(f, a[r][j])));
    }
    pivots.push(c);
    r++;
  }
  return { m: a, pivots };
}

export function inverse(m: RMatrix): RMatrix {
  const n = m.length;
  if (!n || m.some((r) => r.length !== n)) throw new ExactError('La matriz tiene que ser cuadrada');
  const aug = m.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? ONE : ZERO))]);
  const { m: red, pivots } = rref(aug);
  if (pivots.length < n || pivots[n - 1] !== n - 1) throw new ExactError('La matriz es singular: no tiene inversa (su determinante es exactamente 0)');
  return red.map((row) => row.slice(n));
}

/** Solves A·x = b exactly; b may have several columns. */
export function solve(A: RMatrix, b: RMatrix): RMatrix {
  const n = A.length;
  if (!n || A.some((r) => r.length !== n)) throw new ExactError('A tiene que ser cuadrada');
  if (b.length !== n) throw new ExactError('b tiene que tener tantas filas como A');
  const k = b[0].length;
  const { m: red, pivots } = rref(A.map((row, i) => [...row, ...b[i]]));
  if (pivots.length < n || pivots[n - 1] !== n - 1) {
    const inconsistent = red.some((row) => row.slice(0, n).every(isZero) && row.slice(n).some((x) => !isZero(x)));
    throw new ExactError(inconsistent ? 'El sistema no tiene solución' : 'El sistema tiene infinitas soluciones');
  }
  return red.map((row) => row.slice(n, n + k));
}

export function matMul(A: RMatrix, B: RMatrix): RMatrix {
  if (A[0].length !== B.length) throw new ExactError('Las dimensiones no coinciden');
  return A.map((row) => B[0].map((_, j) => row.reduce((s, x, k) => add(s, mul(x, B[k][j])), ZERO)));
}

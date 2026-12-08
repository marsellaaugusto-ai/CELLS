// Riemann's ζ, Hurwitz's ζ(s, a), Euler's Γ and Dirichlet's L-functions, for complex s.
//
// ζ(s, a) is summed by Euler–Maclaurin: the first N terms one by one, the rest as an integral
// plus Bernoulli corrections. That formula is already the analytic continuation, so it holds for
// every s ≠ 1 (for Re s < 0 Riemann's ζ uses the functional equation, which keeps the digits).
// Γ is Lanczos's approximation (g = 7), with the reflection formula for Re z < ½.

import * as C from './complex';
import type { Complex } from './complex';

const re = (v: number): Complex => ({ re: v, im: 0 });
const PI = re(Math.PI);

/** x^(−s) for a real x > 0: e^(−s·ln x). */
const realPowNeg = (x: number, s: Complex): Complex => {
  const l = Math.log(x);
  return C.polar(Math.exp(-s.re * l), -s.im * l);
};

/** B₂, B₄, …, B₂₄ divided by (2j)!. */
const BERNOULLI = [1 / 6, -1 / 30, 1 / 42, -1 / 30, 5 / 66, -691 / 2730, 7 / 6, -3617 / 510, 43867 / 798, -174611 / 330, 854513 / 138, -236364091 / 2730];
const B_OVER_FACT = BERNOULLI.map((b, j) => {
  let f = 1;
  for (let k = 2; k <= 2 * (j + 1); k++) f *= k;
  return b / f;
});

/** Hurwitz's ζ(s, a) = Σ_{k≥0} (k + a)^(−s), for a > 0 and s ≠ 1. */
export function hurwitz(s: Complex, a: number): Complex {
  if (!(a > 0)) throw new RangeError('a tiene que ser positivo');
  if (s.re === 1 && s.im === 0) throw new RangeError('ζ tiene un polo en s = 1');
  const N = Math.max(12, Math.ceil(C.abs(s) + 10));
  let sum: Complex = re(0);
  for (let k = 0; k < N; k++) sum = C.add(sum, realPowNeg(k + a, s));
  const x = N + a;
  const xs = realPowNeg(x, s); // x^(−s)
  // ∫_N^∞ (t + a)^(−s) dt = x^(1−s)/(s − 1), and half the first term left out.
  sum = C.add(sum, C.div(C.mul(xs, re(x)), C.sub(s, re(1))));
  sum = C.add(sum, C.mul(xs, re(0.5)));
  // Σ B₂ⱼ/(2j)! · s(s+1)…(s+2j−2) · x^(−s−2j+1)
  let poch: Complex = s;
  let xp = C.mul(xs, re(1 / x));
  for (let j = 0; j < B_OVER_FACT.length; j++) {
    const term = C.mul(C.mul(poch, xp), re(B_OVER_FACT[j]));
    sum = C.add(sum, term);
    if (C.abs(term) < 1e-17 * C.abs(sum)) break;
    poch = C.mul(poch, C.mul(C.add(s, re(2 * j + 1)), C.add(s, re(2 * j + 2))));
    xp = C.mul(xp, re(1 / (x * x)));
  }
  return sum;
}

const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];

/** Euler's Γ(z) for complex z; its poles (0, −1, −2, …) are a RangeError. */
export function gamma(z: Complex): Complex {
  if (z.im === 0 && z.re <= 0 && Number.isInteger(z.re)) throw new RangeError('Γ tiene un polo en los enteros ≤ 0');
  if (z.re < 0.5) {
    // Γ(z)·Γ(1 − z) = π / sen(πz)
    return C.div(PI, C.mul(C.sin(C.mul(PI, z)), gamma(C.sub(re(1), z))));
  }
  const w = C.sub(z, re(1));
  let x: Complex = re(LANCZOS[0]);
  for (let i = 1; i < LANCZOS.length; i++) x = C.add(x, C.div(re(LANCZOS[i]), C.add(w, re(i))));
  const t = C.add(w, re(7.5));
  // √(2π) · t^(w + ½) · e^(−t) · x
  const lead = C.exp(C.sub(C.mul(C.add(w, re(0.5)), C.ln(t)), t));
  return C.mul(C.mul(re(Math.sqrt(2 * Math.PI)), lead), x);
}

/** Riemann's ζ(s), for every complex s ≠ 1. */
export function zeta(s: Complex): Complex {
  if (s.re >= 0) return hurwitz(s, 1);
  // The trivial zeros: ζ(−2), ζ(−4), … are exactly 0.
  if (s.im === 0 && s.re % 2 === 0) return re(0);
  // ζ(s) = 2^s · π^(s−1) · sen(πs/2) · Γ(1−s) · ζ(1−s)
  const one = C.sub(re(1), s);
  const f = C.mul(C.exp(C.mul(s, re(Math.LN2))), C.exp(C.mul(C.sub(s, re(1)), re(Math.log(Math.PI)))));
  return C.mul(C.mul(f, C.sin(C.mul(s, re(Math.PI / 2)))), C.mul(gamma(one), hurwitz(one, 1)));
}

/** The Kronecker symbol (d/n), for n ≥ 1: a real Dirichlet character in n. */
export function kronecker(d: number, n: number): number {
  if (n === 0) return Math.abs(d) === 1 ? 1 : 0;
  let result = 1;
  while (n % 2 === 0) {
    n /= 2;
    if (d % 2 === 0) return 0;
    const m = ((d % 8) + 8) % 8;
    if (m === 3 || m === 5) result = -result;
  }
  // The Jacobi symbol (d/n) for odd n.
  let a = ((d % n) + n) % n;
  while (a !== 0) {
    while (a % 2 === 0) {
      a /= 2;
      const r = n % 8;
      if (r === 3 || r === 5) result = -result;
    }
    [a, n] = [n, a];
    if (a % 4 === 3 && n % 4 === 3) result = -result;
    a %= n;
  }
  return n === 1 ? result : 0;
}

/** The values χ(1), χ(2), …, χ(q) of the character (d/·): its period is |d| (4|d| unless d ≡ 0, 1 mod 4). */
export function kroneckerCharacter(d: number): number[] {
  if (!Number.isInteger(d) || d === 0 || Math.abs(d) > 10000) throw new RangeError('d tiene que ser un entero distinto de 0');
  const m = ((d % 4) + 4) % 4;
  const q = m === 0 || m === 1 ? Math.abs(d) : 4 * Math.abs(d);
  return Array.from({ length: q }, (_, i) => kronecker(d, i + 1));
}

/** Dirichlet's L(s, χ) = Σ χ(n)/nˢ, for χ periodic: chi = [χ(1), …, χ(q)]. */
export function dirichletL(s: Complex, chi: number[]): Complex {
  const q = chi.length;
  if (!q) throw new RangeError('el carácter no tiene valores');
  const at = (s: Complex) => {
    let sum: Complex = re(0);
    chi.forEach((c, i) => {
      if (c) sum = C.add(sum, C.mul(re(c), hurwitz(s, (i + 1) / q)));
    });
    return C.mul(realPowNeg(q, s), sum);
  };
  if (s.re === 1 && s.im === 0) {
    // Only the principal character has a pole there; for the others the poles of each ζ(s, a/q)
    // cancel, and L(1, χ) is the average on both sides.
    if (Math.abs(chi.reduce((a, b) => a + b, 0)) > 1e-12) throw new RangeError('L tiene un polo en s = 1');
    const e = 1e-5;
    return C.mul(C.add(at(C.add(s, re(e))), at(C.sub(s, re(e)))), re(0.5));
  }
  return at(s);
}

/**
 * Hardy's Z(t) = e^(iθ(t))·ζ(½ + it): a real function with |Z(t)| = |ζ(½ + it)|, so each zero on
 * the critical line is a place where Z changes sign. e^(iθ) = Γ(¼ + it/2)/|Γ(¼ + it/2)| · π^(−it/2).
 */
export function hardyZ(t: number): number {
  const g = gamma({ re: 0.25, im: t / 2 });
  const rot = C.mul(C.div(g, re(C.abs(g))), C.polar(1, (-t / 2) * Math.log(Math.PI)));
  return C.mul(rot, zeta({ re: 0.5, im: t })).re;
}

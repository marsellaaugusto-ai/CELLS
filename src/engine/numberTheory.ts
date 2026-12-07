import FormulaParser from 'fast-formula-parser';

// Arithmetic and number theory for teaching: parity, primes, divisibility, factorization.
// Spanish names (ES.PRIMO, FACTORIZAR…) are in translate.ts. Every function works on integers;
// like Excel's ISEVEN, a decimal is truncated first (ES.PAR(4,7) is ES.PAR(4)).
// Also MINVERSE (the inverse of a matrix), which the engine lacks.

const { FormulaError } = FormulaParser;

interface Arg {
  value: unknown;
  omitted?: boolean;
}

/** Numbers above this lose integer precision in JavaScript (2^53). */
const MAX_SAFE = Number.MAX_SAFE_INTEGER;

function int(arg: Arg | undefined, { min = -MAX_SAFE } = {}): number {
  let v = arg?.value;
  if (Array.isArray(v)) v = (v as unknown[][])[0][0];
  if (v instanceof FormulaError) throw v;
  if (v === null || v === undefined || v === '') v = 0;
  const n = typeof v === 'boolean' ? Number(v) : Number(typeof v === 'string' ? v.replace(',', '.') : v);
  if (!Number.isFinite(n)) throw new FormulaError('#VALUE!');
  const t = Math.trunc(n);
  if (Math.abs(t) > MAX_SAFE || t < min) throw new FormulaError('#NUM!');
  return t;
}

/** (a·b) mod m without losing precision. */
const mulMod = (a: bigint, b: bigint, m: bigint) => (a * b) % m;

function powMod(base: bigint, exp: bigint, m: bigint): bigint {
  let result = 1n;
  base %= m;
  while (exp > 0n) {
    if (exp & 1n) result = mulMod(result, base, m);
    base = mulMod(base, base, m);
    exp >>= 1n;
  }
  return result;
}

/**
 * Whether n is prime. Trial division for small numbers; above that, Miller–Rabin with the
 * bases that make it exact for every number up to 2^64.
 */
export function isPrime(n: number): boolean {
  if (n < 2) return false;
  if (n < 4) return true;
  if (n % 2 === 0 || n % 3 === 0) return false;
  if (n < 1e6) {
    for (let d = 5; d * d <= n; d += 6) if (n % d === 0 || n % (d + 2) === 0) return false;
    return true;
  }
  const N = BigInt(n);
  let d = N - 1n, s = 0;
  while (d % 2n === 0n) (d /= 2n), s++;
  for (const a of [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n]) {
    let x = powMod(a, d, N);
    if (x === 1n || x === N - 1n) continue;
    let composite = true;
    for (let r = 1; r < s; r++) {
      x = mulMod(x, x, N);
      if (x === N - 1n) {
        composite = false;
        break;
      }
    }
    if (composite) return false;
  }
  return true;
}

/** Prime factors with their powers, smallest first: 360 → [[2,3],[3,2],[5,1]]. */
export function factorize(n: number): [number, number][] {
  if (n < 2) return [];
  const out: [number, number][] = [];
  /** Divides out p; true once what's left is 1 or prime (no need to search further). */
  const take = (p: number) => {
    let k = 0;
    while (n % p === 0) (n /= p), k++;
    if (k) out.push([p, k]);
    return n === 1 || (k > 0 && isPrime(n));
  };
  if (isPrime(n)) return [[n, 1]];
  let done = take(2) || take(3);
  for (let d = 5; !done && d * d <= n; d += 6) done = take(d) || take(d + 2);
  if (n > 1) out.push([n, 1]);
  return out;
}

/** Largest number the divisor functions will list or add up (they walk up to √n). */
const MAX_DIVISORS = 1e14;

function divisors(n: number): number[] {
  if (n > MAX_DIVISORS) throw new FormulaError('#NUM!');
  const small: number[] = [], large: number[] = [];
  for (let d = 1; d * d <= n; d++)
    if (n % d === 0) {
      small.push(d);
      if (d * d !== n) large.unshift(n / d);
    }
  return [...small, ...large];
}

const SUPERSCRIPT = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const sup = (k: number) => String(k).split('').map((c) => SUPERSCRIPT[Number(c)]).join('');

const gcd = (a: number, b: number): number => {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
};

function positive(arg: Arg | undefined) {
  const n = int(arg);
  if (n < 1) throw new FormulaError('#NUM!');
  return n;
}

/** Plain number grid from a range or array argument. */
function matrix(arg: Arg): number[][] {
  const v = arg.value;
  const rows = Array.isArray(v) ? (v as unknown[][]) : [[v]];
  return rows.map((row) =>
    row.map((x) => {
      if (x instanceof FormulaError) throw x;
      if (typeof x !== 'number') throw new FormulaError('#VALUE!');
      return x;
    }),
  );
}

/** Inverse of a square matrix by Gauss–Jordan elimination with partial pivoting. */
export function inverse(m: number[][]): number[][] {
  const n = m.length;
  if (!n || m.some((r) => r.length !== n)) throw new FormulaError('#VALUE!');
  const a = m.map((row, i) => [...row, ...row.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(a[r][c]) > Math.abs(a[p][c])) p = r;
    if (Math.abs(a[p][c]) < 1e-12) throw new FormulaError('#NUM!'); // singular
    [a[c], a[p]] = [a[p], a[c]];
    const pivot = a[c][c];
    for (let j = 0; j < 2 * n; j++) a[c][j] /= pivot;
    for (let r = 0; r < n; r++) {
      if (r === c || a[r][c] === 0) continue;
      const f = a[r][c];
      for (let j = 0; j < 2 * n; j++) a[r][j] -= f * a[c][j];
    }
  }
  return a.map((row) => row.slice(n));
}

export const NUMBER_THEORY_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  ISODD: (n) => Math.abs(int(n)) % 2 === 1,
  ISPRIME: (n) => isPrime(int(n)),
  ISDIVISIBLE: (n, d) => {
    const b = int(d);
    if (b === 0) throw new FormulaError('#DIV/0!');
    return int(n) % b === 0;
  },
  ISPERFECT: (n) => {
    const a = int(n);
    return a > 1 && divisors(a).reduce((s, d) => s + d, 0) === 2 * a;
  },
  /** The divisors as text: DIVISORES(12) → "1, 2, 3, 4, 6, 12". */
  DIVISORS: (n) => divisors(positive(n)).join(', '),
  DIVCOUNT: (n) => divisors(positive(n)).length,
  DIVSUM: (n) => divisors(positive(n)).reduce((s, d) => s + d, 0),
  /** Prime factorization as text: FACTORIZAR(360) → "2³ · 3² · 5". */
  FACTORIZE: (n) => {
    const a = positive(n);
    if (a === 1) return '1';
    return factorize(a).map(([p, k]) => (k > 1 ? `${p}${sup(k)}` : String(p))).join(' · ');
  },
  NEXTPRIME: (n) => {
    let a = Math.max(2, int(n) + 1);
    while (!isPrime(a)) a++;
    return a;
  },
  NTHPRIME: (n) => {
    const k = positive(n);
    if (k > 1e6) throw new FormulaError('#NUM!');
    let count = 0, a = 1;
    while (count < k) if (isPrime(++a)) count++;
    return a;
  },
  /** How many primes there are up to n (π(n)), with a sieve. */
  PRIMECOUNT: (n) => {
    const a = int(n);
    if (a > 1e7) throw new FormulaError('#NUM!');
    if (a < 2) return 0;
    const composite = new Uint8Array(a + 1);
    let count = 0;
    for (let i = 2; i <= a; i++) {
      if (composite[i]) continue;
      count++;
      for (let j = i * i; j <= a; j += i) composite[j] = 1;
    }
    return count;
  },
  /** Euler's totient φ(n): how many numbers up to n share no factor with n. */
  TOTIENT: (n) => factorize(positive(n)).reduce((phi, [p]) => (phi / p) * (p - 1), positive(n)),
  COPRIME: (a, b) => gcd(int(a), int(b)) === 1,
  FIBONACCI: (n) => {
    const k = int(n, { min: 0 });
    if (k > 78) throw new FormulaError('#NUM!'); // F(79) passes 2^53
    let [a, b] = [0, 1];
    for (let i = 0; i < k; i++) [a, b] = [b, a + b];
    return a;
  },
  /** (base ^ exponent) mod m, exact for big powers: POTENCIA.MOD(7; 128; 13). */
  MODPOW: (b, e, m) => {
    const mod = positive(m), exp = int(e, { min: 0 });
    return Number(powMod(BigInt(((int(b) % mod) + mod) % mod), BigInt(exp), BigInt(mod)));
  },
  DIGITSUM: (n) => String(Math.abs(int(n))).split('').reduce((s, c) => s + Number(c), 0),
  MINVERSE: (m) => inverse(matrix(m)),
};

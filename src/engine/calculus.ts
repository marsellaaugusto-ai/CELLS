// Derivatives and integrals of a real function, with what went wrong said in words.
//   • derivativeAt: central differences refined by Richardson's extrapolation (a Neville table,
//     the step halved each row), plus checks for the points where a derivative doesn't exist:
//     a hole, a jump, an asymptote, a corner (different slopes from each side) or a vertical
//     tangent.
//   • integrate: adaptive Gauss–Kronrod (7–15 points), the worst piece halved each time; if it
//     doesn't settle, double-exponential (tanh-sinh) quadrature, which copes with functions
//     that blow up at an end (1/√x). Infinite limits are mapped to a finite interval. A result
//     that keeps growing as the pieces shrink is reported as divergent.
// Every function takes a plain (x) => number, so it can be tested on its own.

export type Fn = (x: number) => number;

/** What a calculation gives: a value, or why there is none, and notes about how it went. */
export interface Outcome {
  value: number;
  /** Excel's error when there's no value: '#NUM!' (no derivative, divergent) or '#DIV/0!'. */
  error?: '#NUM!' | '#DIV/0!' | '#VALUE!';
  /** Estimated absolute error. */
  err?: number;
  notes: string[];
}

function fmt(x: number): string {
  if (!Number.isFinite(x)) return x > 0 ? '∞' : x < 0 ? '−∞' : 'indefinido';
  if (x !== 0 && (Math.abs(x) < 1e-4 || Math.abs(x) >= 1e9)) return x.toExponential(1).replace('.', ',').replace('e+', ' × 10^').replace('e-', ' × 10^-');
  return (+x.toPrecision(6)).toLocaleString('es-AR', { maximumFractionDigits: 6 });
}

/** Binomial coefficient, for the n-th central difference. */
function binom(n: number, k: number): number {
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/** n-th central difference quotient with step h: Σ (−1)ᵏ C(n,k) f(x + (n/2 − k)h) / hⁿ. */
function central(f: Fn, x: number, h: number, n: number): number {
  let s = 0;
  for (let k = 0; k <= n; k++) s += (k % 2 ? -1 : 1) * binom(n, k) * f(x + (n / 2 - k) * h);
  return s / h ** n;
}

/** n-th one-sided difference quotient: forward (side = 1) or backward (side = −1). */
function oneSided(f: Fn, x: number, h: number, n: number, side: 1 | -1): number {
  let s = 0;
  for (let k = 0; k <= n; k++) s += (k % 2 ? -1 : 1) * binom(n, k) * f(x + side * (n - k) * h);
  return (side === 1 ? 1 : (-1) ** n) * s / h ** n;
}

/**
 * Richardson's extrapolation of a difference quotient D(h) whose error is a series in h^p,
 * h^2p…: the step is halved each row and the table stops at the row that changed least.
 */
function richardson(D: (h: number) => number, h0: number, p: number, rows = 8): { value: number; err: number } {
  const T: number[][] = [];
  let best = { value: NaN, err: Infinity };
  for (let i = 0; i < rows; i++) {
    const h = h0 / 2 ** i;
    T[i] = [D(h)];
    for (let j = 1; j <= i; j++) {
      const q = 2 ** (p * j);
      T[i][j] = T[i][j - 1] + (T[i][j - 1] - T[i - 1][j - 1]) / (q - 1);
    }
    if (i > 0) {
      const err = Math.max(Math.abs(T[i][i] - T[i - 1][i - 1]), Math.abs(T[i][i] - T[i][i - 1]));
      if (Number.isFinite(T[i][i]) && err < best.err) best = { value: T[i][i], err };
      // Once rounding takes over the table only gets worse.
      else if (i > 2 && err > 4 * best.err) break;
    }
  }
  return best;
}

/**
 * A one-sided derivative where the error isn't a series in h (x√x at 0 goes like √h): Aitken's
 * Δ² on steps 10 times smaller each, checked against steps 100 times smaller. Null when it grows without limit.
 */
function oneSidedLimit(f: Fn, x: number, n: number, side: 1 | -1): { value: number; err: number } | null {
  const s = Math.max(1, Math.abs(x));
  const D = (e: number) => oneSided(f, x, 10 ** -e * s, n, side);
  const aitken = (a: number, b: number, c: number) => {
    const den = c - 2 * b + a;
    return Math.abs(den) < 1e-300 ? c : c - (c - b) ** 2 / den;
  };
  const d = [2, 3, 4, 5, 6].map(D);
  if (!d.every(Number.isFinite)) return null;
  if (Math.abs(d[4]) > 1e3 * Math.max(1, Math.abs(d[0])) || (Math.abs(d[4]) > 3 * Math.abs(d[2]) && Math.abs(d[2]) > 3 * Math.abs(d[0]))) return null;
  const value = aitken(d[2], d[3], d[4]);
  const err = Math.abs(value - aitken(d[0], d[2], d[4]));
  return Number.isFinite(value) ? { value, err } : null;
}

/** How the function behaves around x: its value and its limits from the left and from the right. */
function around(f: Fn, x: number) {
  const s = Math.max(1, Math.abs(x));
  const steps = [1e-3, 1e-5, 1e-7, 1e-9].map((h) => h * s);
  return {
    at: f(x),
    left: steps.map((h) => f(x - h)),
    right: steps.map((h) => f(x + h)),
  };
}

/**
 * The n-th derivative (1 to 4) of f at x, with notes. No value (#NUM!) where it doesn't exist:
 * a hole or an asymptote at x, a jump, a corner or a vertical tangent.
 */
export function derivativeAt(f: Fn, x: number, n = 1): Outcome {
  const notes: string[] = [];
  if (!Number.isFinite(x)) return { value: NaN, error: '#VALUE!', notes: ['El punto tiene que ser un número.'] };
  if (!Number.isInteger(n) || n < 1 || n > 4) return { value: NaN, error: '#NUM!', notes: ['El orden va de 1 a 4. Para órdenes más altos usá DERIVADA, que deriva la fórmula.'] };
  const a = around(f, x);
  const big = (v: number) => !Number.isFinite(v) || Math.abs(v) > 1e12;
  const grows = (vs: number[]) => vs.every((v, i) => i === 0 || Math.abs(v) >= Math.abs(vs[i - 1]) * 3) && Math.abs(vs[vs.length - 1]) > 1e6;
  if (!Number.isFinite(a.at)) {
    if (grows(a.left) || grows(a.right) || big(a.left[3]) || big(a.right[3])) {
      return { value: NaN, error: '#DIV/0!', notes: [`x = ${fmt(x)} es una asíntota: f crece sin límite cerca de ese punto, así que no tiene derivada ahí.`] };
    }
    return { value: NaN, error: '#NUM!', notes: [`f no está definida en x = ${fmt(x)}${Number.isFinite(a.left[3]) && Number.isFinite(a.right[3]) ? ` (hay un hueco: los dos lados se acercan a ${fmt((a.left[3] + a.right[3]) / 2)})` : ''}, así que no tiene derivada ahí.`] };
  }
  if (grows(a.left) || grows(a.right)) {
    return { value: NaN, error: '#DIV/0!', notes: [`x = ${fmt(x)} es una asíntota: f crece sin límite cerca de ese punto, así que no tiene derivada ahí.`] };
  }
  // A jump: the gap between both sides doesn't close as the step shrinks.
  const gaps = a.left.map((l, i) => Math.abs(a.right[i] - l));
  const scale = Math.max(1e-9, Math.abs(a.at), Math.abs(a.left[0]), Math.abs(a.right[0]));
  if (gaps.every(Number.isFinite) && gaps[3] > 1e-6 * scale && gaps[3] > gaps[0] * 0.3) {
    return { value: NaN, error: '#NUM!', notes: [`f salta en x = ${fmt(x)} (de ${fmt(a.left[3])} a ${fmt(a.right[3])}): no es continua ahí, así que no es derivable.`] };
  }
  const sideMissing = (vs: number[]) => vs.some((v) => !Number.isFinite(v));
  if (sideMissing(a.left) || sideMissing(a.right)) {
    // Only one side exists (√x at 0): a one-sided derivative.
    const side: 1 | -1 = sideMissing(a.left) ? 1 : -1;
    if (sideMissing(side === 1 ? a.right : a.left)) return { value: NaN, error: '#NUM!', notes: [`f no está definida alrededor de x = ${fmt(x)}.`] };
    const r = oneSidedLimit(f, x, n, side);
    if (!r) {
      return { value: NaN, error: '#NUM!', notes: [`f solo existe ${side === 1 ? 'a la derecha' : 'a la izquierda'} de x = ${fmt(x)} y ahí la pendiente crece sin límite (tangente vertical).`] };
    }
    notes.push(`f solo existe ${side === 1 ? 'a la derecha' : 'a la izquierda'} de x = ${fmt(x)}: es la derivada por ese lado.`);
    return { value: Math.abs(r.value) < 1e-9 ? 0 : r.value, err: r.err, notes };
  }
  // A corner or a vertical tangent: compare the slopes from each side.
  if (n === 1) {
    const h0 = 1e-2 * Math.max(1, Math.abs(x));
    const L = richardson((h) => oneSided(f, x, h, 1, -1), h0, 1);
    const R = richardson((h) => oneSided(f, x, h, 1, 1), h0, 1);
    const steep = (side: 1 | -1) => {
      const s = [1e-4, 1e-6, 1e-8].map((h) => Math.abs((f(x + side * h * Math.max(1, Math.abs(x))) - a.at) / (h * Math.max(1, Math.abs(x)))));
      return s[1] > 20 * s[0] && s[2] > 20 * s[1];
    };
    if (steep(1) || steep(-1)) {
      return { value: NaN, error: '#NUM!', notes: [`La tangente en x = ${fmt(x)} es vertical: la pendiente crece sin límite, así que no es derivable ahí.`] };
    }
    if (Number.isFinite(L.value) && Number.isFinite(R.value) && Math.abs(L.value - R.value) > 1e-4 * (1 + Math.abs(L.value) + Math.abs(R.value))) {
      return { value: NaN, error: '#NUM!', notes: [`f tiene un pico en x = ${fmt(x)}: la pendiente por izquierda es ${fmt(L.value)} y por derecha ${fmt(R.value)}, así que no es derivable ahí.`] };
    }
  }
  // The usual case: central differences (error in h², h⁴…) extrapolated.
  const h0 = (n === 1 ? 0.1 : 0.2 * n) * Math.max(1, Math.abs(x));
  const r = richardson((h) => central(f, x, h, n), h0, 2, 10);
  if (!Number.isFinite(r.value)) return { value: NaN, error: '#NUM!', notes: [`No se pudo calcular la derivada en x = ${fmt(x)}: f no tiene valor en algún punto muy cerca.`] };
  const rel = r.err / Math.max(1e-300, Math.abs(r.value));
  if (r.err > 1e-6 && rel > 1e-5) notes.push(`La estimación no se estabilizó del todo (error ≈ ${fmt(r.err)}): f cambia muy rápido cerca de x = ${fmt(x)}.`);
  return { value: Math.abs(r.value) < 1e-11 * (1 + Math.abs(a.at)) ? 0 : r.value, err: r.err, notes };
}

// ── Integrals ────────────────────────────────────────────────────────────────

// Gauss–Kronrod 7–15 nodes and weights on [−1, 1].
const XGK = [0.991455371120812639206854697526329, 0.949107912342758524526189684047851, 0.864864423359769072789712788640926, 0.741531185599394439863864773280788, 0.586087235467691130294144845693013, 0.405845151377397166906606412076961, 0.207784955007898467600689403773245, 0];
const WGK = [0.022935322010529224963732008058970, 0.063092092629978553290700663189204, 0.104790010322250183839876322541518, 0.140653259715525918745189590510238, 0.169004726639267902826583426598550, 0.190350578064785409913256402421014, 0.204432940075298892414161999234649, 0.209482141084727828012999174891714];
const WG = [0.129484966168869693270611432679082, 0.279705391489276667901467771423780, 0.381830050505118944950369775488975, 0.417959183673469387755102040816327];

interface Piece {
  a: number;
  b: number;
  value: number;
  err: number;
  bad: boolean;
}

function gk15(f: Fn, a: number, b: number): Piece {
  const c = (a + b) / 2, h = (b - a) / 2;
  const fc = f(c);
  let k = WGK[7] * fc, g = WG[3] * fc, bad = !Number.isFinite(fc);
  for (let j = 0; j < 7; j++) {
    const dx = h * XGK[j];
    const f1 = f(c - dx), f2 = f(c + dx);
    if (!Number.isFinite(f1) || !Number.isFinite(f2)) bad = true;
    k += WGK[j] * (f1 + f2);
    if (j % 2 === 1) g += WG[(j - 1) / 2] * (f1 + f2);
  }
  return { a, b, value: k * h, err: Math.abs((k - g) * h), bad };
}

/** Maps an interval with infinite ends to (−1, 1) or (0, 1), so the rules see a finite one. */
function finite(f: Fn, a: number, b: number): { g: Fn; a: number; b: number; back: (t: number) => number } {
  if (Number.isFinite(a) && Number.isFinite(b)) return { g: f, a, b, back: (t) => t };
  if (!Number.isFinite(a) && !Number.isFinite(b)) {
    // x = t / (1 − t²)
    const x = (t: number) => t / (1 - t * t);
    return { g: (t) => { const v = f(x(t)) * (1 + t * t) / (1 - t * t) ** 2; return Number.isFinite(v) ? v : Math.abs(t) >= 1 ? 0 : v; }, a: -1, b: 1, back: x };
  }
  // [a, ∞): x = a + t / (1 − t); (−∞, b]: x = b − t / (1 − t).
  const s = Number.isFinite(a) ? 1 : -1, o = Number.isFinite(a) ? a : b;
  const x = (t: number) => o + s * t / (1 - t);
  return { g: (t) => { const v = f(x(t)) / (1 - t) ** 2; return Number.isFinite(v) ? v : t >= 1 ? 0 : v; }, a: 0, b: 1, back: x };
}

function adaptiveGK(f: Fn, a: number, b: number, tol: number, maxPieces = 2000) {
  const pieces: Piece[] = [gk15(f, a, b)];
  const history: number[] = [];
  for (;;) {
    let value = 0, err = 0, worst = 0;
    for (let i = 0; i < pieces.length; i++) {
      value += pieces[i].value;
      err += pieces[i].err;
      if (pieces[i].err > pieces[worst].err) worst = i;
    }
    history.push(value);
    if (err <= Math.max(tol, tol * Math.abs(value)) || pieces.length >= maxPieces || !Number.isFinite(value)) {
      return { value, err, pieces, history, converged: err <= Math.max(tol, tol * Math.abs(value)) && Number.isFinite(value) };
    }
    const p = pieces[worst];
    const m = (p.a + p.b) / 2;
    if (m <= p.a || m >= p.b) return { value, err, pieces, history, converged: false };
    pieces.splice(worst, 1, gk15(f, p.a, m), gk15(f, m, p.b));
  }
}

/** Double-exponential (tanh-sinh) quadrature on [a, b]: the nodes crowd at the ends. */
function tanhSinh(f: Fn, a: number, b: number, tol: number) {
  const c = (a + b) / 2, h0 = (b - a) / 2;
  const levels: number[] = [];
  let sum: number, h = 1, prev = NaN;
  const term = (t: number) => {
    const u = (Math.PI / 2) * Math.sinh(t);
    const ch = Math.cosh(u);
    const w = (Math.PI / 2) * Math.cosh(t) / (ch * ch);
    // Distance to each end (1 − tanh u), computed without losing digits next to them.
    const d = 1 / (Math.exp(u) * ch);
    const left = a + h0 * d, right = b - h0 * d;
    if (w < 1e-300 || left <= a || right >= b) return null;
    let s = 0;
    const fl = f(left), fr = f(right);
    if (Number.isFinite(fl)) s += fl;
    if (Number.isFinite(fr)) s += fr;
    return w * s;
  };
  sum = (Math.PI / 2) * f(c);
  if (!Number.isFinite(sum)) sum = 0;
  // The terms must die out towards the ends; if they don't, the result depends on where the
  // sum is cut: the integral diverges at an end.
  let tail = 0;
  for (let t = h; t < 6.5; t += h) {
    const v = term(t);
    if (v === null) continue;
    sum += v;
    tail = Math.abs(v);
  }
  if (tail > 1e-6 * Math.max(1e-12, Math.abs(sum))) return { value: sum * h0, err: Infinity, levels: [], converged: false, tailHeavy: true };
  for (let level = 0; level < 12; level++) {
    const value = sum * h * h0;
    levels.push(value);
    if (level > 2 && Math.abs(value - prev) <= Math.max(tol, tol * Math.abs(value))) return { value, err: Math.abs(value - prev), levels, converged: true, tailHeavy: false };
    prev = value;
    h /= 2;
    for (let t = h; t < 6.5; t += 2 * h) sum += term(t) ?? 0;
  }
  return { value: levels[levels.length - 1], err: Math.abs(levels[levels.length - 1] - levels[levels.length - 2]), levels, converged: false, tailHeavy: false };
}

/** Keeps growing: the last differences don't shrink. */
function growing(seq: number[]): boolean {
  if (seq.length < 5) return false;
  const d = seq.slice(-5).map((v, i, s) => (i ? Math.abs(v - s[i - 1]) : 0)).slice(1);
  return d.every((x) => x > 1e-9) && d[3] > 0.5 * d[0];
}

/** A trouble spot as people would name it: an end of the interval, 0, or rounded. */
function snap(x: number, a: number, b: number): number {
  const span = Number.isFinite(b - a) ? b - a : Math.max(1, Math.abs(x));
  for (const end of [a, b, 0]) if (Number.isFinite(end) && Math.abs(x - end) < 1e-6 * span) return end;
  return +x.toPrecision(4);
}

/** ∫ₐᵇ f(x) dx; a and b may be ±Infinity. Notes say how it went; divergent is #NUM!. */
export function integrate(f: Fn, a: number, b: number, tol = 1e-10): Outcome {
  if (Number.isNaN(a) || Number.isNaN(b)) return { value: NaN, error: '#VALUE!', notes: ['Los límites tienen que ser números (o "inf" / "-inf").'] };
  if (a === b) return { value: 0, err: 0, notes: [] };
  if (a > b) {
    const r = integrate(f, b, a, tol);
    return { ...r, value: -r.value };
  }
  const notes: string[] = [];
  const m = finite(f, a, b);
  const gk = adaptiveGK(m.g, m.a, m.b, tol);
  if (gk.converged) return { value: gk.value, err: gk.err, notes };
  // Where the trouble is: the smallest piece.
  const smallest = gk.pieces.reduce((p, q) => (q.b - q.a < p.b - p.a ? q : p));
  const where = snap(m.back((smallest.a + smallest.b) / 2), a, b);
  const ts = tanhSinh(m.g, m.a, m.b, tol);
  if (ts.converged && Number.isFinite(ts.value)) {
    return { value: ts.value, err: ts.err, notes: [`f se dispara cerca de x = ${fmt(where)}; la integral igual converge (calculada con tanh-sinh).`] };
  }
  const infinite = !Number.isFinite(a) || !Number.isFinite(b);
  if (!Number.isFinite(gk.value) || ts.tailHeavy || (growing(gk.history) && growing(ts.levels))) {
    // A tail that decays too slowly may still converge when it oscillates (sen(x)/x): say what is known.
    const note = infinite && Math.abs(where) > 1e6
      ? 'No se pudo integrar hasta el infinito: f no decae lo bastante rápido. Si f no oscila, la integral diverge; si oscila (como sen(x)/x), puede converger igual: probá con un límite finito grande.'
      : `La integral diverge: f crece sin límite cerca de x = ${fmt(where)}.`;
    return { value: NaN, error: '#NUM!', notes: [note] };
  }
  const best = ts.err < gk.err && Number.isFinite(ts.value) ? ts : gk;
  notes.push(`La integral no convergió del todo (error ≈ ${fmt(best.err)}); el problema está cerca de x = ${fmt(where)}${smallest.bad ? ', donde f no tiene valor' : ''}.`);
  return { value: best.value, err: best.err, notes };
}

/** Reads a limit: a number, or "inf", "+inf", "-inf", "∞", "infinito". */
export function limitOf(v: unknown): number {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return NaN;
  const s = v.trim().toLowerCase().replace(/\s/g, '');
  if (/^\+?(inf|infinito|∞|infinity)$/.test(s)) return Infinity;
  if (/^[-−](inf|infinito|∞|infinity)$/.test(s)) return -Infinity;
  const n = Number(s.replace(',', '.'));
  return s === '' ? NaN : n;
}

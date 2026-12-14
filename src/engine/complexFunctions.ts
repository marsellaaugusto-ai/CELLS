import FormulaParser from 'fast-formula-parser';
import * as C from './complex';
import { dirichletL, gamma, hardyZ, kroneckerCharacter, zeta } from './zeta';
import { energyH, psiH, radialH, validQuantum } from './hydrogen';

// The sheet's complex-number functions (Excel's IM family, in Spanish IM.*), on top of
// complex.ts, plus CCR and the ones the Argand plane needs: roots, polar form, from polar.
// Results are written like Excel ("3+2i"); a result with no imaginary part is a number.
// Spanish names are in translate.ts.

const { FormulaError } = FormulaParser;

interface Arg {
  value: unknown;
  omitted?: boolean;
}

/** One complex argument: "3+2i", a number, or a single cell holding one. */
function z(arg: Arg | undefined): C.Complex {
  if (!arg || arg.omitted) throw new FormulaError('#VALUE!');
  let v = arg.value;
  if (Array.isArray(v)) {
    if (v.length !== 1 || (v[0] as unknown[]).length !== 1) throw new FormulaError('#VALUE!');
    v = (v[0] as unknown[])[0];
  }
  if (v instanceof FormulaError) throw v;
  if (v === null || v === undefined || v === '') return { re: 0, im: 0 };
  const c = C.parseComplex(v);
  if (!c) throw new FormulaError('#NUM!');
  return c;
}

/** Every complex in the arguments (ranges included; empty cells are skipped). */
function all(args: Arg[]): C.Complex[] {
  const out: C.Complex[] = [];
  for (const a of args) {
    const items = Array.isArray(a.value) ? (a.value as unknown[][]).flat() : [a.value];
    for (const v of items) {
      if (v instanceof FormulaError) throw v;
      if (v === null || v === undefined || v === '') continue;
      const c = C.parseComplex(v);
      if (!c) throw new FormulaError('#NUM!');
      out.push(c);
    }
  }
  return out;
}

function real(arg: Arg | undefined, fallback?: number): number {
  if (!arg || arg.omitted) {
    if (fallback === undefined) throw new FormulaError('#VALUE!');
    return fallback;
  }
  const v = Array.isArray(arg.value) ? (arg.value as unknown[][])[0]?.[0] : arg.value;
  if (v instanceof FormulaError) throw v;
  const n = typeof v === 'string' ? Number(v.replace(',', '.')) : Number(v);
  if (!Number.isFinite(n)) throw new FormulaError('#VALUE!');
  return n;
}

/** Runs the math: a division by 0 or ln 0 is #NUM!, as in Excel. */
function out(f: () => C.Complex): number | string {
  try {
    const r = f();
    if (!Number.isFinite(r.re) || !Number.isFinite(r.im)) throw new FormulaError('#NUM!');
    return C.complexValue(r);
  } catch (e) {
    if (e instanceof RangeError) throw new FormulaError('#NUM!');
    throw e;
  }
}

/** A number, or #NUM! when the quantum numbers don't go together. */
const quantum = (v: number) => {
  if (!Number.isFinite(v)) throw new FormulaError('#NUM!');
  return v;
};

export const COMPLEX_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  /** COMPLEJO(a; b; ["j"]) → a+bi */
  COMPLEX: (a, b, suffix) => {
    const s = suffix && !suffix.omitted ? String(suffix.value) : 'i';
    if (s !== 'i' && s !== 'j') throw new FormulaError('#VALUE!');
    return C.complexValue({ re: real(a), im: real(b, 0) }, s);
  },
  IMREAL: (a) => C.tidyComplex(z(a)).re,
  IMAGINARY: (a) => C.tidyComplex(z(a)).im,
  IMABS: (a) => C.abs(z(a)),
  IMARGUMENT: (a) => {
    const c = z(a);
    if (c.re === 0 && c.im === 0) throw new FormulaError('#DIV/0!');
    return C.arg(c);
  },
  IMCONJUGATE: (a) => out(() => C.conj(z(a))),
  IMSUM: (...args) => out(() => all(args).reduce(C.add, { re: 0, im: 0 })),
  IMSUB: (a, b) => out(() => C.sub(z(a), z(b))),
  IMPRODUCT: (...args) => out(() => all(args).reduce(C.mul, { re: 1, im: 0 })),
  IMDIV: (a, b) => out(() => C.div(z(a), z(b))),
  IMPOWER: (a, n) => out(() => C.pow(z(a), real(n))),
  IMSQRT: (a) => out(() => C.roots(z(a), 2)[0]),
  IMEXP: (a) => out(() => C.exp(z(a))),
  IMLN: (a) => out(() => C.ln(z(a))),
  IMSIN: (a) => out(() => C.sin(z(a))),
  IMCOS: (a) => out(() => C.cos(z(a))),
  /** CCR(a+bi) = a + b: the real joint coefficient (a + (bi)/i). */
  CCR: (a) => {
    const c = C.tidyComplex(z(a));
    return c.re + c.im;
  },
  /** The n n-th roots of z in a column (they spill): the vertices of a regular n-gon. */
  IMROOTS: (a, n) => {
    const k = real(n);
    if (!Number.isInteger(k) || k < 1 || k > 1000) throw new FormulaError('#NUM!');
    return C.roots(z(a), k).map((r) => [C.complexValue(r)]);
  },
  /** "r∠θ°": the polar form in degrees. */
  IMPOLAR: (a) => C.polarText(z(a)),
  /** COMPLEJO.POLAR(r; θ; [VERDADERO = θ en grados]) → a+bi */
  IMFROMPOLAR: (r, t, degrees) => {
    const deg = !!degrees && !degrees.omitted && !!degrees.value;
    return out(() => C.polar(real(r), (real(t) * (deg ? Math.PI : 1)) / (deg ? 180 : 1)));
  },
  /** Γ(z) for complex z (GAMMA is the real one). */
  IMGAMMA: (a) => pole(() => gamma(z(a))),
  /** Hardy's Z(t): real, with |Z(t)| = |ζ(½ + it)|; it changes sign at each zero of the critical line. */
  ZHARDY: (t) => hardyZ(real(t)),
  // The hydrogen atom (hydrogen.ts), in Bohr radii: wrong quantum numbers are #NUM!.
  HRADIAL: (n, l, r) => quantum(radialH(real(n), real(l), real(r))),
  HPSI: (n, l, m, x, y, zz) => {
    if (!validQuantum(real(n), real(l), real(m))) throw new FormulaError('#NUM!');
    return psiH(real(n), real(l), real(m), real(x), real(y), real(zz));
  },
  HENERGY: (n) => quantum(energyH(real(n))),
  /** Riemann's ζ(s) for any complex s ≠ 1 (zeta.ts). */
  ZETA: (s) => pole(() => zeta(z(s))),
  /**
   * L.DIRICHLET(s; χ): Σ χ(n)/nˢ. χ is a number d, the character (d/n) (−4 gives χ₄: 1, 0, −1, 0),
   * or a range with its values χ(1), …, χ(q), repeated with period q.
   */
  LDIRICHLET: (s, chi) => {
    if (!chi || chi.omitted) throw new FormulaError('#VALUE!');
    let values: number[];
    if (Array.isArray(chi.value) && (chi.value as unknown[][]).flat().length > 1) {
      values = (chi.value as unknown[][]).flat().map((v) => {
        if (v instanceof FormulaError) throw v;
        const n = v === null || v === undefined || v === '' ? 0 : Number(v);
        if (!Number.isFinite(n)) throw new FormulaError('#VALUE!');
        return n;
      });
    } else {
      const d = real(chi);
      try {
        values = kroneckerCharacter(d);
      } catch {
        throw new FormulaError('#NUM!');
      }
    }
    return pole(() => dirichletL(z(s), values));
  },
};

/** Like out(), but a pole (ζ at 1, Γ at 0, −1, …) is #DIV/0!. */
function pole(f: () => C.Complex): number | string {
  return out(() => {
    try {
      return f();
    } catch (e) {
      if (e instanceof RangeError) throw new FormulaError('#DIV/0!');
      throw e;
    }
  });
}

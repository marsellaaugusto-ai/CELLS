import FormulaParser from 'fast-formula-parser';
import { compile, ExprError, parse } from '../canvas/expr';
import { derivativeAt, integrate, limitOf, type Outcome } from './calculus';
import { derivativeText } from './symbolic';
import { calcNote, cellNumber } from './calcContext';

// The sheet's calculus functions. The function is written as text, the way it's written on
// paper or on a canvas ("x^2 sen(x)", "e^(-t²)", "A1·x"), so it can be derived with symbols too:
//   =DERIVAR("x^3"; 2)            → 12     (numbers: Richardson; DERIVAR(f; x₀; [orden]; [variable]))
//   =DERIVADA("x^2 sen(x)")       → "2x·sen(x) + x²·cos(x)"  (DERIVADA(f; [orden]; [variable]))
//   =INTEGRAR("e^(-x^2)"; "-inf"; "inf") → 1,7725  (INTEGRAR(f; a; b; [variable]))
//   =EVALUAR("x^2 + 1"; 3)        → 10     (EVALUAR(f; x; [variable]))
// What went wrong (a corner, a jump, an asymptote, a divergent integral) is left as a note on
// the cell; with no value the cell shows #NUM! or #DIV/0!. Spanish names are in translate.ts.

const { FormulaError } = FormulaParser;

interface Arg {
  value: unknown;
  omitted?: boolean;
}

function single(arg: Arg | undefined): unknown {
  if (!arg || arg.omitted) return undefined;
  let v = arg.value;
  if (Array.isArray(v)) v = (v[0] as unknown[] | undefined)?.[0];
  if (v instanceof FormulaError) throw v;
  return v;
}

function text(arg: Arg | undefined): string {
  const v = single(arg);
  if (typeof v === 'number') return String(v);
  if (typeof v !== 'string' || !v.trim()) {
    calcNote('Escribí la función entre comillas: =DERIVAR("x^2 sen(x)"; 1).');
    throw new FormulaError('#VALUE!');
  }
  return v;
}

function number(arg: Arg | undefined, fallback?: number): number {
  const v = single(arg);
  if (v === undefined || v === null || v === '') {
    if (fallback === undefined) throw new FormulaError('#VALUE!');
    return fallback;
  }
  const n = typeof v === 'string' ? limitOf(v) : Number(v);
  if (Number.isNaN(n)) {
    calcNote(`«${String(v)}» no es un número.`);
    throw new FormulaError('#VALUE!');
  }
  return n;
}

/** A name where a number goes, then a number: the variable came first (EVALUAR(f; "x"; 3)). */
const nameFirst = (a: Arg | undefined, b: Arg | undefined) => {
  const x = single(a), y = single(b);
  return typeof x === 'string' && /^[a-zA-Zα-ω]\w*$/.test(x.trim()) && Number.isNaN(limitOf(x)) && y !== undefined && y !== '';
};

/** The variable: the one given, or the first of x, t, y, z the expression reads. */
function variable(src: string, arg: Arg | undefined): string {
  const given = single(arg);
  if (typeof given === 'string' && given.trim()) return given.trim().toLowerCase();
  for (const v of ['x', 't', 'y', 'z']) {
    try {
      parse(src, [v]);
      return v;
    } catch {
      // not this one
    }
  }
  return 'x';
}

/** The expression as a function of one variable; a mistake in it is #VALUE! with a note. */
function fn(src: string, v: string): (x: number) => number {
  try {
    const f = compile(src, [v], cellNumber);
    return (x) => f({ [v]: x });
  } catch (e) {
    calcNote(e instanceof ExprError ? e.message : 'No se pudo leer la función.');
    throw new FormulaError('#VALUE!');
  }
}

/** A result: its notes on the cell, its error if it has no value. */
function result(r: Outcome): number {
  for (const n of r.notes) calcNote(n);
  if (r.error) throw new FormulaError(r.error);
  return r.value;
}

export const CALC_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  NDERIV: (f, x0, order, v) => {
    const src = text(f);
    const name = variable(src, v);
    return result(derivativeAt(fn(src, name), number(x0), number(order, 1)));
  },
  DERIVATIVE: (f, order, v) => {
    if (nameFirst(order, v)) [order, v] = [v, order];
    const src = text(f);
    const n = number(order, 1);
    if (!Number.isInteger(n) || n < 0 || n > 20) {
      calcNote('El orden va de 0 a 20.');
      throw new FormulaError('#NUM!');
    }
    try {
      return derivativeText(src, variable(src, v), n);
    } catch (e) {
      calcNote(e instanceof ExprError ? e.message : 'No se pudo derivar la función.');
      throw new FormulaError('#VALUE!');
    }
  },
  INTEGRATE: (f, a, b, v) => {
    const src = text(f);
    const name = variable(src, v);
    return result(integrate(fn(src, name), number(a), number(b)));
  },
  EVALEXPR: (f, x, v) => {
    if (nameFirst(x, v)) [x, v] = [v, x];
    const src = text(f);
    const y = fn(src, variable(src, v))(number(x));
    if (!Number.isFinite(y)) {
      calcNote(`La función no tiene valor en ${number(x)}.`);
      throw new FormulaError(Number.isNaN(y) ? '#NUM!' : '#DIV/0!');
    }
    return y;
  },
};

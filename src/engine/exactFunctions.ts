import FormulaParser from 'fast-formula-parser';
import { calcNote } from './calcContext';
import { given, number, type Arg } from './fnArgs';
import { MAX_SPILL_CELLS } from './spill';
import { evalExact } from '../exact/expr';
import {
  ExactError, ONE, ZERO, add, decimalText, det, fracText, fromNumber, inverse, matMul, mixedText, mul, parseRat, periodLength,
  periodicText, pow, rat, solve, toNumber, type RMatrix, type Rat,
} from '../exact/rational';

// Exact calculation in the sheet: fractions with as many digits as they need (src/exact/).
// A result is a fraction written as text ("1/3", "-7/2") or a whole number; a whole number that
// fits in a double comes back as a number, so the rest of the sheet can use it. These functions
// read each other's text back exactly, so a chain of them never rounds. Spanish names:
//   =EXACTO("1/3 + 1/6"; ["x"; A1]…)     an expression in fractions            → "1/2"
//   =SUMA.EXACTA(rango…)  =PRODUCTO.EXACTO(rango…)
//   =DECIMAL.EXACTO(x; [cifras])          "0,1(6)", or that many digits, rounded
//   =FRACCION.MIXTA(x)                    "2 1/3"
//   =PERIODO(x)                           how many digits repeat
//   =EXACTO.VALOR(x)                      back to a decimal number
//   =POTENCIA.EXACTA(b; e)  =FACT.EXACTO(n)  =COMBINAT.EXACTO(n; k)
//   =MINVERSA.EXACTA(A)  =MDETERM.EXACTO(A)  =MMULT.EXACTO(A; B)  =RESOLVER.EXACTO(A; b)

const { FormulaError } = FormulaParser;

const fail = (note: string, code = '#VALUE!'): never => {
  calcNote(note);
  throw new FormulaError(code);
};

/** Runs an exact calculation; its errors become the sheet's, with the reason as a note. */
function guarded<T>(f: () => T): T {
  try {
    return f();
  } catch (e) {
    if (e instanceof ExactError) return fail(e.message, /cero/.test(e.message) ? '#DIV/0!' : /singular|solución|infinitas/.test(e.message) ? '#NUM!' : '#VALUE!');
    throw e;
  }
}

/** One value of the sheet, exactly: a number as written, or the text of a fraction. */
function toRat(x: unknown, where = ''): Rat {
  if (x instanceof FormulaError) throw x;
  if (typeof x === 'number') return fromNumber(x);
  if (typeof x === 'boolean') return x ? ONE : ZERO;
  if (typeof x === 'string') {
    // "2 1/3" (mixed) is 2 + 1/3.
    const mixed = /^\s*(-?)(\d+)\s+(\d+)\/(\d+)\s*$/.exec(x);
    if (mixed) {
      const v = add(rat(BigInt(mixed[2])), rat(BigInt(mixed[3]), BigInt(mixed[4])));
      return mixed[1] ? rat(-v.n, v.d) : v;
    }
    const r = parseRat(x);
    if (r) return r;
    return fail(`«${x}»${where} no es un número ni una fracción.`);
  }
  return fail(`Hay una celda vacía${where}.`);
}

const first = (a: Arg | undefined) => (Array.isArray(a?.value) ? (a!.value as unknown[][])[0]?.[0] : a?.value);
const one = (a: Arg | undefined) => {
  if (!given(a)) fail('Falta el número.');
  return toRat(first(a));
};

/** Every value of the arguments (blank cells skipped, as SUMA does). */
function ratsIn(args: Arg[]): Rat[] {
  const out: Rat[] = [];
  for (const a of args) {
    if (!a || a.omitted) continue;
    for (const x of Array.isArray(a.value) ? (a.value as unknown[][]).flat() : [a.value])
      if (x !== null && x !== undefined && x !== '') out.push(toRat(x));
  }
  return out;
}

function matrix(a: Arg | undefined, name: string): RMatrix {
  if (!a) fail(`Falta la matriz ${name}.`);
  const rows = Array.isArray(a!.value) ? (a!.value as unknown[][]) : [[a!.value]];
  return rows.map((row, i) => row.map((x, j) => toRat(x, ` en ${name} (fila ${i + 1}, columna ${j + 1})`)));
}

/** Back to the sheet: a whole number that fits in a double is a number; anything else, text. */
export function out(x: Rat): number | string {
  if (x.d === 1n && x.n <= BigInt(Number.MAX_SAFE_INTEGER) && x.n >= -BigInt(Number.MAX_SAFE_INTEGER)) return Number(x.n);
  return fracText(x);
}
const outMatrix = (m: RMatrix) => {
  if (m.length * (m[0]?.length ?? 0) > MAX_SPILL_CELLS) fail('El resultado es demasiado grande para la hoja.', '#NUM!');
  return m.map((row) => row.map(out));
};

function whole(a: Arg | undefined, what: string, max: number): bigint {
  const r = one(a);
  if (r.d !== 1n || r.n < 0n) fail(`${what} tiene que ser un entero mayor o igual que 0.`, '#NUM!');
  if (r.n > BigInt(max)) fail(`${what} es demasiado grande para calcularlo exacto (hasta ${max.toLocaleString('es')}).`, '#NUM!');
  return r.n;
}

export const EXACT_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  EXACTCALC: (expr, ...pairs) =>
    guarded(() => {
      if (!given(expr)) fail('Falta la expresión, por ejemplo EXACTO("1/3 + 1/6").');
      const src = String(first(expr));
      const vars = new Map<string, Rat>();
      for (let i = 0; i < pairs.length; i += 2) {
        if (!given(pairs[i])) continue;
        if (!given(pairs[i + 1])) fail(`Falta el valor de «${String(first(pairs[i]))}».`);
        vars.set(String(first(pairs[i])).trim().toLowerCase(), toRat(first(pairs[i + 1])));
      }
      // A plain number (EXACTO(A1)) is that number as a fraction.
      const direct = typeof first(expr) === 'number' ? fromNumber(first(expr) as number) : typeof first(expr) === 'boolean' ? toRat(first(expr)) : null;
      return out(direct ?? evalExact(src, vars));
    }),
  EXACTSUM: (...args) => guarded(() => out(ratsIn(args).reduce(add, ZERO))),
  EXACTPRODUCT: (...args) => guarded(() => out(ratsIn(args).reduce(mul, ONE))),
  EXACTDECIMAL: (x, digits) =>
    guarded(() => {
      const r = one(x);
      if (!given(digits)) return periodicText(r);
      const d = Math.floor(number(digits, 10));
      if (!(d >= 0 && d <= 5000)) fail('Las cifras van de 0 a 5000.', '#NUM!');
      return decimalText(r, d);
    }),
  MIXEDFRACTION: (x) => guarded(() => mixedText(one(x))),
  DECIMALPERIOD: (x) =>
    guarded(() => {
      const k = periodLength(one(x));
      return k < 0 ? fail('El período es de más de un millón de cifras.', '#NUM!') : k;
    }),
  EXACTVALUE: (x) => guarded(() => toNumber(one(x))),
  EXACTPOWER: (b, e) => guarded(() => out(pow(one(b), one(e)))),
  EXACTFACT: (n) =>
    guarded(() => {
      const k = whole(n, 'n', 5000);
      let f = 1n;
      for (let i = 2n; i <= k; i++) f *= i;
      return out(rat(f));
    }),
  EXACTCOMBIN: (n, k) =>
    guarded(() => {
      const N = whole(n, 'n', 100_000), K = whole(k, 'k', 100_000);
      if (K > N) return 0;
      const m = K < N - K ? K : N - K;
      let c = 1n;
      for (let i = 1n; i <= m; i++) c = (c * (N - m + i)) / i;
      return out(rat(c));
    }),
  EXACTMINVERSE: (a) => guarded(() => outMatrix(inverse(matrix(a, 'A')))),
  EXACTMDETERM: (a) => guarded(() => out(det(matrix(a, 'A')))),
  EXACTMMULT: (a, b) => guarded(() => outMatrix(matMul(matrix(a, 'A'), matrix(b, 'B')))),
  EXACTSOLVE: (a, b) => guarded(() => outMatrix(solve(matrix(a, 'A'), matrix(b, 'b')))),
};

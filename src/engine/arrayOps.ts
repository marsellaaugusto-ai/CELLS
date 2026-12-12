// @ts-expect-error: the engine's operators module has no types.
import operators from 'fast-formula-parser/formulas/operators';
import { maxOf } from '../model/extremes';

// Operators on matrices, element by element, as in Excel 365: =A1:B2*10, =A1:B2+D1:E2,
// =(A1:A5>0)*B1:B5. The engine only takes the first value of a matrix; here each operator
// runs on every pair of elements instead. A single value, a row or a column is stretched to the
// other matrix's size; where the sizes don't match, the extra cells are #N/A (Excel's rule).

type Op = (v1: unknown, infix: string, v2: unknown, isArray1: boolean, isArray2: boolean) => unknown;

/** Element (i, j) of a value seen as a matrix, stretched like Excel stretches it. */
function element(v: unknown, isArray: boolean, i: number, j: number): unknown {
  if (!isArray) return v;
  const m = v as unknown[][];
  const row = m.length === 1 ? m[0] : m[i];
  if (!row) return undefined;
  return row.length === 1 ? row[0] : row[j];
}

const sizeOf = (v: unknown, isArray: boolean) => (isArray ? { rows: (v as unknown[][]).length, cols: maxOf((v as unknown[][]).map((r) => r.length)) } : { rows: 1, cols: 1 });

function elementWise(op: Op, NAError: () => unknown): Op {
  return (v1, infix, v2) => {
    // The engine flags a range reference (A1:B2) as a single value, so look at the value itself.
    const isArray1 = Array.isArray(v1);
    const isArray2 = Array.isArray(v2);
    if (!isArray1 && !isArray2) return op(v1, infix, v2, false, false);
    const a = sizeOf(v1, isArray1);
    const b = sizeOf(v2, isArray2);
    const rows = Math.max(a.rows, b.rows);
    const cols = Math.max(a.cols, b.cols);
    const out: unknown[][] = [];
    for (let i = 0; i < rows; i++) {
      const row: unknown[] = [];
      for (let j = 0; j < cols; j++) {
        const x = element(v1, isArray1, i, j);
        const y = element(v2, isArray2, i, j);
        const outside = (isArray1 && x === undefined) || (isArray2 && y === undefined);
        row.push(outside ? NAError() : op(x, infix, y, false, false));
      }
      out.push(row);
    }
    return out;
  };
}

/** Teaches the engine to run operators on matrices. Safe to call more than once. */
const coll = new Intl.Collator('es', { sensitivity: 'accent' });

/**
 * Comparisons as Excel makes them: an empty cell is "" next to a text, FALSO next to a logical
 * and 0 next to a number (the engine took it as 0 always, so =A1="" was false for an empty A1),
 * and texts are compared without minding capitals ("si" = "SI").
 */
export function excelCompare(op: Op): Op {
  return (v1, infix, v2, isArray1, isArray2) => {
    if (isArray1 || isArray2) return op(v1, infix, v2, isArray1, isArray2);
    const blank = (x: unknown, other: unknown) => (x != null ? x : typeof other === 'string' ? '' : typeof other === 'boolean' ? false : 0);
    const a = blank(v1, v2), b = blank(v2, v1);
    if (typeof a === 'string' && typeof b === 'string') {
      const c = coll.compare(a, b);
      switch (infix) {
        case '=': return c === 0;
        case '<>': return c !== 0;
        case '<': return c < 0;
        case '>': return c > 0;
        case '<=': return c <= 0;
        case '>=': return c >= 0;
      }
    }
    return op(a, infix, b, false, false);
  };
}

export function enableArrayOperators(FormulaError: new (code: string) => unknown) {
  const { Infix } = operators;
  if (Infix.__cellsArrays) return;
  const na = () => new FormulaError('#N/A');
  Infix.mathOp = elementWise(Infix.mathOp, na);
  Infix.compareOp = elementWise(excelCompare(Infix.compareOp), na);
  Infix.concatOp = elementWise(Infix.concatOp, na);
  Infix.__cellsArrays = true;
}

/**
 * When a formula may return a matrix, the engine turns a reference to a cell holding an error
 * (=M17, with M17 = #CIRC!) into #VALUE!. Keep the cell's own error, as Excel does.
 */
export function keepReferencedErrors(Parser: { prototype: Record<string, unknown> }, FormulaError: new (code: string) => unknown) {
  const proto = Parser.prototype as { checkFormulaResult: (r: unknown, a?: boolean) => unknown; retrieveRef: (r: unknown) => unknown; __cellsRefErrors?: boolean };
  if (proto.__cellsRefErrors) return;
  const check = proto.checkFormulaResult;
  proto.checkFormulaResult = function (this: typeof proto, result: unknown, allowReturnArray = false) {
    if (allowReturnArray && result && typeof result === 'object' && (result as { ref?: unknown }).ref) {
      const value = this.retrieveRef(result);
      if (value instanceof FormulaError) return value;
    }
    return check.call(this, result, allowReturnArray);
  };
  proto.__cellsRefErrors = true;
}

/** Where the criteria go in each function that takes them (0 = the first argument). */
const CRITERIA: Record<string, (i: number) => boolean> = {
  SUMIF: (i) => i === 1,
  COUNTIF: (i) => i === 1,
  AVERAGEIF: (i) => i === 1,
  COUNTIFS: (i) => i % 2 === 1,
  SUMIFS: (i) => i > 0 && i % 2 === 0,
  AVERAGEIFS: (i) => i > 0 && i % 2 === 0,
};

/**
 * Criteria taken from an empty cell (=SUMAR.SI(C:C; A9; E:E) with A9 empty) count as 0, as in
 * Excel, instead of failing the whole formula.
 */
type EngineParser = {
  functions: Record<string, (...args: unknown[]) => unknown>;
  funsNeedContext: string[];
  funsNeedContextAndNoDataRetrieve: string[];
};

export function blankCriteriaAsZero(parser: EngineParser) {
  for (const [name, isCriteria] of Object.entries(CRITERIA)) {
    const f = parser.functions[name];
    if (!f) continue;
    if (parser.funsNeedContext.includes(name) || parser.funsNeedContextAndNoDataRetrieve.includes(name)) {
      parser.functions[name] = (context: unknown, ...args: unknown[]) => {
        // These get references unread: read a criterion to see whether it is empty.
        const read = (a: unknown) => (context as { utils: { extractRefValue(a: unknown): { val: unknown } } }).utils.extractRefValue(a).val;
        return f(context, ...args.map((a, i) => (isCriteria(i) && a && typeof a === 'object' && read(a) == null ? 0 : a)));
      };
    } else {
      // These get each argument read: { value, isArray, … }.
      parser.functions[name] = (...args: unknown[]) =>
        f(...args.map((a, i) => (isCriteria(i) && a && typeof a === 'object' && (a as { value?: unknown }).value == null ? { ...a, value: 0 } : a)));
    }
  }
}

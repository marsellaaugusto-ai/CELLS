// motor-esquemas' node editor with Cells' formulas (its `calculoPropio`): the texts are read by the
// sheet's reader (SI, RESIDUO, IM.SUMA, other programs…) and each node is calculated by the same
// engine as a program, also inside a frame, round after round (up to 100 000 of them): that is why
// each text is read once and kept. The values change shape only here, one function each way. Pure.

import {
  arbolDeValor, armarLectura, casos, ErrorFormula, esFraccion, fila, n, op, simboloEnLectura, textoDeFraccion, txt, v,
  type CalculoDeAfuera, type Elemento, type ValorCalculo,
} from '../vendor/motor-esquemas';
import { complexValue, parseComplex } from '../engine/complex';
import { isError, type Value } from '../model/types';
import { prepareExact, Unsupported, wireToDecimal } from './exactFormula';
import { FormulaRunner, isMatrix, truthy, type Bindings, type Runnable } from './formula';
import type { EngineInput, EngineProgram } from './motorEditor';
import { casesText, cellsText, complexTyped, fractionOf, splitNamed } from './motorNames';
import { formulaNode } from './motorScene';
import { formulaVars, variableProblem } from './ports';
import { sampleValue } from './sample';
import type { PValue } from './types';

/** A value of the engine's editor as a program's: a list is a column, a fraction its text (as an exact frame writes it). */
export function toCells(v: ValorCalculo): PValue {
  if (Array.isArray(v)) return (v as (Elemento | Elemento[])[]).map((r) => (Array.isArray(r) ? r : [r]).map(oneToCells));
  return oneToCells(v);
}
function oneToCells(v: Elemento | boolean): Value {
  if (typeof v === 'number') return Number.isFinite(v) ? v : { error: '#N/A' };
  if (typeof v !== 'object') return v;
  return esFraccion(v) ? textoDeFraccion(v).replace('−', '-') : complexValue(v);
}

/**
 * A program's value for the engine's editor; null when it is an error, or a list with one (or with
 * an empty element). `exact`: it comes from a frame with fractions, whose texts are numbers.
 */
export function fromCells(v: PValue, exact = false): ValorCalculo | null {
  if (v === null) return null;
  if (isMatrix(v)) {
    if (!v.length) return null;
    const rows: Elemento[][] = [];
    for (const r of v) {
      const row: Elemento[] = [];
      for (const x of r) {
        const y = fromCells(x, exact) as Elemento | boolean | null;
        if (y === null) return null;
        // (inside a list the engine takes a truth value as a text)
        row.push(typeof y === 'boolean' ? (y ? 'VERDADERO' : 'FALSO') : y);
      }
      rows.push(row);
    }
    return rows.every((r) => r.length === 1) ? rows.map((r) => r[0]) : rows;
  }
  if (isError(v as Value)) return null;
  if (typeof v === 'string') {
    const f = exact ? fractionOf(v) : null;
    if (f) return f;
    const z = parseComplex(v);
    if (!z || z.im === 0) return v;
    // With fractions, a complex number stays as its text unless its parts are whole: nothing is rounded.
    return exact && !(Number.isSafeInteger(z.re) && Number.isSafeInteger(z.im) && !v.includes('/')) ? v : { re: z.re, im: z.im };
  }
  return v as number | boolean;
}

/** The ids of what is written in a frame, not in a node: its text is a formula alone. */
const IN_FRAME = /^(condición|inicial|lista):/;

type Calculate = (b: Bindings) => ValorCalculo | null;
/** What a text says, read once. */
interface Reading {
  name: string | null;
  formula: string;
  complex: { re: number; im: number } | null;
  parts: string[] | null;
  variables: string[];
  /** Its value when it is a datum. */
  value: ValorCalculo | null;
}

const NONE: ReadonlySet<string> = new Set();

/** Cells' reader and calculation for the engine's editor. */
export interface CellsCalc extends Required<CalculoDeAfuera> {
  /** The inputs with the value of their sample. */
  withSamples(p: EngineProgram): EngineProgram;
}

/** `exact` gives the ids calculated with fractions in the program being edited (`exactIds`). */
export function cellsCalc(functions: ConstructorParameters<typeof FormulaRunner>[0], exact: () => ReadonlySet<string> = () => NONE): CellsCalc {
  const runner = new FormulaRunner(functions);
  const varsOf = (formula: string): string[] => {
    const { vars, error } = formulaVars(formula);
    if (error) throw new ErrorFormula(error);
    return vars;
  };

  const readings = new Map<string, Reading>();
  const read = (text: string): Reading => {
    const hit = readings.get(text);
    if (hit) return hit;
    const { name, formula } = splitNamed(cellsText(text));
    const wrong = name && variableProblem(name);
    if (wrong) throw new ErrorFormula(wrong);
    const r: Reading = { name, formula, complex: complexTyped(formula), parts: casesText(formula), variables: [], value: null };
    if (r.parts) r.variables = r.parts.flatMap(varsOf);
    else if (!r.complex) {
      // A list or a matrix ({6;7;27}): the reader of formulas doesn't take braces, the calculation does.
      if (formula.includes('{')) r.value = fromCells(runner.prepare(formula, []).run(new Map()));
      if (r.value === null) {
        r.variables = varsOf(formula);
        // Without variables it is a datum: its value goes with it.
        if (!r.variables.length) r.value = fromCells(runner.prepare(formula, []).run(new Map()));
      }
    }
    readings.set(text, r);
    return r;
  };

  const leer: CellsCalc['leer'] = (text, colors, map) => {
    const { name, formula, complex: z, parts, variables, value } = read(text);
    const symbol = (s: string) => simboloEnLectura(s, colors, map);
    const write = (f: string) => formulaNode(f, symbol) ?? txt(f);
    // A complex number written as such: the sheet's reader takes it only between quotes.
    if (z) return armarLectura({ nombre: name, derecha: fila(...(z.re ? [n(z.re), op(z.im < 0 ? '−' : '+')] : z.im < 0 ? [op('−')] : []), ...(Math.abs(z.im) === 1 ? [] : [n(Math.abs(z.im))]), v('i')), variables: [], valor: z }, colors, map);
    if (parts) {
      const rows: [ReturnType<typeof fila>, ReturnType<typeof fila>][] = [];
      for (let i = 0; i + 1 < parts.length; i += 2) rows.push([fila(write(parts[i])), fila(txt('si'), write(parts[i + 1]))]);
      return armarLectura({ nombre: name, derecha: casos(...rows, [fila(write(parts[parts.length - 1])), fila(txt('si no'))]), variables }, colors, map);
    }
    if (Array.isArray(value) && formula.includes('{')) return armarLectura({ nombre: name, derecha: arbolDeValor(value), variables, valor: value }, colors, map);
    // With fractions somewhere, 1/3 isn't a datum but a formula: only its frame knows if it is a fraction.
    const rounded = exact().size > 0 && typeof value === 'number' && !Number.isInteger(value) && !/^[-\d.,]+$/.test(formula);
    return armarLectura({ nombre: name, derecha: write(formula), variables, ...(value !== null && !rounded ? { valor: value } : {}) }, colors, map);
  };

  /** One formula ready to calculate, with fractions if asked (and if it can: else with decimals, as Cells does). */
  const ready = (formula: string, fractions: boolean): Runnable => {
    const z = complexTyped(formula);
    if (z) return { run: () => complexValue(z) };
    const decimal = runner.prepare(formula, formula.includes('{') ? (formulaVars(formula).error ? [] : formulaVars(formula).vars) : varsOf(formula));
    if (!fractions) return decimal;
    try {
      const e = prepareExact(formula);
      return { run: (b) => { try { return e.run(b); } catch (x) { if (!(x instanceof Unsupported)) throw x; return decimal.run(new Map([...b].map(([k, y]) => [k, wireToDecimal(y)]))); } } };
    } catch (x) {
      if (!(x instanceof Unsupported)) throw x;
      return { run: (b) => decimal.run(new Map([...b].map(([k, y]) => [k, wireToDecimal(y)]))) };
    }
  };
  const build = (text: string, alone: boolean, fractions: boolean): Calculate => {
    const typed = cellsText(text);
    const formula = alone ? typed.trim() : splitNamed(typed).formula;
    const parts = casesText(formula);
    if (!parts) {
      const f = ready(formula, fractions);
      return (b) => fromCells(f.run(b), fractions);
    }
    const fs = parts.map((x) => ready(x, fractions));
    return (b) => {
      for (let i = 0; i + 1 < fs.length; i += 2) {
        const c = fs[i + 1].run(b);
        if (!isMatrix(c) && isError(c)) return null;
        if (truthy(c)) return fromCells(fs[i].run(b), fractions);
      }
      return fromCells(fs[fs.length - 1].run(b), fractions);
    };
  };

  // Each text prepared once: the engine asks for the same ones every round.
  const prepared = new Map<string, Calculate>();
  const calcular: CellsCalc['calcular'] = (node, values) => {
    const alone = IN_FRAME.test(node.id), fractions = exact().has(node.id);
    const key = `${alone ? 1 : 0}${fractions ? 1 : 0}${node.texto}`;
    let f = prepared.get(key);
    if (!f) {
      try {
        f = build(node.texto, alone, fractions);
      } catch {
        f = () => null; // it can't be read: the reader has said why
      }
      prepared.set(key, f);
    }
    const b: Bindings = new Map();
    for (const k in values) b.set(k.toLowerCase(), toCells(values[k]));
    try {
      return f(b);
    } catch {
      return null;
    }
  };

  return {
    leer, calcular,
    withSamples: (p) => ({
      ...p,
      entradas: p.entradas.map((e): EngineInput => {
        const prueba = e.sample === undefined ? e.prueba : fromCells(sampleValue(e.sample, runner)) ?? undefined;
        return { ...e, prueba, first: prueba };
      }),
    }),
  };
}

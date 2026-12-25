// motor-esquemas' node editor with Cells' formulas (its `calculoPropio`): the texts are read by the
// sheet's reader (SI, RESIDUO, IM.SUMA, other programs…) and each node is calculated by the same
// engine as a program. The values change shape only here, at the edge: one function each way. Pure.

import {
  arbolDeValor, armarLectura, casos, ErrorFormula, fila, n, op, simboloEnLectura, txt, v,
  type CalculoDeAfuera, type ValorCalculo,
} from '../vendor/motor-esquemas';
import { complexValue, parseComplex } from '../engine/complex';
import { isError, type Value } from '../model/types';
import { FormulaRunner, isMatrix, truthy, type Bindings } from './formula';
import { complexTyped, splitNamed, type EngineProgram } from './motorEditor';
import { formulaNode } from './motorScene';
import { formulaVars, variableProblem } from './ports';
import { sampleValue } from './sample';
import type { PValue } from './types';

/** A value of the engine's editor as a program's: a list is a column. */
export function toCells(v: ValorCalculo): PValue {
  if (typeof v === 'number') return Number.isFinite(v) ? v : { error: '#N/A' };
  if (Array.isArray(v)) return Array.isArray(v[0]) ? (v as number[][]) : (v as number[]).map((x) => [x]);
  if (typeof v === 'object') return complexValue(v);
  return v;
}

/** A program's value for the engine's editor; null when it is an error or something it has no form for (a list with texts). */
export function fromCells(v: PValue): ValorCalculo | null {
  if (v === null) return null;
  if (isMatrix(v)) {
    if (!v.length || !v.every((r) => r.every((x) => typeof x === 'number'))) return null;
    const rows = v as number[][];
    return rows.every((r) => r.length === 1) ? rows.map((r) => r[0]) : rows;
  }
  if (isError(v as Value)) return null;
  if (typeof v === 'string') {
    const z = parseComplex(v);
    return z && z.im !== 0 ? { re: z.re, im: z.im } : v;
  }
  return v as number | boolean;
}

/** The parts of «tramos(v₁; c₁; …; si no)», at its own semicolons; null when it isn't one. */
function casesText(formula: string): string[] | null {
  const m = /^tramos\(([\s\S]*)\)$/.exec(formula.trim());
  if (!m) return null;
  const out = [''];
  let depth = 0, quoted = false;
  for (const ch of m[1]) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && '({['.includes(ch)) depth++;
    if (!quoted && ')}]'.includes(ch)) depth--;
    if (ch === ';' && !depth && !quoted) out.push('');
    else out[out.length - 1] += ch;
  }
  return out.map((s) => s.trim());
}

/** Cells' reader and calculation for the engine's editor. */
export function cellsCalc(functions: ConstructorParameters<typeof FormulaRunner>[0]): Required<CalculoDeAfuera> & { withSamples(p: EngineProgram): EngineProgram } {
  const runner = new FormulaRunner(functions);
  const varsOf = (formula: string): string[] => {
    const { vars, error } = formulaVars(formula);
    if (error) throw new ErrorFormula(error);
    return vars;
  };
  const run = (formula: string, b: Bindings) => runner.prepare(formula, varsOf(formula)).run(b);

  const leer: Required<CalculoDeAfuera>['leer'] = (text, colors, map) => {
    const { name, formula } = splitNamed(text);
    const wrong = name && variableProblem(name);
    if (wrong) throw new ErrorFormula(wrong);
    const symbol = (s: string) => simboloEnLectura(s, colors, map);
    const write = (f: string) => formulaNode(f, symbol) ?? txt(f);
    // A complex number written as such: the sheet's reader takes it only between quotes.
    const z = complexTyped(formula);
    if (z) return armarLectura({ nombre: name, derecha: fila(...(z.re ? [n(z.re), op(z.im < 0 ? '−' : '+')] : z.im < 0 ? [op('−')] : []), ...(Math.abs(z.im) === 1 ? [] : [n(Math.abs(z.im))]), v('i')), variables: [], valor: z }, colors, map);
    const parts = casesText(formula);
    if (parts) {
      const rows: [ReturnType<typeof fila>, ReturnType<typeof fila>][] = [];
      for (let i = 0; i + 1 < parts.length; i += 2) rows.push([fila(write(parts[i])), fila(txt('si'), write(parts[i + 1]))]);
      return armarLectura({ nombre: name, derecha: casos(...rows, [fila(write(parts[parts.length - 1])), fila(txt('si no'))]), variables: parts.flatMap(varsOf) }, colors, map);
    }
    // A list or a matrix ({6;7;27}): the reader of formulas doesn't take braces, the calculation does.
    if (formula.includes('{')) {
      const list = fromCells(runner.prepare(formula, []).run(new Map()));
      if (list !== null) return armarLectura({ nombre: name, derecha: Array.isArray(list) ? arbolDeValor(list) : txt(formula), variables: [], valor: list }, colors, map);
    }
    const variables = varsOf(formula);
    // Without variables it is a datum: its value goes with it.
    const value = variables.length ? null : fromCells(run(formula, new Map()));
    return armarLectura({ nombre: name, derecha: write(formula), variables, ...(value !== null ? { valor: value } : {}) }, colors, map);
  };

  const calcular: Required<CalculoDeAfuera>['calcular'] = (node, values) => {
    const b: Bindings = new Map(Object.entries(values).map(([k, v]) => [k.toLowerCase(), toCells(v)]));
    try {
      const parts = casesText(splitNamed(node.texto).formula);
      if (!parts) return fromCells(run(splitNamed(node.texto).formula, b));
      for (let i = 0; i + 1 < parts.length; i += 2) {
        const c = run(parts[i + 1], b);
        if (!isMatrix(c) && isError(c)) return null;
        if (truthy(c)) return fromCells(run(parts[i], b));
      }
      return fromCells(run(parts[parts.length - 1], b));
    } catch {
      return null;
    }
  };

  return {
    leer, calcular,
    /** The inputs with the value of their sample. */
    withSamples: (p) => ({ ...p, entradas: p.entradas.map((e) => ({ ...e, prueba: fromCells(sampleValue(e.sample, runner)) ?? undefined })) }),
  };
}

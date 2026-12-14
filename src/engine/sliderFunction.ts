import FormulaParser from 'fast-formula-parser';
import { modeFromWord } from '../model/sliderFormula';
import { calcNote } from './calcContext';

// =DESLIZADOR(valor; mín; máx; [paso]; [modo]; [segundos]) gives its value back: the range is for
// the handle drawn on the cell (model/sliderFormula.ts reads it), and the sheet just sees a number.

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

function number(arg: Arg | undefined, what: string, fallback?: number): number {
  const v = single(arg);
  if ((v === undefined || v === '') && fallback !== undefined) return fallback;
  const n = typeof v === 'boolean' ? Number(v) : typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v.replace(',', '.')) : NaN;
  if (!Number.isFinite(n)) {
    calcNote(`DESLIZADOR: ${what} tiene que ser un número.`);
    throw new FormulaError('#VALUE!');
  }
  return n;
}

export const SLIDER_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  SLIDER: (value, min, max, step, mode, seconds) => {
    const v = number(value, 'el valor');
    const lo = number(min, 'el mínimo'), hi = number(max, 'el máximo');
    if (!(lo < hi)) {
      calcNote('DESLIZADOR: el mínimo tiene que ser menor que el máximo.');
      throw new FormulaError('#NUM!');
    }
    if (number(step, 'el paso', 0) < 0) {
      calcNote('DESLIZADOR: el paso no puede ser negativo (0 deja cualquier valor).');
      throw new FormulaError('#NUM!');
    }
    const m = single(mode);
    if (m !== undefined && m !== '' && !modeFromWord(typeof m === 'number' ? m : String(m))) {
      calcNote('DESLIZADOR: el modo es «ida y vuelta», «repetir» o «una vez».');
      throw new FormulaError('#VALUE!');
    }
    if (number(seconds, 'los segundos', 10) <= 0) {
      calcNote('DESLIZADOR: los segundos de una pasada tienen que ser más que 0.');
      throw new FormulaError('#NUM!');
    }
    return v;
  },
};

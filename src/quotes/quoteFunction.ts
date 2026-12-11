// COTIZACION(tipo; [casa]; [lado]; [fecha]): a value brought from outside (the dollar, other
// currencies, inflation, country risk). The formula only reads what the book keeps; the app
// brings what's missing and the book recalculates (see useQuotes).
import { FormulaError, isErr, scalar, type Arg } from '../engine/args';
import { parseQuote, quoteKey } from './catalog';
import { readQuote } from './scope';

/** Shown while a value is on its way. */
export const LOADING = '#CARGANDO';

const text = (a: Arg | undefined): string | undefined => {
  if (!a || a.omitted) return undefined;
  const v = scalar(a);
  if (isErr(v)) throw v;
  if (v === null || v === undefined || v === '') return undefined;
  return String(v);
};

/** A date: an Excel serial (what =FECHA(…) or a typed date gives) or "2026-01-05". */
function serial(a: Arg | undefined): number | undefined {
  if (!a || a.omitted) return undefined;
  const v = scalar(a);
  if (isErr(v)) throw v;
  if (v === null || v === undefined || v === '') return undefined;
  if (typeof v === 'number') return v;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v).trim());
  if (!m) throw new FormulaError('#VALUE!');
  return (Date.UTC(+m[1], +m[2] - 1, +m[3]) - Date.UTC(1899, 11, 30)) / 86400000;
}

export const QUOTE_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  QUOTE: (tipo, casa, lado, fecha) => {
    const kind = text(tipo);
    if (!kind) throw new FormulaError('#VALUE!');
    const req = parseQuote(kind, text(casa), text(lado), serial(fecha));
    if (typeof req === 'string') throw new FormulaError('#VALUE!');
    const got = readQuote(quoteKey(req));
    if (!got) throw new FormulaError(LOADING);
    if (got.value === null) throw new FormulaError('#N/A');
    return got.value;
  },
};

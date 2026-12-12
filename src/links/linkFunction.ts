// ENLACE(libro; nombre): reads what the book keeps of another book (see useLinks, which brings it).
import { FormulaError, isErr, scalar, type Arg } from '../engine/args';
import { isError, type Value } from '../model/types';
import { LOADING } from '../quotes/quoteFunction';
import { readLink } from '../quotes/scope';
import { linkKey } from './catalog';

const text = (a: Arg | undefined): string => {
  if (!a || a.omitted) throw new FormulaError('#VALUE!');
  const v = scalar(a);
  if (isErr(v)) throw v;
  if (v === null || v === undefined || String(v).trim() === '') throw new FormulaError('#VALUE!');
  return String(v);
};

const toEngine = (v: Value) => (isError(v) ? new FormulaError(v.error) : v);

export const LINK_FUNCTIONS: Record<string, (...args: Arg[]) => unknown> = {
  BOOKLINK: (book, name) => {
    const got = readLink(linkKey(text(book), text(name)));
    if (!got) throw new FormulaError(LOADING);
    if (!got.rows.length) throw new FormulaError('#REF!');
    if (got.rows.length === 1 && got.rows[0].length === 1) {
      const v = got.rows[0][0];
      // An empty cell reads as 0, as a reference to it would.
      return v === null ? 0 : toEngine(v);
    }
    return got.rows.map((row) => row.map(toEngine));
  },
};

// How COTIZACION and ENLACE read the values kept in the book while a recalculation runs, and
// note which ones were asked for (and by which cells), so the app knows what to bring.
import type { QuoteValue } from './catalog';
import type { LinkValue } from '../links/catalog';

/** Value key → the cells ("sheetId!A1") asking for it. */
export type Asked = Map<string, Set<string>>;

interface Kept {
  quotes: Record<string, QuoteValue>;
  links: Record<string, LinkValue>;
}

let kept: Kept = { quotes: {}, links: {} };
let cell = '';
let asked = { quotes: new Map() as Asked, links: new Map() as Asked };

/** Runs a recalculation with the book's values; returns what it gives and what was asked for. */
export function withOutside<T>(values: { quotes?: Record<string, QuoteValue>; links?: Record<string, LinkValue> }, run: () => T): { result: T; quotes: Asked; links: Asked } {
  const before = { kept, cell, asked };
  kept = { quotes: values.quotes ?? {}, links: values.links ?? {} };
  asked = { quotes: new Map(), links: new Map() };
  try {
    const result = run();
    return { result, ...asked };
  } finally {
    ({ kept, cell, asked } = before);
  }
}

/** The cell being calculated ("sheetId!A1"). */
export const outsideCell = (id: string) => void (cell = id);

function note(map: Asked, key: string) {
  let cells = map.get(key);
  if (!cells) map.set(key, (cells = new Set()));
  if (cell) cells.add(cell);
}

/** A value from outside kept in the book, noting that this cell asked for it. */
export function readQuote(key: string): QuoteValue | undefined {
  note(asked.quotes, key);
  return kept.quotes[key];
}

/** A value of another book kept in this one, noting that this cell asked for it. */
export function readLink(key: string): LinkValue | undefined {
  note(asked.links, key);
  return kept.links[key];
}

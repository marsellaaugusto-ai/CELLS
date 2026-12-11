// How COTIZACION reads the values kept in the book while a recalculation runs, and notes which
// ones were asked for (and by which cells), so the app knows what to bring.
import type { QuoteValue } from './catalog';

let kept: Record<string, QuoteValue> = {};
let cell = '';
let asked = new Map<string, Set<string>>();

/** Runs a recalculation with the book's values; returns what it gives and what was asked for. */
export function withQuotes<T>(quotes: Record<string, QuoteValue> | undefined, run: () => T): { result: T; asked: Map<string, Set<string>> } {
  const before = { kept, cell, asked };
  kept = quotes ?? {};
  asked = new Map();
  try {
    return { result: run(), asked };
  } finally {
    ({ kept, cell } = before);
    asked = before.asked;
  }
}

/** The cell being calculated ("sheetId!A1"). */
export const quoteCell = (id: string) => void (cell = id);

/** A value kept in the book, noting that this cell asked for it. */
export function readQuote(key: string): QuoteValue | undefined {
  let cells = asked.get(key);
  if (!cells) asked.set(key, (cells = new Set()));
  if (cell) cells.add(cell);
  return kept[key];
}

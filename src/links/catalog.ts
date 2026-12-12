// ENLACE(libro; nombre): a value (or a block) of another of your books. The book is found by
// its name among the books of this store (this browser, the cloud or the shared page); `nombre`
// is a name defined in it ("dolar_blue"), a cell or a range ("B2", "'Hoja 1'!B2:C5").
import type { Value } from '../model/types';

export interface LinkValue {
  /** What the other book shows there, row by row (one cell: [[v]]). Empty when never brought. */
  rows: Value[][];
  /** The other book's name, as it is written there. */
  book: string;
  bookId?: string;
  /** When the other book was last saved (ISO). */
  at?: string;
  /** When Cells read it (ISO). */
  fetched: string;
  /** Kept as it is: not read again. */
  frozen?: boolean;
  /** Why the last reading failed (the rows kept, if any, are from before). */
  error?: string;
}

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

export const linkKey = (book: string, name: string) => `${norm(book)}|${norm(name)}`;

export function splitLinkKey(key: string): { book: string; name: string } {
  const i = key.indexOf('|');
  return { book: key.slice(0, i), name: key.slice(i + 1) };
}

/** «Dólar» › dolar_blue */
export function linkLabel(key: string, v?: LinkValue): string {
  const { book, name } = splitLinkKey(key);
  return `«${v?.book ?? book}» › ${name}`;
}

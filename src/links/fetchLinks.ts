// Brings what ENLACE asks for: each other book is found by name in the store, loaded,
// calculated (with today's COTIZACION values, so the chain web → «Dólar» → this book stays
// fresh even when «Dólar» isn't open anywhere) and read.
import { Book, fromBase64 } from '../collab/book';
import { evaluateWorkbook } from '../engine/evaluate';
import type { Workbook, WorkbookSummary } from '../model/types';
import { requestOf, type QuoteValue } from '../quotes/catalog';
import { DEFAULT_EVERY_MIN, dueKeys } from '../quotes/plan';
import { fetchQuotes } from '../quotes/providers';
import type { Store } from '../storage/store';
import { splitLinkKey, type LinkValue } from './catalog';
import { readNames } from './read';

type Load = Store['load'];
type BringQuotes = (keys: string[]) => Promise<Record<string, QuoteValue>>;

const norm = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase();

/** The book a name means: the most recently saved one with that name. */
export function findBook(books: WorkbookSummary[], name: string): WorkbookSummary | undefined {
  return books.filter((b) => norm(b.name) === norm(name)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
}

export async function snapshotOf(load: Load, id: string): Promise<Workbook | null> {
  const stored = await load(id);
  if (!stored) return null;
  if (!stored.state) return stored.wb;
  const book = new Book(fromBase64(stored.state));
  const wb = book.snapshot;
  book.destroy();
  return wb;
}

/** Calculates a book with its COTIZACION values brought up to date (kept ones when that fails). */
async function calculated(wb: Workbook, bringQuotes: BringQuotes, now: number) {
  let ev = evaluateWorkbook(wb);
  const due = ev.quotes ? dueKeys(ev.quotes.keys(), wb.quotes, wb.quoteSettings?.every ?? DEFAULT_EVERY_MIN, now) : [];
  if (due.length) {
    const fresh = await bringQuotes(due).catch(() => ({}) as Record<string, QuoteValue>);
    const good = Object.fromEntries(Object.entries(fresh).filter(([k, v]) => v.value !== null || !wb.quotes?.[k]));
    if (Object.keys(good).length) {
      wb = { ...wb, quotes: { ...wb.quotes, ...good } };
      ev = evaluateWorkbook(wb);
    }
  }
  return { wb, ev };
}

/**
 * Reads every key from its book. A reading that fails keeps the rows brought before (someone
 * without access to that book still sees the last values), with the reason.
 */
export async function fetchLinks(
  keys: string[],
  books: WorkbookSummary[],
  selfId: string,
  load: Load,
  kept: Record<string, LinkValue> = {},
  now = Date.now(),
  bringQuotes: BringQuotes = (k) => fetchQuotes(k.map(requestOf)),
): Promise<Record<string, LinkValue>> {
  const fetched = new Date(now).toISOString();
  const out: Record<string, LinkValue> = {};
  const fail = (key: string, book: string, error: string) => {
    const before = kept[key];
    out[key] = { rows: before?.rows ?? [], book: before?.book ?? book, ...(before?.bookId ? { bookId: before.bookId } : {}), ...(before?.at ? { at: before.at } : {}), fetched, error };
  };
  const byBook = new Map<string, string[]>();
  for (const key of keys) {
    const { book } = splitLinkKey(key);
    byBook.set(book, [...(byBook.get(book) ?? []), key]);
  }
  await Promise.all(
    [...byBook].map(async ([bookName, bookKeys]) => {
      const summary = findBook(books, bookName);
      if (!summary) return bookKeys.forEach((k) => fail(k, bookName, `No encontré un libro «${bookName}» entre tus libros.`));
      if (summary.id === selfId) return bookKeys.forEach((k) => fail(k, summary.name, 'Es este mismo libro: usá el nombre directamente (por ejemplo =dolar_blue).'));
      try {
        const wb = await snapshotOf(load, summary.id);
        if (!wb) return bookKeys.forEach((k) => fail(k, summary.name, `No pude abrir «${summary.name}».`));
        const { ev, wb: calc } = await calculated(wb, bringQuotes, now);
        const read = readNames(calc, bookKeys.map((k) => splitLinkKey(k).name), ev);
        for (const k of bookKeys) {
          const got = read[splitLinkKey(k).name];
          if (typeof got === 'string') fail(k, wb.name, got);
          else out[k] = { rows: got, book: wb.name, bookId: summary.id, at: wb.updatedAt || summary.updatedAt, fetched };
        }
      } catch {
        bookKeys.forEach((k) => fail(k, summary.name, `No pude leer «${summary.name}» (¿sin conexión?).`));
      }
    }),
  );
  return out;
}

/** True when a new reading shows something different from what the book keeps. */
export function changed(a: LinkValue | undefined, b: LinkValue): boolean {
  return !a || a.error !== b.error || a.at !== b.at || a.book !== b.book || JSON.stringify(a.rows) !== JSON.stringify(b.rows);
}

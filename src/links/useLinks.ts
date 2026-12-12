// Keeps ENLACE values up to date: when a formula asks for a new one, when the other book is
// saved (another tab says so at once; the list of books is checked every 30 seconds), and every
// 15 minutes anyway, for books whose own values come from the web (COTIZACION).
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Book } from '../collab/book';
import type { Workbook, WorkbookSummary } from '../model/types';
import type { Store } from '../storage/store';
import { changed, fetchLinks, findBook } from './fetchLinks';
import { splitLinkKey, type LinkValue } from './catalog';
import { onSaved } from './saved';

export interface LinksState {
  busy: boolean;
  /** Reads every linked book again now. */
  refresh: () => void;
  /** The books of this store (to choose one when writing an ENLACE). */
  books: WorkbookSummary[] | null;
}

const LIST_EVERY_MS = 30_000;
const AGAIN_MS = 15 * 60_000;
const RETRY_MS = 60_000;
const SOON_MS = 2_000;

/** Keys to read now. `tried`: when each was last read (this session). */
export function dueLinks(keys: string[], kept: Record<string, LinkValue>, books: WorkbookSummary[], tried: Map<string, number>, now: number): string[] {
  return keys.filter((k) => {
    const got = kept[k];
    const last = tried.get(k) ?? 0;
    if (got?.frozen) return false;
    if (!got) return now - last > 5_000;
    const source = findBook(books, splitLinkKey(k).book);
    if (source && got.bookId === source.id && got.at !== source.updatedAt) return now - last >= SOON_MS;
    if (source && got.bookId !== source.id && !got.error) return true;
    if (got.error) return now - last > RETRY_MS;
    return now - last > AGAIN_MS;
  });
}

/** Milliseconds until a key whose book changed is due (null when none is waiting). */
export function soonest(keys: string[], kept: Record<string, LinkValue>, books: WorkbookSummary[], tried: Map<string, number>, now: number): number | null {
  let wait: number | null = null;
  for (const k of keys) {
    const got = kept[k];
    if (!got || got.frozen) continue;
    const source = findBook(books, splitLinkKey(k).book);
    if (!source || got.bookId !== source.id || got.at === source.updatedAt) continue;
    const left = Math.max(0, (tried.get(k) ?? 0) + SOON_MS - now) + 50;
    wait = wait === null ? left : Math.min(wait, left);
  }
  return wait;
}

export function useLinks(book: Book, wb: Workbook, asked: Map<string, Set<string>> | undefined, store: Store, enabled = true): LinksState {
  const [books, setBooks] = useState<WorkbookSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [tick, setTick] = useState(0);
  const tried = useRef(new Map<string, number>());
  const running = useRef(false);
  const askedKeys = asked ? [...asked.keys()].sort().join('\n') : '';
  const active = enabled && !!askedKeys;

  const list = useCallback(() => {
    store.list().then(setBooks, () => {});
  }, [store]);

  // The books, now and then (only while some formula links to another book).
  useEffect(() => {
    if (!active) return;
    list();
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        list();
        setTick((n) => n + 1);
      }
    }, LIST_EVERY_MS);
    const visible = () => document.visibilityState === 'visible' && list();
    document.addEventListener('visibilitychange', visible);
    const off = onSaved(() => list());
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', visible);
      off();
    };
  }, [active, list]);

  const read = useCallback(
    async (keys: string[], all: WorkbookSummary[]) => {
      if (!keys.length || running.current) return;
      running.current = true;
      setBusy(true);
      const now = Date.now();
      keys.forEach((k) => tried.current.set(k, now));
      try {
        const kept = book.snapshot.links ?? {};
        const got = await fetchLinks(keys, all, book.snapshot.id, (id) => store.load(id), kept, now);
        const latest = book.snapshot.links ?? {};
        const patch: Record<string, LinkValue> = {};
        for (const [k, v] of Object.entries(got)) if (!latest[k]?.frozen && changed(latest[k], v)) patch[k] = v;
        if (Object.keys(patch).length) book.background({ type: 'links', patch });
      } finally {
        running.current = false;
        setBusy(false);
        // Whatever was asked for meanwhile is looked at now.
        setTick((n) => n + 1);
      }
    },
    [book, store],
  );

  useEffect(() => {
    if (!active || !books) return;
    const due = dueLinks(askedKeys.split('\n'), book.snapshot.links ?? {}, books, tried.current, Date.now());
    if (due.length) void read(due, books);
    else {
      // A source saved again just after the last reading: look again once it's due.
      const wait = soonest(askedKeys.split('\n'), book.snapshot.links ?? {}, books, tried.current, Date.now());
      if (wait !== null) {
        const id = window.setTimeout(() => setTick((n) => n + 1), wait);
        return () => window.clearTimeout(id);
      }
    }
  }, [active, askedKeys, books, tick, book, read, wb.links]);

  const refresh = useCallback(() => {
    if (!askedKeys) return;
    tried.current.clear();
    store.list().then((all) => {
      setBooks(all);
      const kept = book.snapshot.links ?? {};
      void read(askedKeys.split('\n').filter((k) => !kept[k]?.frozen), all);
    }, () => {});
  }, [askedKeys, book, store, read]);

  return { busy, refresh, books };
}

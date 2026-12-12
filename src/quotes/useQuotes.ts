// Brings the values COTIZACION asks for: at once when a formula asks for a new one, and today's
// ones again every few minutes (Datos → Fuentes sets how often). What comes back is written into
// the book as the app's own change: saved and shared, but not something Deshacer takes back.
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Book } from '../collab/book';
import type { Workbook } from '../model/types';
import { isLive, requestOf } from './catalog';
import { DEFAULT_EVERY_MIN, dueKeys } from './plan';
import { fetchQuotes, forgetAnswers } from './providers';

export interface QuotesState {
  /** Keys being brought right now. */
  busy: Set<string>;
  /** Brings today's values again (and the ones that failed), even if they are recent. */
  refresh: () => void;
}

const NONE = new Set<string>();

export function useQuotes(book: Book, wb: Workbook, asked: Map<string, Set<string>> | undefined, enabled = true): QuotesState {
  const [busy, setBusy] = useState<Set<string>>(NONE);
  const inFlight = useRef(new Set<string>());
  const [tick, setTick] = useState(0);
  const every = wb.quoteSettings?.every ?? DEFAULT_EVERY_MIN;

  const bring = useCallback(
    (keys: string[]) => {
      const todo = keys.filter((k) => !inFlight.current.has(k));
      if (!todo.length) return;
      todo.forEach((k) => inFlight.current.add(k));
      setBusy(new Set(inFlight.current));
      fetchQuotes(todo.map(requestOf))
        .then((patch) => {
          // A value frozen meanwhile stays as it was; one that couldn't be brought keeps the
          // last good value (offline, the sheet still shows it), noting why.
          const kept = book.snapshot.quotes ?? {};
          for (const k of Object.keys(patch)) {
            if (kept[k]?.frozen) delete patch[k];
            else if (patch[k].value === null && kept[k] && kept[k].value !== null) patch[k] = { ...kept[k], fetched: patch[k].fetched, error: patch[k].error };
          }
          if (Object.keys(patch).length) book.background({ type: 'quotes', patch });
        })
        .finally(() => {
          todo.forEach((k) => inFlight.current.delete(k));
          setBusy(new Set(inFlight.current));
        });
    },
    [book],
  );

  const askedKeys = asked ? [...asked.keys()].sort().join('\n') : '';
  useEffect(() => {
    if (!enabled || !askedKeys) return;
    const due = dueKeys(askedKeys.split('\n'), book.snapshot.quotes, every, Date.now());
    if (due.length) bring(due);
  }, [askedKeys, every, tick, enabled, book, bring]);

  // Checks once a minute whether something has aged (only while the tab is visible).
  useEffect(() => {
    if (!enabled || !askedKeys) return;
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') setTick((n) => n + 1);
    }, 60000);
    return () => window.clearInterval(id);
  }, [enabled, askedKeys]);

  const refresh = useCallback(() => {
    if (!askedKeys) return;
    forgetAnswers();
    const kept = book.snapshot.quotes ?? {};
    bring(askedKeys.split('\n').filter((k) => !kept[k]?.frozen && (isLive(requestOf(k)) || !kept[k] || kept[k].error)));
  }, [askedKeys, book, bring]);

  return { busy, refresh };
}

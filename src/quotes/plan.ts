// Which values to bring now: the ones no one has brought yet, and today's ones that have aged.
import { isLive, requestOf, type QuoteValue } from './catalog';

export const DEFAULT_EVERY_MIN = 15;
/** A value that failed is tried again after this, whatever the frequency. */
const RETRY_MS = 2 * 60 * 1000;

export function dueKeys(asked: Iterable<string>, kept: Record<string, QuoteValue> | undefined, everyMin: number, now: number): string[] {
  const out: string[] = [];
  for (const key of asked) {
    const got = kept?.[key];
    if (!got) {
      out.push(key);
      continue;
    }
    if (got.frozen) continue;
    const age = now - Date.parse(got.fetched);
    if (got.error) {
      if (age >= RETRY_MS) out.push(key);
    } else if (isLive(requestOf(key)) && everyMin > 0 && age >= everyMin * 60000) out.push(key);
  }
  return out;
}

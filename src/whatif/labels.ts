// A datum's name for people: the text written to its left ("Tasa de descuento"), or above it,
// or else its address.
import { colName, parseKey, toKey } from '../model/address';
import type { Sheet, Value } from '../model/types';

export function labelOf(sheet: Sheet, values: Record<string, Value>, key: string): string {
  const { r, c } = parseKey(key);
  const text = (k: string) => {
    const v = values[k] ?? sheet.cells[k]?.raw;
    return typeof v === 'string' && v.trim() && !v.startsWith('=') && !/^[\d.,\s%$-]+$/.test(v) ? v.trim() : null;
  };
  for (let cc = c - 1; cc >= Math.max(0, c - 3); cc--) {
    const t = text(toKey(r, cc));
    if (t) return t;
  }
  if (r > 0) {
    const t = text(toKey(r - 1, c));
    if (t) return t;
  }
  return `${colName(c)}${r + 1}`;
}

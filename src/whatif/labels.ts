// A datum's name for people: the text written to its left ("Tasa de descuento"), or above it,
// or else its address.
import { colName, parseKey, toKey } from '../model/address';
import type { Sheet, Value } from '../model/types';

const textAt = (sheet: Sheet, values: Record<string, Value>, k: string) => {
  const v = values[k] ?? sheet.cells[k]?.raw;
  return typeof v === 'string' && v.trim() && !v.startsWith('=') && !/^[\d.,\s%$-]+$/.test(v) ? v.trim() : null;
};

export function labelOf(sheet: Sheet, values: Record<string, Value>, key: string): string {
  const { r, c } = parseKey(key);
  const text = (k: string) => textAt(sheet, values, k);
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

/**
 * Names for several cells: when the text at the left repeats (a row "Cantidad" over three
 * columns), the heading of each column above it ("Mesas", "Sillas") tells them apart.
 */
export function labelsOf(sheet: Sheet, values: Record<string, Value>, keys: string[]): string[] {
  const left = keys.map((k) => labelOf(sheet, values, k));
  return left.map((name, i) => {
    if (left.indexOf(name) === left.lastIndexOf(name)) return name;
    const { r, c } = parseKey(keys[i]);
    for (let rr = r - 1; rr >= Math.max(0, r - 6); rr--) {
      const t = textAt(sheet, values, toKey(rr, c));
      if (t) return `${name}: ${t}`;
    }
    return `${name} (${keys[i]})`;
  });
}

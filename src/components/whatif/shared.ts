// Small pieces shared by the what-if cards (Explorar): reading "C4:C8, C10" into cells, writing
// them back compactly, and showing a result with its cell's number format.
import { formatValue } from '../../engine/format';
import { colName, parseKey, toKey } from '../../model/address';
import type { Sheet, Value } from '../../model/types';
import { parseSelection } from '../selection';

export const MAX_KEYS = 40;

/** The cells a text names ("C4:C8; C10"), in reading order; null when it can't be read. */
export function keysOfText(text: string, sheet: Sheet): string[] | null {
  const rects = parseSelection(text, sheet.rows, sheet.cols);
  if (!rects) return null;
  const keys: string[] = [];
  for (const r of rects)
    for (let rr = r.r0; rr <= Math.min(r.r1, r.r0 + 200); rr++)
      for (let cc = r.c0; cc <= Math.min(r.c1, r.c0 + 50); cc++) {
        const k = toKey(rr, cc);
        if (!keys.includes(k)) keys.push(k);
        if (keys.length > MAX_KEYS) return keys;
      }
  return keys;
}

/** "C4:C8, C10": consecutive cells of a column (or a row) joined into a range. */
export function keysText(keys: string[]): string {
  const out: string[] = [];
  let i = 0;
  while (i < keys.length) {
    const a = parseKey(keys[i]);
    let j = i;
    const down = (n: number) => { const p = parseKey(keys[n + 1] ?? 'A1'); return n + 1 < keys.length && p.c === a.c && p.r === parseKey(keys[n]).r + 1; };
    const across = (n: number) => { const p = parseKey(keys[n + 1] ?? 'A1'); return n + 1 < keys.length && p.r === a.r && p.c === parseKey(keys[n]).c + 1; };
    if (down(i)) while (down(j)) j++;
    else if (across(i)) while (across(j)) j++;
    const b = parseKey(keys[j]);
    out.push(j === i ? keys[i] : `${colName(a.c)}${a.r + 1}:${colName(b.c)}${b.r + 1}`);
    i = j + 1;
  }
  return out.join(', ');
}

/** A value as its cell shows it (the cell's number format). */
export function shown(sheet: Sheet, key: string, v: Value | number): string {
  const text = formatValue(v, sheet.cells[key]?.fmt);
  return text === '' && typeof v === 'number' ? String(v) : text;
}

/** A plain number typed in Spanish or English ("0,12", "1.500", "1500.5"). */
export function readNumber(text: string): number {
  const t = text.trim().replace(/\s/g, '');
  if (!t) return NaN;
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  return Number(t.replace(',', '.'));
}

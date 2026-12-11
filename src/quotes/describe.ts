// What a cell with COTIZACION says about its value: what it is, where it came from and when.
import { quoteLabel, requestOf, type QuoteValue } from './catalog';

/** "10/12/2026" for a date, "10/12 18:02" for a moment. */
export function when(iso: string | undefined): string {
  if (!iso) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso.split('-').reverse().join('/');
  const d = new Date(iso);
  if (isNaN(+d)) return iso;
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getDate())}/${two(d.getMonth() + 1)} ${two(d.getHours())}:${two(d.getMinutes())}`;
}

/** "Dólar Blue (venta) · DolarApi · 10/12 18:02", or why it isn't there. */
export function describeQuote(key: string, v: QuoteValue | undefined): string {
  const label = quoteLabel(requestOf(key));
  if (!v) return `${label} · trayendo el valor…`;
  if (v.error) return `${label} · ${v.source}: ${v.error}`;
  return `${label} · ${v.source} · ${when(v.at)}${v.frozen ? ' · congelado' : ''}`;
}

/** The cells of one sheet that ask for a value from outside → what they show. */
export function outsideCells(asked: Map<string, Set<string>> | undefined, kept: Record<string, QuoteValue> | undefined, sheetId: string): Map<string, string> | undefined {
  if (!asked) return undefined;
  const out = new Map<string, string>();
  const prefix = `${sheetId}!`;
  for (const [key, cells] of asked)
    for (const id of cells) {
      if (!id.startsWith(prefix)) continue;
      const k = id.slice(prefix.length);
      const line = describeQuote(key, kept?.[key]);
      out.set(k, out.has(k) ? `${out.get(k)}\n${line}` : line);
    }
  return out;
}

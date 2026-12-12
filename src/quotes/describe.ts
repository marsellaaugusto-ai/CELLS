// What a cell with COTIZACION says about its value: what it is, where it came from and when.
import { quoteLabel, requestOf, type QuoteValue } from './catalog';
import { linkLabel, type LinkValue } from '../links/catalog';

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

/** "«Dólar» › dolar_blue · guardado 10/12 18:02", or why it isn't there. */
export function describeLink(key: string, v: LinkValue | undefined): string {
  const label = linkLabel(key, v);
  if (!v) return `${label} · leyendo el otro libro…`;
  if (v.error) return `${label} · ${v.error}`;
  return `${label} · guardado ${when(v.at)}${v.frozen ? ' · congelado' : ''}`;
}

type AskedMap = Map<string, Set<string>> | undefined;

/** The cells of one sheet that show a value from outside (web or another book) → what it is. */
export function outsideCells(
  asked: { quotes?: AskedMap; links?: AskedMap },
  kept: { quotes?: Record<string, QuoteValue>; links?: Record<string, LinkValue> },
  sheetId: string,
): Map<string, string> | undefined {
  if (!asked.quotes && !asked.links) return undefined;
  const out = new Map<string, string>();
  const prefix = `${sheetId}!`;
  const add = (map: AskedMap, line: (key: string) => string) => {
    for (const [key, cells] of map ?? [])
      for (const id of cells) {
        if (!id.startsWith(prefix)) continue;
        const k = id.slice(prefix.length);
        out.set(k, out.has(k) ? `${out.get(k)}\n${line(key)}` : line(key));
      }
  };
  add(asked.quotes, (key) => describeQuote(key, kept.quotes?.[key]));
  add(asked.links, (key) => describeLink(key, kept.links?.[key]));
  return out;
}

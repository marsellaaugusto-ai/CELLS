// The Ctrl+K search: everything the app can do as one list of commands (open a panel, a sheet, an
// example, insert a function, go to a cell…) and how a typed query picks among them. App builds
// the commands, since it holds what they act on; CommandPalette.tsx shows them.

import { plain } from '../engine/functionCatalog';

export type CommandGroup = 'Ir a' | 'Acción' | 'Panel' | 'Hoja' | 'Lienzo' | 'Ejemplo' | 'Función';

export interface Command {
  id: string;
  group: CommandGroup;
  title: string;
  /** A second line: what it does, or a function's arguments. */
  hint?: string;
  /** More words it is found by (not shown). */
  keywords?: string;
  run(): void;
}

const ORDER: CommandGroup[] = ['Ir a', 'Acción', 'Panel', 'Hoja', 'Lienzo', 'Ejemplo', 'Función'];

/**
 * The commands that match a query, best first. Every word of the query has to appear (case and
 * accents aside); the exact name comes first, then a title that starts with the query, then one where a word starts
 * with it, then the rest. Without a query: everything but the functions, which are hundreds.
 */
export function searchCommands(all: Command[], query: string, limit = 40): Command[] {
  const q = plain(query.trim());
  const rank = (c: Command) => ORDER.indexOf(c.group);
  if (!q) return all.filter((c) => c.group !== 'Función').sort((a, b) => rank(a) - rank(b)).slice(0, limit);
  const words = q.split(/\s+/);
  const scored: { c: Command; score: number }[] = [];
  for (const c of all) {
    const title = plain(c.title);
    const text = `${title} ${plain(c.hint ?? '')} ${plain(c.keywords ?? '')}`;
    if (!words.every((w) => text.includes(w))) continue;
    // The exact name first (PROMEDIO before PROMEDIOA), arguments aside.
    const name = title.split('(')[0].trim();
    const score = name === q ? -1 : title.startsWith(q) ? 0 : new RegExp(`(^|[\\s.(·])${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(title) ? 1 : title.includes(q) ? 2 : 3;
    scored.push({ c, score });
  }
  return scored
    .sort((a, b) => a.score - b.score || rank(a.c) - rank(b.c) || a.c.title.length - b.c.title.length)
    .slice(0, limit)
    .map((s) => s.c);
}

/** A cell typed as a query (B12, $C$3, 'Hoja 2'!A1): where to go, or null. */
export function cellQuery(query: string): { sheet?: string; key: string } | null {
  const m = /^\s*(?:'?([^'!]+)'?!)?\$?([A-Za-z]{1,3})\$?(\d{1,7})\s*$/.exec(query);
  if (!m || Number(m[3]) < 1) return null;
  return { ...(m[1] ? { sheet: m[1] } : {}), key: `${m[2].toUpperCase()}${m[3]}` };
}

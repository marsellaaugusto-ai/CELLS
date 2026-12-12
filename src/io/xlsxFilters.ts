import type JSZipType from 'jszip';
import { rectLabel } from '../model/address';
import { columnChoices, filterExtent, type AutoFilter } from '../model/autoFilter';
import { rangeRect } from '../model/sparklines';
import type { Sheet, Value } from '../model/types';
import { sheetPaths } from './xlsxSparklines';

// Filtros en encabezados in .xlsx files. ExcelJS writes a sheet's autoFilter range but not which
// values each column shows (<filterColumn>), nor reads them back, so those go into and come out
// of the sheet XML directly. Excel keeps the values a column shows; the rows they leave out are
// also written hidden, so any program opens the sheet as it was seen.

const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The values each filtering column shows, as Excel keeps them ('' = the empty cells). */
export function shownValues(sheet: Sheet, values: Record<string, Value>, f: AutoFilter): Map<number, string[]> {
  const out = new Map<number, string[]>();
  for (const [k, col] of Object.entries(f.cols ?? {})) {
    const c = Number(k);
    if (col.show) out.set(c, col.show);
    else out.set(c, columnChoices(sheet, values, { ref: f.ref, cols: { [c]: col } }, c).filter((ch) => ch.on).map((ch) => ch.text));
  }
  return out;
}

/** A sheet's <autoFilter> element. */
export function autoFilterXml(ref: string, c0: number, shown: Map<number, string[]>): string {
  const cols = [...shown.entries()]
    .sort(([a], [b]) => a - b)
    .map(([c, list]) => {
      const blank = list.includes('') ? ' blank="1"' : '';
      const vals = list.filter((t) => t !== '').map((t) => `<filter val="${escape(t)}"/>`).join('');
      return `<filterColumn colId="${c - c0}"><filters${blank}>${vals}</filters></filterColumn>`;
    })
    .join('');
  return cols ? `<autoFilter ref="${ref}">${cols}</autoFilter>` : `<autoFilter ref="${ref}"/>`;
}

export interface SheetFilter {
  name: string;
  /** Where the filter is now (its rows grow with data typed under it). */
  ref: string;
  c0: number;
  shown: Map<number, string[]>;
}

/** What to write for a sheet's filter, or null without one. */
export function sheetFilter(sheet: Sheet, values: Record<string, Value>): SheetFilter | null {
  const f = sheet.layout?.autoFilter;
  if (!f) return null;
  const ext = filterExtent(sheet, values, f);
  return { name: sheet.name.slice(0, 31), ref: rectLabel(ext), c0: ext.c0, shown: shownValues(sheet, values, f) };
}

/** Puts each sheet's filter columns into a package written by ExcelJS (which wrote the range alone, or nothing). */
export async function writeFilters(zip: JSZipType, filters: SheetFilter[]): Promise<void> {
  const paths = await sheetPaths(zip);
  for (const f of filters) {
    const path = paths.get(f.name);
    const xml = path && (await zip.file(path)?.async('string'));
    if (!path || !xml) continue;
    const el = autoFilterXml(f.ref, f.c0, f.shown);
    const old = /<autoFilter\b[^>]*\/>|<autoFilter\b[^>]*>[\s\S]*?<\/autoFilter>/;
    // Without one, it goes where the schema wants it: right after <sheetData> (or its merges, protection…).
    const fixed = old.test(xml) ? xml.replace(old, el) : xml.replace(/(<\/sheetData>(?:<sheetCalcPr\b[^>]*\/>)?(?:<sheetProtection\b[^>]*\/>)?(?:<protectedRanges>[\s\S]*?<\/protectedRanges>)?(?:<scenarios\b[\s\S]*?<\/scenarios>)?)/, `$1${el}`);
    zip.file(path, fixed);
  }
}

/** One sheet XML's filter: its range, and the values its filtering columns show. */
export function parseAutoFilter(xml: string): AutoFilter | null {
  const m = /<autoFilter\b([^>]*?)(?:\/>|>([\s\S]*?)<\/autoFilter>)/.exec(xml);
  const ref = m && /\bref="([^"]+)"/.exec(m[1])?.[1];
  const rect = ref ? rangeRect(ref.replace(/\$/g, '')) : null;
  if (!m || !rect) return null;
  const cols: NonNullable<AutoFilter['cols']> = {};
  for (const fc of (m[2] ?? '').matchAll(/<filterColumn\b([^>]*)>([\s\S]*?)<\/filterColumn>/g)) {
    const id = Number(/\bcolId="(\d+)"/.exec(fc[1])?.[1]);
    const filters = /<filters\b([^>]*?)(?:\/>|>([\s\S]*?)<\/filters>)/.exec(fc[2]);
    // Only lists of values; other kinds (top 10, conditions, colours) aren't kept.
    if (isNaN(id) || !filters) continue;
    const show = [...(filters[2] ?? '').matchAll(/<filter\b[^>]*\bval="([^"]*)"/g)].map((v) => unescape(v[1]));
    if (/\bblank="(1|true)"/.test(filters[1])) show.push('');
    cols[rect.c0 + id] = { show };
  }
  return Object.keys(cols).length ? { ref: rect, cols } : { ref: rect };
}

/** Every sheet's filter, by sheet name, from a package as it was opened. */
export async function readFilters(zip: JSZipType): Promise<Map<string, AutoFilter>> {
  const out = new Map<string, AutoFilter>();
  for (const [name, path] of await sheetPaths(zip)) {
    const xml = await zip.file(path)?.async('string');
    if (!xml || !xml.includes('<autoFilter')) continue;
    const f = parseAutoFilter(xml);
    if (f) out.set(name, f);
  }
  return out;
}

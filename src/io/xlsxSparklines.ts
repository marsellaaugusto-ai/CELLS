import type JSZipType from 'jszip';
import { rectLabel } from '../model/address';
import { MARK_COLOR, NEGATIVE_COLOR, rangeRect, sparkCells, SPARK_COLORS, type SparkGroup } from '../model/sparklines';

// Minigráficos in .xlsx files: Excel keeps them in an extension of each worksheet
// (x14:sparklineGroups), which ExcelJS neither reads nor writes, so they are read from and
// written into the sheet XML directly. Each Excel group becomes one of Cells' groups when its
// sparklines line up (one per row or column), or one group per sparkline when they don't.

const EXT_URI = '{05C60535-1F16-4fd2-B633-F4F36F0B64E0}';
const X14 = 'http://schemas.microsoft.com/office/spreadsheetml/2009/9/main';
const XM = 'http://schemas.microsoft.com/office/excel/2006/main';

/** Each worksheet's name and the path of its XML in the package. */
export async function sheetPaths(zip: JSZipType): Promise<Map<string, string>> {
  const book = (await zip.file('xl/workbook.xml')?.async('string')) ?? '';
  const rels = (await zip.file('xl/_rels/workbook.xml.rels')?.async('string')) ?? '';
  const target = new Map<string, string>();
  for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /\bId="([^"]+)"/.exec(m[0])?.[1], t = /\bTarget="([^"]+)"/.exec(m[0])?.[1];
    if (id && t) target.set(id, t.startsWith('/') ? t.slice(1) : `xl/${t}`);
  }
  const out = new Map<string, string>();
  for (const m of book.matchAll(/<sheet\b[^>]*>/g)) {
    const name = /\bname="([^"]*)"/.exec(m[0])?.[1], id = /\br:id="([^"]+)"/.exec(m[0])?.[1];
    if (name !== undefined && id && target.has(id)) out.set(unescape(name), target.get(id)!);
  }
  return out;
}

const unescape = (s: string) => s.replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const quoteSheet = (name: string) => `'${name.replace(/'/g, "''")}'`;
const argb = (hex: string) => `FF${hex.replace('#', '').toUpperCase()}`;

/** The <ext> that holds a sheet's sparkline groups. */
export function sparklinesXml(sheetName: string, groups: SparkGroup[]): string {
  const body = groups
    .map((g) => {
      const marks = g.marks ?? {};
      const attrs = [
        g.type === 'column' ? ' type="column"' : g.type === 'winloss' ? ' type="stacked"' : '',
        ' displayEmptyCellsAs="gap"',
        ...(['high', 'low', 'first', 'last', 'negative'] as const).map((k) => (marks[k] ? ` ${k}="1"` : '')),
      ].join('');
      const color = g.color ?? SPARK_COLORS[0];
      const colors = `<x14:colorSeries rgb="${argb(color)}"/><x14:colorNegative rgb="${argb(NEGATIVE_COLOR)}"/><x14:colorAxis rgb="FF000000"/><x14:colorMarkers rgb="${argb(color)}"/><x14:colorFirst rgb="${argb(color)}"/><x14:colorLast rgb="${argb(color)}"/><x14:colorHigh rgb="${argb(MARK_COLOR)}"/><x14:colorLow rgb="${argb(MARK_COLOR)}"/>`;
      const lines = sparkCells(g)
        .map((c) => `<x14:sparkline><xm:f>${escape(`${quoteSheet(sheetName)}!${rectLabel(c.data)}`)}</xm:f><xm:sqref>${c.key}</xm:sqref></x14:sparkline>`)
        .join('');
      return lines ? `<x14:sparklineGroup${attrs}>${colors}<x14:sparklines>${lines}</x14:sparklines></x14:sparklineGroup>` : '';
    })
    .join('');
  return body ? `<ext uri="${EXT_URI}" xmlns:x14="${X14}"><x14:sparklineGroups xmlns:xm="${XM}">${body}</x14:sparklineGroups></ext>` : '';
}

/** Puts the sheets' sparklines into a package written by ExcelJS. */
export async function writeSparklines(zip: JSZipType, sheets: { name: string; groups: SparkGroup[] }[]): Promise<void> {
  const paths = await sheetPaths(zip);
  for (const { name, groups } of sheets) {
    const path = paths.get(name.slice(0, 31));
    const ext = sparklinesXml(name.slice(0, 31), groups);
    if (!path || !ext) continue;
    const xml = (await zip.file(path)?.async('string')) ?? '';
    const fixed = /<extLst>/.test(xml) ? xml.replace('</extLst>', `${ext}</extLst>`) : xml.replace('</worksheet>', `<extLst>${ext}</extLst></worksheet>`);
    zip.file(path, fixed);
  }
}

/** One sheet XML's sparkline groups as Cells' groups. */
export function parseSparklines(xml: string): SparkGroup[] {
  const out: SparkGroup[] = [];
  for (const gm of xml.matchAll(/<x14:sparklineGroup\b([^>]*)>([\s\S]*?)<\/x14:sparklineGroup>/g)) {
    const attrs = gm[1], body = gm[2];
    const type = /\btype="(column|stacked)"/.exec(attrs)?.[1];
    const flag = (k: string) => new RegExp(`\\b${k}="(1|true)"`).test(attrs);
    const marks = { high: flag('high'), low: flag('low'), first: flag('first'), last: flag('last'), negative: flag('negative') };
    const rgb = /<x14:colorSeries\b[^>]*\brgb="([0-9A-Fa-f]{8})"/.exec(body)?.[1];
    const base = {
      type: type === 'column' ? ('column' as const) : type === 'stacked' ? ('winloss' as const) : ('line' as const),
      ...(rgb ? { color: `#${rgb.slice(2).toLowerCase()}` } : {}),
      marks: Object.fromEntries(Object.entries(marks).filter(([, v]) => v)),
    };
    const lines = [...body.matchAll(/<x14:sparkline>\s*<xm:f>([^<]*)<\/xm:f>\s*<xm:sqref>([^<]*)<\/xm:sqref>\s*<\/x14:sparkline>/g)]
      .map((m) => ({ data: unescape(m[1]).replace(/^.*!/, '').replace(/\$/g, ''), at: m[2].trim() }))
      .filter((l) => rangeRect(l.data) && rangeRect(l.at));
    if (!lines.length) continue;
    const id = () => Math.random().toString(36).slice(2, 10);
    // Together when the cells and the data line up as one block; else one group per sparkline.
    const box = (refs: string[]) => {
      const rs = refs.map((r) => rangeRect(r)!);
      return rectLabel({ r0: Math.min(...rs.map((r) => r.r0)), c0: Math.min(...rs.map((r) => r.c0)), r1: Math.max(...rs.map((r) => r.r1)), c1: Math.max(...rs.map((r) => r.c1)) });
    };
    const whole: SparkGroup = { id: id(), ...base, data: box(lines.map((l) => l.data)), at: box(lines.map((l) => l.at)) };
    const pairs = sparkCells(whole);
    const same = pairs.length === lines.length && lines.every((l) => pairs.some((p) => p.key === l.at && rectLabel(p.data) === rectLabel(rangeRect(l.data)!)));
    if (same) out.push(whole);
    else for (const l of lines) out.push({ id: id(), ...base, data: l.data, at: l.at });
  }
  return out;
}

/** Every sheet's sparklines, by sheet name, from a package as it was opened. */
export async function readSparklines(zip: JSZipType): Promise<Map<string, SparkGroup[]>> {
  const out = new Map<string, SparkGroup[]>();
  for (const [name, path] of await sheetPaths(zip)) {
    const xml = await zip.file(path)?.async('string');
    if (!xml || !xml.includes('sparklineGroup')) continue;
    const groups = parseSparklines(xml);
    if (groups.length) out.set(name, groups);
  }
  return out;
}

// Reading what ENLACE asks for out of another book: its name (or cell, or range) is found, the
// book is calculated and the values there are taken, row by row.
import { toKey } from '../model/address';
import type { Value, Workbook } from '../model/types';
import { evaluateWorkbook, parseRef, type Evaluation } from '../engine/evaluate';

/** The most cells one ENLACE brings (a block bigger than this is cut at its first rows). */
export const MAX_LINK_CELLS = 20_000;

interface Target {
  sheetId: string;
  r0: number;
  c0: number;
  r1: number;
  c1: number;
}

/** Where `name` points in `wb`: a defined name, "Hoja!B2:C5", or "B2" / "B2:C5" on its first sheet. */
export function findTarget(wb: Workbook, name: string): Target | string {
  const named = Object.entries(wb.names ?? {}).find(([n]) => n.toLowerCase() === name.trim().toLowerCase());
  const text = named ? named[1] : name.trim();
  const ref = parseRef(text.includes('!') ? text : `'${wb.sheets[0]?.name ?? ''}'!${text}`);
  if (!ref) return named ? `El nombre «${name}» no apunta a celdas.` : `«${wb.name}» no tiene un nombre «${name}». Nombrá el rango allá (escribí el nombre en el cuadro de nombre).`;
  const sheet = wb.sheets.find((s) => s.name.toLowerCase() === ref.sheet.toLowerCase());
  if (!sheet) return `«${wb.name}» no tiene la hoja «${ref.sheet}».`;
  const [a, b] = 'from' in ref ? [ref.from, ref.to] : [ref, ref];
  return { sheetId: sheet.id, r0: Math.min(a.row, b.row) - 1, c0: Math.min(a.col, b.col) - 1, r1: Math.max(a.row, b.row) - 1, c1: Math.max(a.col, b.col) - 1 };
}

/** The values at a target of an evaluated book. */
export function valuesAt(ev: Evaluation, t: Target): Value[][] {
  const vals = ev.values[t.sheetId] ?? {};
  const cols = t.c1 - t.c0 + 1;
  const r1 = Math.min(t.r1, t.r0 + Math.max(1, Math.floor(MAX_LINK_CELLS / cols)) - 1);
  const rows: Value[][] = [];
  for (let r = t.r0; r <= r1; r++) {
    const row: Value[] = [];
    for (let c = t.c0; c <= t.c1; c++) row.push(vals[toKey(r, c)] ?? null);
    rows.push(row);
  }
  return rows;
}

/** What each name asks for, read from one calculation of the book. */
export function readNames(wb: Workbook, names: string[], ev: Evaluation = evaluateWorkbook(wb)): Record<string, Value[][] | string> {
  const out: Record<string, Value[][] | string> = {};
  for (const n of names) {
    const t = findTarget(wb, n);
    out[n] = typeof t === 'string' ? t : valuesAt(ev, t);
  }
  return out;
}

/** "'Hoja 1'!$B$2:$C$5" for a block of a sheet (what a defined name keeps). */
export function absoluteRef(sheetName: string, r0: number, c0: number, r1: number, c1: number): string {
  const abs = (k: string) => k.replace(/^([A-Z]+)(\d+)$/, '$$$1$$$2');
  const a = abs(toKey(r0, c0));
  const b = abs(toKey(r1, c1));
  return `'${sheetName.replace(/'/g, "''")}'!${a}${a === b ? '' : `:${b}`}`;
}

/** A name Excel would accept: a letter or _ first, then letters, digits, _ or .; not a cell address nor TRUE/FALSE. */
export function validName(name: string): boolean {
  return (
    /^[\p{L}_][\p{L}\p{N}_.]{0,254}$/u.test(name) &&
    !/^[A-Za-z]{1,3}\d+$/.test(name) &&
    !/^[rRcC]$/.test(name) &&
    !/^(verdadero|falso|true|false)$/i.test(name)
  );
}

// The book's history: when to take a snapshot as one edits, which ones to keep as they age, and
// how a snapshot differs from the book now. Where they are kept is storage/history.ts.

import type { Workbook } from './types';

export interface VersionInfo {
  id: string;
  bookId: string;
  /** When it was taken (ISO). */
  at: string;
  /** A name given by hand; automatic snapshots have none. */
  label?: string;
  /** Taken by itself while editing (pruned as it ages), or by hand (kept). */
  auto: boolean;
  /** Filled cells, to tell versions apart at a glance. */
  cells: number;
}

export interface Version extends VersionInfo {
  wb: Workbook;
}

/** Automatic snapshots: at most one every 10 minutes of editing. */
export const SNAPSHOT_EVERY_MS = 10 * 60_000;
const HOUR = 3_600_000, DAY = 24 * HOUR;
/** Automatic snapshots kept at most (the named ones don't count). */
export const MAX_AUTO = 80;

export function shouldSnapshot(lastAt: string | undefined, now: number): boolean {
  return !lastAt || now - Date.parse(lastAt) >= SNAPSHOT_EVERY_MS;
}

/**
 * The automatic snapshots to delete, as in a backup that thins out with age: every one from the
 * last day, one per hour for the last week, one per day before that, and never more than MAX_AUTO.
 * Named versions are always kept.
 */
export function toPrune(versions: VersionInfo[], now: number): string[] {
  const auto = versions.filter((v) => v.auto).sort((a, b) => b.at.localeCompare(a.at));
  const kept = new Set<string>();
  const drop: string[] = [];
  for (const v of auto) {
    const age = now - Date.parse(v.at);
    const bucket = age < DAY ? `n:${v.id}` : age < 7 * DAY ? `h:${Math.floor(Date.parse(v.at) / HOUR)}` : `d:${Math.floor(Date.parse(v.at) / DAY)}`;
    // Newest first: the first one seen in a bucket stays.
    if (kept.has(bucket) || kept.size >= MAX_AUTO) drop.push(v.id);
    else kept.add(bucket);
  }
  return drop;
}

export function filledCells(wb: Workbook): number {
  return wb.sheets.reduce((n, s) => n + Object.values(s.cells).filter((c) => c.raw !== '').length, 0);
}

export interface BookDiff {
  /** Cells written differently (added, removed or changed), by sheet name. */
  cells: { sheet: string; keys: string[] }[];
  changedCells: number;
  sheetsAdded: string[];
  sheetsRemoved: string[];
}

/** How `then` differs from `now`, cell by cell (what is written, not the format). */
export function diffBooks(then: Workbook, now: Workbook): BookDiff {
  const byId = new Map(now.sheets.map((s) => [s.id, s]));
  const cells: BookDiff['cells'] = [];
  for (const s of then.sheets) {
    const other = byId.get(s.id);
    if (!other) continue;
    const keys = new Set([...Object.keys(s.cells), ...Object.keys(other.cells)]);
    const changed = [...keys].filter((k) => (s.cells[k]?.raw ?? '') !== (other.cells[k]?.raw ?? ''));
    if (changed.length) cells.push({ sheet: other.name, keys: changed.sort(byCell) });
  }
  const thenIds = new Set(then.sheets.map((s) => s.id));
  return {
    cells,
    changedCells: cells.reduce((n, c) => n + c.keys.length, 0),
    sheetsAdded: now.sheets.filter((s) => !thenIds.has(s.id)).map((s) => s.name),
    sheetsRemoved: then.sheets.filter((s) => !byId.has(s.id)).map((s) => s.name),
  };
}

/** A1 before A2 before B1: by column letters' length, then row, then column. */
function byCell(a: string, b: string): number {
  const p = /^([A-Z]+)(\d+)$/.exec(a), q = /^([A-Z]+)(\d+)$/.exec(b);
  if (!p || !q) return a.localeCompare(b);
  return +p[2] - +q[2] || p[1].length - q[1].length || p[1].localeCompare(q[1]);
}

/** The diff in a line: "3 celdas distintas en Hoja 1 (A1, B2, C3) · sin la hoja Datos". */
export function describeDiff(d: BookDiff): string {
  const parts: string[] = [];
  if (!d.changedCells && !d.sheetsAdded.length && !d.sheetsRemoved.length) return 'Igual que ahora';
  for (const c of d.cells.slice(0, 3)) {
    const shown = c.keys.slice(0, 4).join(', ') + (c.keys.length > 4 ? '…' : '');
    parts.push(`${c.keys.length} ${c.keys.length === 1 ? 'celda distinta' : 'celdas distintas'} en ${c.sheet} (${shown})`);
  }
  if (d.cells.length > 3) parts.push(`y en ${d.cells.length - 3} hojas más`);
  if (d.sheetsRemoved.length) parts.push(`tenía ${d.sheetsRemoved.length === 1 ? 'la hoja' : 'las hojas'} ${d.sheetsRemoved.join(', ')}`);
  if (d.sheetsAdded.length) parts.push(`sin ${d.sheetsAdded.length === 1 ? 'la hoja' : 'las hojas'} ${d.sheetsAdded.join(', ')}`);
  return parts.join(' · ');
}

// Filling, as with Excel's fill handle: the cells a selection is stretched over repeat the cells it
// started from, with their formulas moved to each place and their formats; and a line of cells that
// reads as a series goes on along the fill:
//   • numbers: 1, 2 → 3, 4…  (one number alone is copied, unless a series is asked for);
//   • months and days of the week: enero → febrero…, lun → mar…, keeping their capitals;
//   • dates: 15/01/2026 → 16/01/2026…; two dates a month (or a year) apart go on by months (years);
//   • text with a number at its end: Año 1 → Año 2…, A01 → A02….
// Fill options choose afterwards what the fill writes: everything, copies only (no series), a series
// even from one number, only the formats, or only the contents.

import { parseKey, rectKeys, toKey, type Rect } from '../model/address';
import { shiftFormula } from '../model/shift';
import type { Cell, Sheet } from '../model/types';

export type FillMode = 'auto' | 'copy' | 'series' | 'formats' | 'values';

export const FILL_MODES: { mode: FillMode; label: string; help: string }[] = [
  { mode: 'auto', label: 'Rellenar', help: 'Copia las celdas con su formato y sigue las series que encuentra' },
  { mode: 'copy', label: 'Copiar celdas', help: 'Repite las celdas tal cual, sin seguir series' },
  { mode: 'series', label: 'Rellenar serie', help: 'Sigue la serie, también desde un solo número (de 1 en 1)' },
  { mode: 'formats', label: 'Solo formato', help: 'Copia los colores, bordes y formatos de número, sin tocar el contenido' },
  { mode: 'values', label: 'Rellenar sin formato', help: 'Escribe el contenido y deja el formato que tenían las celdas' },
];

/** A series along a line: the text of the cell `i` steps from the line's first cell (negative before it). */
type Series = (i: number) => string;

const plainNumber = (raw: string) => (raw.trim() !== '' && !raw.startsWith('=') && Number.isFinite(Number(raw)) ? Number(raw) : null);
const num = (x: number) => String(+x.toPrecision(15));

function numberSeries(raws: string[], mode: FillMode): Series | null {
  const nums = raws.map(plainNumber);
  if (!nums.every((n): n is number => n !== null)) return null;
  if (nums.length === 1) return mode === 'series' ? (i) => num(nums[0] + i) : null;
  const step = (nums[nums.length - 1] - nums[0]) / (nums.length - 1);
  return (i) => num(nums[0] + step * i);
}

// Lists that go on by themselves, as in Excel; a name is read without regard to capitals.
const LISTS: string[][] = [
  ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'],
  ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'],
  ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'],
  ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'],
  ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'],
  ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
  ['primero', 'segundo', 'tercero', 'cuarto', 'quinto', 'sexto', 'séptimo', 'octavo', 'noveno', 'décimo'],
  ['t1', 't2', 't3', 't4'],
];
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Writes a list's word with the capitals of the cell it came from. */
function sameCase(word: string, like: string): string {
  if (like === like.toLocaleUpperCase('es') && like !== like.toLocaleLowerCase('es')) return word.toLocaleUpperCase('es');
  if (like[0] === like[0].toLocaleUpperCase('es') && like[0] !== like[0].toLocaleLowerCase('es')) return word[0].toLocaleUpperCase('es') + word.slice(1);
  return word;
}

function listSeries(raws: string[]): Series | null {
  const words = raws.map((r) => r.trim().replace(/\.$/, '').toLocaleLowerCase('es'));
  for (const list of LISTS) {
    const at = words.map((w) => list.indexOf(w));
    if (at.some((i) => i < 0)) continue;
    const step = at.length > 1 ? mod(at[1] - at[0], list.length) || list.length : 1;
    const dot = raws[0].trim().endsWith('.') ? '.' : '';
    return (i) => sameCase(list[mod(at[0] + step * i, list.length)], raws[0].trim()) + dot;
  }
  return null;
}

// Dates typed as Spanish speakers do (15/01/2026, 15-1-26) or as 2026-01-15.
interface Day {
  y: number;
  m: number;
  d: number;
  write(y: number, m: number, d: number): string;
}
const pad = (n: number, like: string) => String(n).padStart(like.length, '0');

function readDay(raw: string): Day | null {
  const s = raw.trim();
  let m = /^(\d{1,2})([/-])(\d{1,2})\2(\d{2}|\d{4})$/.exec(s);
  if (m) {
    const [, dd, sep, mm, yy] = m;
    const y = yy.length === 2 ? (Number(yy) < 30 ? 2000 : 1900) + Number(yy) : Number(yy);
    return { y, m: Number(mm), d: Number(dd), write: (Y, M, D) => `${pad(D, dd)}${sep}${pad(M, mm)}${sep}${yy.length === 2 ? String(Y % 100).padStart(2, '0') : Y}` };
  }
  m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) {
    const [, yy, mm, dd] = m;
    return { y: Number(yy), m: Number(mm), d: Number(dd), write: (Y, M, D) => `${Y}-${pad(M, mm)}-${pad(D, dd)}` };
  }
  return null;
}

function daySeries(raws: string[]): Series | null {
  const days = raws.map(readDay);
  if (!days.every((d): d is Day => !!d)) return null;
  const [a, b] = days;
  const t0 = Date.UTC(a.y, a.m - 1, a.d);
  if (Number.isNaN(t0) || new Date(t0).getUTCDate() !== a.d) return null;
  // A day of a month that is too short for the next months stays at the month's last day.
  const byMonths = (months: number) => (i: number) => {
    const first = new Date(Date.UTC(a.y, a.m - 1 + months * i, 1));
    const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    return a.write(first.getUTCFullYear(), first.getUTCMonth() + 1, Math.min(a.d, last));
  };
  if (b && b.d === a.d && (b.m !== a.m || b.y !== a.y)) return byMonths((b.y - a.y) * 12 + (b.m - a.m));
  const last = days[days.length - 1];
  const step = days.length > 1 ? Math.round((Date.UTC(last.y, last.m - 1, last.d) - t0) / 86_400_000 / (days.length - 1)) : 1;
  return (i) => {
    const t = new Date(t0 + step * i * 86_400_000);
    return a.write(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
  };
}

/** Text with a number in it, at its end or before a last word: Año 1, A01, Lote 3 (b). */
function numberedSeries(raws: string[]): Series | null {
  const parts = raws.map((r) => /^(.*?)(\d+)(\D*)$/.exec(r));
  if (!parts.every((p): p is RegExpExecArray => !!p)) return null;
  const [, head, digits, tail] = parts[0];
  if (!head.trim() && !tail.trim()) return null;
  if (head.startsWith('=') || head.startsWith("'") || parts.some((p) => p[1] !== head || p[3] !== tail)) return null;
  const nums = parts.map((p) => Number(p[2]));
  const step = nums.length > 1 ? (nums[nums.length - 1] - nums[0]) / (nums.length - 1) : 1;
  if (!Number.isInteger(step)) return null;
  return (i) => `${head}${String(Math.abs(nums[0] + step * i)).padStart(digits.length, '0')}${tail}`;
}

/** How a line of cells goes on, or null when its cells are just repeated. */
export function seriesOf(raws: string[], mode: FillMode = 'auto'): Series | null {
  if (mode === 'copy' || mode === 'formats' || !raws.length || raws.some((r) => r.trim() === '' || r.startsWith('='))) return null;
  return numberSeries(raws, mode) ?? daySeries(raws) ?? listSeries(raws) ?? numberedSeries(raws);
}

/**
 * What the cells of `dest` (which holds `src`) become when `src` is stretched over it: every cell
 * of `dest`, as it should be after the fill (cells left empty and plain are left out).
 */
export function fillCells(cells: Record<string, Cell>, src: Rect, dest: Rect, mode: FillMode = 'auto'): Record<string, Cell> {
  const raw = (r: number, c: number) => cells[toKey(r, c)]?.raw ?? '';
  const h = src.r1 - src.r0 + 1, w = src.c1 - src.c0 + 1;
  const vertical = dest.r0 !== src.r0 || dest.r1 !== src.r1;
  // A series per column (filling down or up) or per row (right or left).
  const series = new Map<number, Series | null>();
  const lineOf = (k: number) => {
    if (!series.has(k)) {
      const len = vertical ? h : w;
      const raws = Array.from({ length: len }, (_, i) => (vertical ? raw(src.r0 + i, src.c0 + k) : raw(src.r0 + k, src.c0 + i)));
      series.set(k, seriesOf(raws, mode));
    }
    return series.get(k)!;
  };
  const out: Record<string, Cell> = {};
  for (const key of rectKeys(dest)) {
    const { r: R, c: C } = parseKey(key);
    const prev = cells[key];
    if (R >= src.r0 && R <= src.r1 && C >= src.c0 && C <= src.c1) {
      if (prev) out[key] = prev;
      continue;
    }
    const sr = src.r0 + mod(R - src.r0, h), sc = src.c0 + mod(C - src.c0, w);
    const from = cells[toKey(sr, sc)];
    const s = lineOf(vertical ? C - src.c0 : R - src.r0);
    const text = mode === 'formats' ? prev?.raw ?? '' : s ? s(vertical ? R - src.r0 : C - src.c0) : shiftFormula(from?.raw ?? '', R - sr, C - sc);
    const fmt = mode === 'values' ? prev?.fmt : from?.fmt;
    const cell: Cell = { ...prev, raw: text };
    delete cell.fmt;
    if (fmt) cell.fmt = { ...fmt };
    if (mode !== 'formats' && cell.rich && prev?.raw !== text) delete cell.rich;
    if (mode !== 'formats' && mode !== 'values' && from?.validation) cell.validation = from.validation;
    if (mode !== 'formats') delete cell.cached;
    if (cell.raw !== '' || Object.keys(cell).length > 1) out[key] = cell;
  }
  return out;
}

/** The text of the cells a fill would write, row by row (the fill without formats). */
export function fillTexts(sheet: Sheet, src: Rect, dest: Rect, mode: FillMode = 'auto'): string[][] {
  const cells = fillCells(sheet.cells, src, dest, mode);
  const rows: string[][] = [];
  for (let r = dest.r0; r <= dest.r1; r++) {
    const row: string[] = [];
    for (let c = dest.c0; c <= dest.c1; c++) row.push(cells[toKey(r, c)]?.raw ?? '');
    rows.push(row);
  }
  return rows;
}

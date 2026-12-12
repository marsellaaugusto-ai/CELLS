import { parseKey, toKey } from '../model/address';
import type { Sheet } from '../model/types';
import { parseUnit, type Unit } from './units';

// Units written in a column's header, as engineers write them: "Carga [kN]", "Luz (m)",
// "Tensión en MPa". The numbers under that header take its unit when they have none of their
// own, so a book that never set a unit on a cell is still checked. A header is weaker evidence
// than a unit set on purpose: it only catches sums and comparisons of different quantities (kN
// added to m), not a formula whose result has another unit, nor the cosine of a time (an
// example may well mean ω = 1 rad/s).

// "[kN]" anywhere at the end; "(m)" only after a space, so "Alumno(s)" is not seconds.
const BRACKETS = /(?:\[|\s\()\s*([^[\]()]+?)\s*[\])]\s*$/;
const EN = /\ben\s+([^\s,;]+)\s*$/i;

const isText = (raw: string | undefined) => !!raw && !raw.startsWith('=') && raw.trim() !== '' && !Number.isFinite(Number(raw.replace(',', '.')));

/** The unit a header names, or null ("Carga [kN]" → kN; "Notas (opcional)" → null). */
export function unitInHeader(text: string): Unit | null {
  const m = BRACKETS.exec(text) ?? EN.exec(text);
  if (!m) return null;
  const u = parseUnit(m[1]);
  return u && u.label ? { ...u, fromHeader: true } : null;
}

/** For one sheet: the header unit of a cell (numbers and formulas only), or null. */
export function headerUnits(sheet: Sheet): (key: string) => Unit | null {
  // The header of a cell is the nearest text above it in its column, within this many rows.
  const REACH = 400;
  const memo = new Map<string, Unit | null>();
  const byHeader = new Map<string, Unit | null>();
  return (key: string) => {
    if (memo.has(key)) return memo.get(key)!;
    let unit: Unit | null = null;
    if (!isText(sheet.cells[key]?.raw)) {
      const { r, c } = parseKey(key);
      for (let rr = r - 1; rr >= Math.max(0, r - REACH); rr--) {
        const k = toKey(rr, c);
        const raw = sheet.cells[k]?.raw;
        if (!isText(raw)) continue;
        if (!byHeader.has(k)) byHeader.set(k, unitInHeader(raw!));
        unit = byHeader.get(k)!;
        break;
      }
    }
    memo.set(key, unit);
    return unit;
  };
}

/** True when any header of the book names a unit (so units are worth working out). */
export function hasHeaderUnits(sheets: Sheet[]): boolean {
  return sheets.some((s) => Object.values(s.cells).some((c) => isText(c.raw) && (BRACKETS.test(c.raw) || EN.test(c.raw)) && !!unitInHeader(c.raw)));
}

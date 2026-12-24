// The range a number of the diagram moves in (dragging it, or when it oscillates), changed by
// hand and kept in this browser by cell. Without one, the diagram's own range is used.

export interface ParamRange {
  min: number;
  max: number;
  step: number;
}

const KEY = 'cells:rangos-esquema';

function readAll(): Record<string, ParamRange> {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return v && typeof v === 'object' ? v : {};
  } catch {
    return {};
  }
}

/** The ranges typed for each number, by cell ("sheetId!B4"). */
export function readRanges(): Record<string, ParamRange> {
  return readAll();
}

export function saveRange(cell: string, r: ParamRange | null) {
  const all = readAll();
  if (r) all[cell] = r;
  else delete all[cell];
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    // Private mode: it lasts until the page is closed.
  }
}

/** Reads a number as it is typed here: "1.234,5", "1234.5", "-3", "2e3". */
export function readNumber(text: string): number | null {
  let t = text.trim().replace(/\s/g, '');
  if (!t) return null;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const x = Number(t);
  return Number.isFinite(x) ? x : null;
}

/** What is wrong with a range, in words for the person, or null when it is fine. */
export function rangeProblem(min: number | null, max: number | null, step: number | null): string | null {
  if (min === null || max === null || step === null) return 'Escribí tres números: mínimo, máximo y paso.';
  if (!(max > min)) return 'El máximo tiene que ser mayor que el mínimo.';
  if (!(step > 0)) return 'El paso tiene que ser mayor que cero.';
  if ((max - min) / step > 100000) return 'Con ese paso hay demasiados valores: elegí un paso más grande.';
  return null;
}

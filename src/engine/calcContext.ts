// What the calculus functions (calcFunctions.ts) need from the recalculation that runs them:
// the cells their expressions name (=DERIVAR("A1·x²"; 2) reads A1 on the formula's sheet), and
// a place to leave what they noticed (a corner, a jump, a divergent integral), shown on the cell.

import type { Value } from '../model/types';

type Reader = (ref: string) => Value;

let cell = '';
let read: Reader = () => null;
let notes = new Map<string, string>();

/** Runs a recalculation; gives what it returns and the notes left on each cell ("sheetId!A1"). */
export function withCalcNotes<T>(run: () => T): { result: T; notes: Map<string, string> } {
  const before = { cell, read, notes };
  notes = new Map();
  try {
    const result = run();
    return { result, notes };
  } finally {
    ({ cell, read, notes } = before);
  }
}

/** The cell being calculated and how to read a cell of its sheet by address. */
export function calcCell(id: string, reader: Reader) {
  cell = id;
  read = reader;
  notes.delete(id);
}

/** A cell of the formula's sheet as a number (NaN when it isn't one). */
export function cellNumber(ref: string): number {
  const v = read(ref);
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(',', '.'));
    return Number.isFinite(n) ? n : NaN;
  }
  return NaN;
}

/** Leaves a note on the cell being calculated. */
export function calcNote(text: string) {
  if (!cell || !text) return;
  const old = notes.get(cell);
  notes.set(cell, old ? `${old}\n${text}` : text);
}

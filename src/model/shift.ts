// Moving a formula to another cell, as spreadsheets do when copying, pasting or filling: its
// relative references follow (=A1+1 copied one row down is =A2+1) and the ones with $ stay
// ($A$1, $A1, A$1). A reference pushed off the sheet becomes #REF!.

import { colName } from './address';

const MAX_COL = 16383; // XFD
const MAX_ROW = 1048575;

function colIndex(letters: string): number {
  let c = 0;
  for (const ch of letters.toUpperCase()) c = c * 26 + (ch.charCodeAt(0) - 64);
  return c - 1;
}

/**
 * A cell reference inside a formula: optional $ before the column and the row, not part of a
 * longer name (LOG10, IM.POT, _x1) and not a function call (ATAN2( ).
 */
const REF = /(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?![A-Za-z0-9_.(!])/y;

/** The formula with its relative references moved by dr rows and dc columns. */
export function shiftFormula(raw: string, dr: number, dc: number): string {
  if (!raw.startsWith('=') || (dr === 0 && dc === 0)) return raw;
  let out = '';
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    // Text in quotes and quoted sheet names are copied as they are.
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < raw.length && !(raw[j] === ch && raw[j + 1] !== ch)) j += raw[j] === ch ? 2 : 1;
      out += raw.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    const prev = raw[i - 1] ?? '';
    if (/[A-Za-z$]/.test(ch) && !/[A-Za-z0-9_.]/.test(prev)) {
      REF.lastIndex = i;
      const m = REF.exec(raw);
      if (m) {
        const [whole, colAbs, letters, rowAbs, digits] = m;
        const c = colIndex(letters) + (colAbs ? 0 : dc);
        const r = Number(digits) - 1 + (rowAbs ? 0 : dr);
        out += c < 0 || r < 0 || c > MAX_COL || r > MAX_ROW ? '#REF!' : `${colAbs}${colName(c)}${rowAbs}${r + 1}`;
        i += whole.length;
        continue;
      }
      // A name (a function, a sheet): copied whole, so its digits aren't read as a row.
      let j = i;
      while (j < raw.length && /[A-Za-z0-9_.$]/.test(raw[j])) j++;
      out += raw.slice(i, j);
      i = j;
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

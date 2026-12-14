// F4 while writing a formula: the reference at the caret goes A1 → $A$1 → A$1 → $A1 → A1, as in
// every spreadsheet. A range (A1:B2) changes both ends together.

const REF = /(\$?)([A-Za-z]{1,3})(\$?)(\d+)/g;
const NEXT: Record<string, [boolean, boolean]> = {
  // [column fixed, row fixed] → the next pair.
  'false,false': [true, true],
  'true,true': [false, true],
  'false,true': [true, false],
  'true,false': [false, false],
};

/** The text with the reference(s) at `caret` cycled, and where the caret goes; null when there is none. */
export function cycleRef(text: string, caret: number): { text: string; caret: number } | null {
  // The reference (or range) that touches the caret, outside strings.
  const span = /(\$?[A-Za-z]{1,3}\$?\d+)(:\$?[A-Za-z]{1,3}\$?\d+)?/g;
  let quotes = 0;
  for (let m: RegExpExecArray | null; (m = span.exec(text)); ) {
    for (let i = 0; i < m.index; i++) if (text[i] === '"') quotes++;
    const inString = quotes % 2 === 1;
    quotes = 0;
    const start = m.index, end = m.index + m[0].length;
    // Part of a longer word (a function name like LOG10, or a sheet name): not a reference.
    if (inString || /[A-Za-z0-9_.]/.test(text[start - 1] ?? '') || /[A-Za-z0-9_(]/.test(text[end] ?? '')) continue;
    if (caret < start || caret > end) continue;
    const first = /(\$?)[A-Za-z]{1,3}(\$?)\d+/.exec(m[0])!;
    const [col, row] = NEXT[`${first[1] === '$'},${first[2] === '$'}`];
    const changed = m[0].replace(REF, (_all, _c, letters: string, _r, digits: string) => `${col ? '$' : ''}${letters}${row ? '$' : ''}${digits}`);
    return { text: text.slice(0, start) + changed + text.slice(end), caret: start + changed.length };
  }
  return null;
}

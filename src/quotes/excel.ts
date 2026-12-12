// Excel has no COTIZACION nor ENLACE: a cell that uses them goes to the file as its value, with
// a note that keeps the formula, so opening the file again in Cells brings the formula back.

const NOTE_TAIL = 'Valor traído por Cells (de internet o de otro libro: Datos → Fuentes). Al abrir el archivo en Cells vuelve la fórmula.';
/** What files written by Cells 3.0 say. */
const OLD_TAILS = ['Valor traído de internet por Cells (Datos → Fuentes). Al abrir el archivo en Cells vuelve la fórmula.'];

export const usesQuote = (raw: string) => raw.startsWith('=') && /\b(COTIZACION|QUOTE|ENLACE|BOOKLINK)\s*\(/i.test(raw);

/** The note that goes with the value (after any note the cell already had). */
export function quoteNote(raw: string, note?: string): string {
  return [raw, NOTE_TAIL, note].filter(Boolean).join('\n');
}

/** From a note written by quoteNote: the formula and what else the note said. */
export function fromQuoteNote(note: string): { raw: string; note?: string } | null {
  const [first, second, ...rest] = note.split('\n');
  if (!usesQuote(first) || (second !== NOTE_TAIL && !OLD_TAILS.includes(second))) return null;
  const left = rest.join('\n');
  return { raw: first, ...(left ? { note: left } : {}) };
}

import { useState } from 'react';
import type { Rect } from '../model/address';
import { fromBlocks, parseSelection, selectionLabel, type Selection } from './selection';

// The name box, left of the formula bar (as in Excel and Google Sheets): it shows what is
// selected, every block of it ("A1, C1:E3"), and selects what is typed there: "B2:D10",
// "C:E", "3:5", several separated by commas, or a range's name.

interface Props {
  sel: Selection;
  rows: number;
  cols: number;
  /** Named ranges of the book: name → reference ("'Hoja 1'!$D$2:$D$9"). */
  names?: Record<string, string>;
  select(s: Selection): void;
  notify(text: string): void;
  /** Back to the sheet after choosing. */
  done(): void;
}

export function NameBox({ sel, rows, cols, names, select, notify, done }: Props) {
  const [typing, setTyping] = useState<string | null>(null);
  const label = selectionLabel(sel, rows, cols);

  const go = (text: string) => {
    const named = Object.entries(names ?? {}).find(([n]) => n.toLowerCase() === text.trim().toLowerCase());
    // A name's reference without its sheet ("'Hoja 1'!$D$2:$D$9" → D2:D9).
    const ref = named ? named[1].slice(named[1].lastIndexOf('!') + 1) : text;
    const blocks: Rect[] | null = parseSelection(ref, rows, cols);
    if (!blocks) return notify(`No entiendo «${text}». Probá con B2, B2:D10, C:E, 3:5 o varios separados por comas.`);
    select(fromBlocks(blocks));
    done();
  };

  return (
    <input
      className="addr"
      aria-label="Cuadro de nombre: celda o rango seleccionado"
      title="Celda o rango seleccionado. Escribí uno (B2:D10, C:E, 3:5, o varios con comas) y Enter para seleccionarlo."
      value={typing ?? label}
      spellCheck={false}
      onFocus={(e) => {
        setTyping(label);
        e.currentTarget.select();
      }}
      onChange={(e) => setTyping(e.target.value)}
      onBlur={() => setTyping(null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (typing !== null && typing.trim() && typing !== label) go(typing);
          else done();
          setTyping(null);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          setTyping(null);
          done();
        }
      }}
    />
  );
}

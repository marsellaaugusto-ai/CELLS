import { useState } from 'react';
import type { Rect } from '../model/address';
import { rectLabel, rectOf } from '../model/address';
import { parseRef } from '../engine/evaluate';
import { absoluteRef, validName } from '../links/read';
import { blocksOf, fromBlocks, parseSelection, selectionLabel, type Selection } from './selection';

// The name box, left of the formula bar (as in Excel and Google Sheets): it shows what is
// selected, every block of it ("A1, C1:E3"), and selects what is typed there: "B2:D10",
// "C:E", "3:5", several separated by commas, or a range's name. A new name typed there names
// what is selected (as in Excel), so other formulas and other books (ENLACE) can use it.

interface Props {
  sel: Selection;
  rows: number;
  cols: number;
  /** Named ranges of the book: name → reference ("'Hoja 1'!$D$2:$D$9"). */
  names?: Record<string, string>;
  sheetName: string;
  /** Selects on a sheet (by name; null: this one). */
  select(s: Selection, sheetName?: string | null): void;
  defineName(name: string, ref: string): void;
  notify(text: string): void;
  /** Back to the sheet after choosing. */
  done(): void;
}

/** The name whose range is exactly this block of this sheet, if any. */
function nameOf(names: Record<string, string> | undefined, sheetName: string, block: Rect): string | null {
  for (const [n, ref] of Object.entries(names ?? {})) {
    const r = parseRef(ref);
    if (!r || r.sheet.toLowerCase() !== sheetName.toLowerCase()) continue;
    const [a, b] = 'from' in r ? [r.from, r.to] : [r, r];
    if (a.row - 1 === block.r0 && a.col - 1 === block.c0 && b.row - 1 === block.r1 && b.col - 1 === block.c1) return n;
  }
  return null;
}

export function NameBox({ sel, rows, cols, names, sheetName, select, defineName, notify, done }: Props) {
  const [typing, setTyping] = useState<string | null>(null);
  const single = blocksOf(sel).length === 1;
  const label = (single && nameOf(names, sheetName, rectOf(sel.anchor, sel.focus))) || selectionLabel(sel, rows, cols);

  const go = (text: string) => {
    const named = Object.entries(names ?? {}).find(([n]) => n.toLowerCase() === text.trim().toLowerCase());
    if (named) {
      const r = parseRef(named[1]);
      if (!r) return notify(`El nombre «${named[0]}» no apunta a celdas.`);
      const [a, b] = 'from' in r ? [r.from, r.to] : [r, r];
      select(fromBlocks([{ r0: a.row - 1, c0: a.col - 1, r1: b.row - 1, c1: b.col - 1 }]), r.sheet);
      return done();
    }
    const blocks: Rect[] | null = parseSelection(text, rows, cols);
    if (blocks) {
      select(fromBlocks(blocks));
      return done();
    }
    const name = text.trim();
    if (validName(name)) {
      // A new name: it names the block selected now.
      const b = rectOf(sel.anchor, sel.focus);
      defineName(name, absoluteRef(sheetName, b.r0, b.c0, b.r1, b.c1));
      notify(`${rectLabel(b)} se llama ahora «${name}». Otro libro lo usa con =ENLACE("libro"; "${name}").`);
      return done();
    }
    notify(`No entiendo «${text}». Probá con B2, B2:D10, C:E, 3:5, varios separados por comas, o un nombre nuevo para la selección.`);
  };

  return (
    <input
      className="addr"
      aria-label="Cuadro de nombre: celda o rango seleccionado"
      title="Celda o rango seleccionado. Escribí uno (B2:D10, C:E, 3:5, o varios con comas) y Enter para seleccionarlo, o un nombre nuevo para nombrar la selección."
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

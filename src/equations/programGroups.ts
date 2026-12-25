// A cell that calls one of the book's programs (=COLLATZ(A1)) is a card with motor-esquemas' «group»
// facet: its right-click menu opens the program inside it, drawn as «Ver en R4» draws it, with the
// run of that cell's own arguments.

import type { DatosEscena } from '../vendor/motor-esquemas';
import type { Value, Workbook } from '../model/types';
import { EXTRA_FUNCTIONS } from '../engine/functions';
import { programFunctions } from '../programs/functions';
import { programScene } from '../programs/motorScene';
import { runProgram } from '../programs/run';
import type { PValue } from '../programs/types';
import { parseKey, toKey } from '../model/address';
import { walk, type Node } from './parse';
import type { DiagramCells } from './motor';

/** The engine's group facet (its type isn't exported by the engine's index). */
export type ProgramGroup = NonNullable<DatosEscena['tarjetas'][number]['grupo']>;

/** An argument's value, when it is a number, a text or a cell (or a range) of the sheet; else undefined. */
function argValue(n: Node, sheetId: string, wb: Workbook, computed: Record<string, Record<string, Value>>): PValue | undefined {
  const sheetOf = (name?: string) => (name ? wb.sheets.find((s) => s.name === name)?.id : sheetId);
  switch (n.t) {
    case 'num': return n.v;
    case 'str': return n.v;
    case 'neg': {
      const x = argValue(n.a, sheetId, wb, computed);
      return typeof x === 'number' ? -x : undefined;
    }
    case 'ref': {
      const s = sheetOf(n.sheet);
      return s ? computed[s]?.[n.key] ?? null : undefined;
    }
    case 'range': {
      const s = sheetOf(n.sheet);
      if (!s) return undefined;
      const a = parseKey(n.from), b = parseKey(n.to);
      const rows: Value[][] = [];
      for (let r = Math.min(a.r, b.r); r <= Math.max(a.r, b.r); r++) {
        const row: Value[] = [];
        for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++) row.push(computed[s]?.[toKey(r, c)] ?? null);
        rows.push(row);
      }
      return rows;
    }
    default:
      return undefined;
  }
}

/** The program of the book that a formula's tree calls (the first one); null when it calls none. */
export function calledProgram(wb: Workbook, formula: unknown): string | null {
  if (!formula || !wb.programs?.length) return null;
  const names = new Set(wb.programs.map((p) => p.name.toUpperCase()));
  for (const n of walk(formula as Node)) if (n.t === 'fn' && names.has(n.f.toUpperCase())) return n.f.toUpperCase();
  return null;
}

/** The group facet of the cards in `opened` (by the engine's id) whose formula calls a program: it is run again, so only for those. */
export function programGroups(wb: Workbook, computed: Record<string, Record<string, Value>>, cells: DiagramCells, opened: readonly string[]): Record<string, ProgramGroup> {
  const programs = new Map((wb.programs ?? []).map((p) => [p.name.toUpperCase(), p]));
  if (!programs.size || !opened.length) return {};
  const functions = { ...EXTRA_FUNCTIONS, ...programFunctions(wb.programs, EXTRA_FUNCTIONS) };
  const out: Record<string, ProgramGroup> = {};
  for (const c of cells.celdas) {
    if (!c.formula || !opened.includes(`${c.hoja}!${c.clave}`)) continue;
    for (const n of walk(c.formula as Node)) {
      if (n.t !== 'fn') continue;
      const p = programs.get(n.f.toUpperCase());
      if (!p) continue;
      const args = n.args.map((a) => argValue(a, c.hoja, wb, computed));
      if (args.some((a) => a === undefined)) continue; // an argument it can't read: no group
      const run = runProgram(p, args as PValue[], { functions, trace: true, deadline: performance.now() + 500 });
      // without the canvas positions: beside a card (maybe top to bottom) the engine lays it out
      out[`${c.hoja}!${c.clave}`] = { nombre: p.name, escena: { ...programScene(p, run), posiciones: undefined } };
      break; // one program per card
    }
  }
  return out;
}

import type { Sheet } from '../model/types';
import { spillKeys } from '../engine/spill';
import { RUN_ANY } from './names';
import type { Program } from './types';

// Excel has no programs. A cell that calls one goes to the file as its value (a spilled matrix
// as its values), with a note that keeps the formula, and the programs themselves go into a
// sheet Excel keeps hidden. Opening the file again in Cells brings everything back.

/** The hidden sheet that carries the programs. */
export const PROGRAM_SHEET = '_CellsProgramas';
const HEADER = 'Cells: programas de este libro (Programas). No editar.';
/** Excel holds at most 32,767 characters in a cell. */
const CHUNK = 30_000;

const NOTE_TAIL = 'Valor calculado por un programa de Cells (Programas). Al abrir el archivo en Cells vuelve la fórmula.';

export interface ProgramPayload {
  v: 1;
  programs: Program[];
  /** The matrices programs spilled, by sheet name and anchor: [rows, cols]. */
  spills?: Record<string, Record<string, [number, number]>>;
}

/** The book's program function names, PROGRAMA included. */
export function programNames(programs: Program[] | undefined): Set<string> {
  return new Set([...(programs ?? []).map((p) => p.name.toUpperCase()), RUN_ANY]);
}

/** Does this formula call a program? */
export function callsProgram(raw: string, names: Set<string>): boolean {
  if (!raw.startsWith('=')) return false;
  for (const m of raw.matchAll(/([A-Za-z_][A-Za-z0-9_.]*)\s*\(/g)) if (names.has(m[1].toUpperCase())) return true;
  return false;
}

export function programNote(raw: string, note?: string): string {
  return [raw, NOTE_TAIL, note].filter(Boolean).join('\n');
}

/** From a note written by programNote: the formula and what else the note said. */
export function fromProgramNote(note: string): { raw: string; note?: string } | null {
  const [first, second, ...rest] = note.split('\n');
  if (!first?.startsWith('=') || second !== NOTE_TAIL) return null;
  const left = rest.join('\n');
  return { raw: first, ...(left ? { note: left } : {}) };
}

/** The texts to write down column A of the hidden sheet. */
export function payloadCells(p: ProgramPayload): string[] {
  const json = JSON.stringify(p);
  const out = [HEADER];
  for (let i = 0; i < json.length; i += CHUNK) out.push(json.slice(i, i + CHUNK));
  return out;
}

/** Back from column A of the hidden sheet; null if it isn't Cells' or can't be read. */
export function readPayload(texts: string[]): ProgramPayload | null {
  if (texts[0] !== HEADER) return null;
  try {
    const p = JSON.parse(texts.slice(1).join('')) as ProgramPayload;
    return p && p.v === 1 && Array.isArray(p.programs) ? p : null;
  } catch {
    return null;
  }
}

/** The values a program spilled came back as plain values: empty them, so it spills again. */
export function clearProgramSpills(sheets: Sheet[], spills: ProgramPayload['spills']) {
  for (const sheet of sheets) {
    const mine = spills?.[sheet.name];
    if (!mine) continue;
    for (const [anchor, [rows, cols]] of Object.entries(mine)) {
      if (!sheet.cells[anchor]?.raw.startsWith('=')) continue;
      for (const k of spillKeys(anchor, { rows, cols }).slice(1)) {
        const c = sheet.cells[k];
        if (!c) continue;
        if (c.fmt || c.note) sheet.cells[k] = { ...c, raw: '' };
        else delete sheet.cells[k];
      }
    }
  }
}

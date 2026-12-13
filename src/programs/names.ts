import FormulaParser from 'fast-formula-parser';
import { SPANISH_FUNCTIONS } from '../engine/translate';
import { ALL_FUNCTIONS } from '../engine/functionCatalog';
import { EXTRA_FUNCTIONS } from '../engine/functions';
import type { Program } from './types';

// A program's name is the name of its sheet function, so it can't be taken by a function of the
// sheet, look like a cell, or repeat another program's.

/** The function that runs any program by its name: =PROGRAMA("COLLATZ"; A1). */
export const RUN_ANY = 'PROGRAMA';

let taken: Set<string> | null = null;
function takenNames(): Set<string> {
  if (taken) return taken;
  const engine = new FormulaParser({}) as unknown as { functions?: object; funsNeedContext?: object; funsPreserveRef?: object };
  taken = new Set(
    [
      ...Object.keys(SPANISH_FUNCTIONS),
      ...Object.values(SPANISH_FUNCTIONS),
      ...ALL_FUNCTIONS.map((f) => f.name),
      ...Object.keys(EXTRA_FUNCTIONS),
      ...Object.keys(engine.functions ?? {}),
      ...Object.keys(engine.funsNeedContext ?? {}),
      ...Object.keys(engine.funsPreserveRef ?? {}),
      RUN_ANY,
      'PROGRAM',
    ].map((n) => n.toUpperCase()),
  );
  return taken;
}

/** A name written by hand, the way it is kept: capitals, no spaces or accents. */
export function tidyName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .toUpperCase();
}

/** Why this can't be the program's name, or null when it can. */
export function programNameProblem(name: string, programs: Program[], selfId?: string): string | null {
  if (!name) return 'Falta el nombre';
  if (!/^[A-Z_][A-Z0-9_]*(\.[A-Z0-9_]+)*$/.test(name)) return 'Usá letras sin acentos, números, _ y puntos, empezando con una letra';
  if (/^[A-Z]{1,3}\d+$/.test(name)) return `${name} se lee como una celda`;
  if (takenNames().has(name)) return `${name} ya es una función de la hoja`;
  if (programs.some((p) => p.id !== selfId && p.name.toUpperCase() === name)) return `Ya hay un programa ${name}`;
  return null;
}

/** A free name like the one given: COLLATZ, COLLATZ2, COLLATZ3… */
export function freeName(base: string, programs: Program[]): string {
  const b = tidyName(base) || 'PROGRAMA1';
  if (!programNameProblem(b, programs)) return b;
  for (let i = 2; ; i++) if (!programNameProblem(`${b}${i}`, programs)) return `${b}${i}`;
}

/** A function of the sheet (SENO, IM.CONJUGADA, REDONDEAR…), written in any case. */
export function isFunctionName(name: string): boolean {
  return takenNames().has(name.trim().toUpperCase());
}

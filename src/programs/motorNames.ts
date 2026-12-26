// What a text means when it is typed in motor-esquemas' node editor, for Cells: its name, its
// formula as the sheet's reader takes it, and the values as text. Pure.

import type { Elemento, Fraccion, ValorCalculo } from '../vendor/motor-esquemas';
import { esFraccion, textoDeFraccion } from '../vendor/motor-esquemas';
import { complexValue, parseComplex } from '../engine/complex';

const NAMED = /^\s*([A-Za-z_À-ɏ][\w.À-ɏ]*)\s*=(?!=)([\s\S]*)$/;

/** «y = 2*x» → y and 2*x; without a name, the text itself. */
export function splitNamed(text: string): { name: string | null; formula: string } {
  const m = NAMED.exec(text);
  return m ? { name: m[1], formula: m[2].trim() } : { name: null, formula: text.trim() };
}

const SIGNS: Record<string, string> = { '·': '*', '×': '*', '−': '-', '≤': '<=', '≥': '>=', '≠': '<>' };

/** [6; 7,5] or [1 2; 3 4], as the engine writes its lists, in braces: {6;7.5}, {1,2;3,4}. */
const list = (inside: string) =>
  `{${inside.split(';').map((r) => r.trim().replace(/(\d),(\d)/g, '$1.$2').replace(/\s+/g, ',').replace(/,{2,}/g, ',')).join(';')}}`;

/** What the engine's editor writes (2·x, n ≤ 1, [6; 7; 27]) as the sheet's reader takes it; what is between quotes stays. */
export const cellsText = (text: string): string =>
  text
    .split(/("[^"]*")/)
    .map((s, i) => (i % 2 ? s : s.replace(/[·×−≤≥≠]/g, (c) => SIGNS[c]).replace(/\[([^[\]]*)\]/g, (_, x: string) => list(x))))
    .join('');

/** A complex number written without quotes (3+4i); null when it isn't one (a lone «i» is a name). */
export function complexTyped(text: string): { re: number; im: number } | null {
  const z = /\d/.test(text) ? parseComplex(text.replace(/\s+/g, '')) : null;
  return z && z.im !== 0 ? { re: z.re, im: z.im } : null;
}

/** A formula typed there, to keep in Cells: a complex number goes between quotes. */
export function typedFormula(text: string): string {
  const f = cellsText(text.trim());
  return complexTyped(f) ? `"${f.replace(/\s+/g, '')}"` : f;
}

/** The parts of «tramos(v₁; c₁; …; si no)», at its own semicolons; null when it isn't one. */
export function casesText(formula: string): string[] | null {
  const m = /^tramos\(([\s\S]*)\)$/.exec(formula.trim());
  if (!m) return null;
  const out = [''];
  let depth = 0, quoted = false;
  for (const ch of m[1]) {
    if (ch === '"') quoted = !quoted;
    if (!quoted && '({['.includes(ch)) depth++;
    if (!quoted && ')}]'.includes(ch)) depth--;
    if (ch === ';' && !depth && !quoted) out.push('');
    else out[out.length - 1] += ch;
  }
  return out.map((s) => s.trim());
}

/** A trial value set in the engine's menu, as an input's sample is written in Cells. */
export function sampleOf(v: ValorCalculo | undefined): string {
  if (v === undefined) return '';
  if (typeof v === 'number') return String(v).replace('.', ',');
  if (typeof v === 'boolean') return v ? 'VERDADERO' : 'FALSO';
  if (typeof v === 'string') return v;
  // (inside braces the sheet takes numbers and texts: a complex number or a fraction is its text)
  const item = (x: Elemento) => (typeof x === 'number' ? String(x) : `"${typeof x === 'string' ? x : esFraccion(x) ? textoDeFraccion(x).replace('−', '-') : complexValue(x)}"`);
  if (Array.isArray(v)) return `{${(v as (Elemento | Elemento[])[]).map((r) => (Array.isArray(r) ? r.map(item).join(',') : item(r))).join(';')}}`;
  if (esFraccion(v)) return `=${textoDeFraccion(v).replace('−', '-')}`;
  return String(complexValue(v));
}

/** The text an exact calculation writes, 37/32 or a whole number too long for a double, as the engine's fraction. */
export function fractionOf(text: string): Fraccion | null {
  const m = /^(-?\d+)(?:\/(\d+))?$/.exec(text);
  return m ? { num: m[1], den: m[2] ?? '1' } : null;
}

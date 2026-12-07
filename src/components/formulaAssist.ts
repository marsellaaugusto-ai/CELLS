// What the formula editor offers while a formula is typed, worked out from the text and the
// caret alone (the component is FormulaAssist.tsx):
//   • the function names that start with the word being typed: =SU → SUMA, SUMAR.SI, SUMAPRODUCTO…
//   • inside a call, the function's arguments with the one the caret is in: SI(prueba_lógica; …)
// Nothing is offered outside a formula, inside a "text" or after a sheet name.

import { ALL_FUNCTIONS, functionInfo, plain, type FunctionInfo } from '../engine/functionCatalog';

const WORD = /[A-Za-zÁÉÍÓÚÜÑáéíóúüñ_][A-Za-z0-9ÁÉÍÓÚÜÑáéíóúüñ_.]*$/;

/** Whether position `i` of a formula is inside a "text" (an odd number of quotes before it). */
function inString(text: string, i: number): boolean {
  let open = false;
  for (let k = 0; k < i; k++) if (text[k] === '"') open = !open;
  return open;
}

/** The function name being typed right before the caret, and where it starts; null when none is. */
export function wordAt(text: string, caret: number): { word: string; start: number } | null {
  if (!text.startsWith('=') || inString(text, caret)) return null;
  const before = text.slice(0, caret);
  const m = WORD.exec(before);
  if (!m) return null;
  const start = caret - m[0].length;
  // Only where a value may start: after =, an operator, ( or a separator. Not after a sheet name (Hoja1!A…).
  const prev = before.slice(0, start).trimEnd().slice(-1);
  if (!prev || !'=(;,+-*/^&<>'.includes(prev)) return null;
  // A cell reference (A1, $B$2, AB12) is not a function being named.
  if (/^\$?[A-Za-z]{1,3}\$?\d+$/.test(m[0])) return null;
  // Already a call: the caret right after SUMA in SUMA( isn't asking for a name.
  if (text[caret] === '(') return null;
  return { word: m[0], start };
}

/** Up to `limit` functions whose name starts with the word (accents and case aside), the common ones first. */
export function suggestions(word: string, limit = 8): FunctionInfo[] {
  const w = plain(word);
  if (!w) return [];
  const starts = ALL_FUNCTIONS.filter((f) => plain(f.name).startsWith(w));
  // An exact name isn't news unless longer ones share it (SI → SI, SI.ERROR, SI.CONJUNTO).
  if (starts.length === 1 && plain(starts[0].name) === w) return [];
  return starts.slice(0, limit);
}

/** The innermost call the caret is in, and which of its arguments (from 0). */
export function callAt(text: string, caret: number): { info: FunctionInfo; name: string; arg: number } | null {
  if (!text.startsWith('=')) return null;
  const stack: { name: string; arg: number }[] = [];
  let str = false;
  for (let i = 1; i < caret; i++) {
    const ch = text[i];
    if (ch === '"') str = !str;
    if (str) continue;
    if (ch === '(') {
      const m = WORD.exec(text.slice(0, i));
      stack.push({ name: m ? m[0] : '', arg: 0 });
    } else if (ch === ')') stack.pop();
    else if ((ch === ';' || ch === ',') && stack.length) stack[stack.length - 1].arg++;
  }
  for (let k = stack.length - 1; k >= 0; k--) {
    const info = stack[k].name && functionInfo(stack[k].name);
    if (info) return { info, name: stack[k].name.toUpperCase(), arg: stack[k].arg };
    // Plain parentheses, (A1 + B1), belong to the call around them.
    if (stack[k].name) return null;
  }
  return null;
}

/** The text with the word at the caret replaced by NAME( , and where the caret goes. */
export function accept(text: string, caret: number, name: string): { text: string; caret: number } {
  const w = wordAt(text, caret);
  const start = w ? w.start : caret;
  const call = `${name}(`;
  // A function without arguments is complete at once: =HOY().
  const closed = functionInfo(name)?.args === '' ? `${call})` : call;
  return { text: text.slice(0, start) + closed + text.slice(caret), caret: start + closed.length };
}

/** The arguments split for display, with the one at `arg` marked (the last one stays marked on a "…"). */
export function argParts(args: string, arg: number): { text: string; on: boolean }[] {
  const parts = args.split(';').map((a) => a.trim()).filter(Boolean);
  const repeat = parts.length && parts[parts.length - 1] === '…';
  const last = repeat ? parts.length - 2 : parts.length - 1;
  const on = Math.min(arg, Math.max(0, last));
  return parts.map((text, i) => ({ text, on: i === on && !(i === parts.length - 1 && repeat) }));
}

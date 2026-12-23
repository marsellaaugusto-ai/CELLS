// The notation of the diagram: functions as a textbook writes them, or as the cell does
// («Como en el libro / Como en la planilla»). Kept in this browser, like the zones.

import type { TexStyle } from '../notation/tex';

const KEY = 'cells:notacion-esquema';
const listeners = new Set<() => void>();

function read(): TexStyle {
  try {
    return localStorage.getItem(KEY) === 'planilla' ? 'planilla' : 'libro';
  } catch {
    return 'libro';
  }
}

let current: TexStyle = read();

export const texStyle = () => current;

export function setTexStyle(style: TexStyle) {
  current = style;
  try {
    localStorage.setItem(KEY, style);
  } catch {
    // A browser that keeps nothing: the choice lasts while the page is open.
  }
  listeners.forEach((f) => f());
}

export function subscribeTexStyle(f: () => void) {
  listeners.add(f);
  return () => listeners.delete(f);
}

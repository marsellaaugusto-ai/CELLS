import type { Finding, Severity } from '../equations/audit';
import type { Sheet } from '../model/types';

// The semáforo: the whole sheet painted by what the audit says of each cell. Red where an error
// starts, amber where something looks wrong, blue for notes, and green for the formulas the
// audit went through and found nothing to say about. One look tells where to start checking.

export type Light = 'error' | 'warn' | 'info' | 'ok';

export interface Lamp {
  light: Light;
  /** The titles of the findings on the cell, worst first. */
  why: string[];
}

const RANK: Record<Light, number> = { error: 0, warn: 1, info: 2, ok: 3 };

/** The light of each cell of one sheet: its worst finding, or green for a clean formula. */
export function semaphore(sheet: Sheet, findings: readonly Finding[]): Map<string, Lamp> {
  const out = new Map<string, Lamp>();
  const put = (key: string, s: Severity, title: string) => {
    const prev = out.get(key);
    if (!prev) out.set(key, { light: s, why: [title] });
    else if (RANK[s] < RANK[prev.light]) out.set(key, { light: s, why: [title, ...prev.why] });
    else if (!prev.why.includes(title)) prev.why.push(title);
  };
  for (const f of findings) {
    if (f.sheetId !== sheet.id) continue;
    put(f.key, f.severity, f.title);
    for (const k of f.more ?? []) put(k, f.severity, f.title);
  }
  for (const [key, cell] of Object.entries(sheet.cells)) {
    if (!out.has(key) && cell.raw.length > 1 && cell.raw.startsWith('=')) out.set(key, { light: 'ok', why: [] });
  }
  return out;
}

/** How many cells have each light, for the legend. */
export function lightCounts(lights: ReadonlyMap<string, Lamp>): Record<Light, number> {
  const n: Record<Light, number> = { error: 0, warn: 0, info: 0, ok: 0 };
  for (const l of lights.values()) n[l.light]++;
  return n;
}

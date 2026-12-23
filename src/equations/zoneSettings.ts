// How zones are proposed and what the person renamed them to, kept in this browser (not in the
// book): the options of hierarchy.ts and a name per zone. A tiny store that components read with
// useZoneSettings (components/useZoneSettings.ts).

import { DEFAULT_ZONES, type ZoneOptions } from './hierarchy';

export interface ZoneSettings {
  options: ZoneOptions;
  /** Names given by hand, by book name and zone id ("Torre|sheetId!A1:E10"). */
  names: Record<string, string>;
}

const KEY = 'cells:zonas';
const listeners = new Set<() => void>();

function read(): ZoneSettings {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<ZoneSettings> | null;
    return { options: { ...DEFAULT_ZONES, ...(v?.options ?? {}) }, names: { ...(v?.names ?? {}) } };
  } catch {
    return { options: DEFAULT_ZONES, names: {} };
  }
}

let current: ZoneSettings = typeof localStorage === 'undefined' ? { options: DEFAULT_ZONES, names: {} } : read();

export const zoneSettings = () => current;

export function subscribeZoneSettings(f: () => void): () => void {
  listeners.add(f);
  return () => listeners.delete(f);
}

function save(next: ZoneSettings) {
  current = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Private mode: the settings last until the page is closed.
  }
  listeners.forEach((f) => f());
}

export const setZoneOptions = (options: Partial<ZoneOptions>) => save({ ...current, options: { ...current.options, ...options } });

const nameKey = (book: string, zoneId: string) => `${book}|${zoneId}`;

/** The zone's name: the one given by hand, or the proposed one. */
export const zoneName = (book: string, zoneId: string, proposed: string) => current.names[nameKey(book, zoneId)] || proposed;

/** Renames a zone (an empty name goes back to the proposed one). */
export function renameZone(book: string, zoneId: string, name: string) {
  const names = { ...current.names };
  if (name.trim()) names[nameKey(book, zoneId)] = name.trim();
  else delete names[nameKey(book, zoneId)];
  save({ ...current, names });
}

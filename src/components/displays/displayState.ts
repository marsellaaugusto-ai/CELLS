import { useState } from 'react';
import { readPref, writePref } from '../../storage/prefs';

// The large panels beside the sheet (the Ecuación diagram and the Programa editor): where each
// one goes (under the sheet or at its right), folded or not, kept on screen in every mode
// (pinned) or only in its own, and in a window of its own.

export type DisplayId = 'esquema' | 'programa';
export type DisplayPlace = 'bottom' | 'right';

export interface DisplayPrefs {
  place: DisplayPlace;
  /** Only its bar shows. */
  collapsed: boolean;
  /** Stays on screen in the other modes too, beside the sheet. */
  pinned: boolean;
}

export const DISPLAYS: { id: DisplayId; title: string; mode: string }[] = [
  { id: 'esquema', title: 'Esquema', mode: 'ecuacion' },
  { id: 'programa', title: 'Programa', mode: 'programas' },
];

const DEFAULT: DisplayPrefs = { place: 'bottom', collapsed: false, pinned: false };

/** The right column's width (px): shared by the panels placed there. */
export const SIDE_W = { min: 320, normal: 620, max: 1600 };

export function useDisplays() {
  const [prefs, setPrefs] = useState<Record<DisplayId, DisplayPrefs>>(() => {
    const saved = readPref<Partial<Record<DisplayId, Partial<DisplayPrefs>>>>('cells:displays', {});
    // The program editor goes at the sheet's right, beside the Programas list of the right dock.
    return { esquema: { ...DEFAULT, ...saved.esquema }, programa: { ...DEFAULT, place: 'right', ...saved.programa } };
  });
  /** Panels in a window of their own (not saved: a window doesn't outlive the page). */
  const [away, setAway] = useState<Record<DisplayId, boolean>>({ esquema: false, programa: false });
  const [sideW, setSideWState] = useState(() => readPref<number>('cells:displaySideW', SIDE_W.normal));
  const set = (id: DisplayId, patch: Partial<DisplayPrefs>) =>
    setPrefs((all) => {
      const next = { ...all, [id]: { ...all[id], ...patch } };
      writePref('cells:displays', next);
      return next;
    });
  return {
    prefs,
    set,
    away,
    setAway: (id: DisplayId, on: boolean) => setAway((a) => ({ ...a, [id]: on })),
    sideW,
    setSideW: (w: number, save = true) => {
      setSideWState(w);
      if (save) writePref('cells:displaySideW', w);
    },
    /** On screen now: in its own mode, or pinned. */
    shown: (id: DisplayId, mode: string) => DISPLAYS.find((d) => d.id === id)!.mode === mode || prefs[id].pinned,
  };
}

export type Displays = ReturnType<typeof useDisplays>;

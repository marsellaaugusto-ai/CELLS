import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { readPref, writePref } from '../storage/prefs';

// The panels' sections fold: a click on a section's title folds it or opens it. In a panel the
// sections are kept per panel (Datos, Formato…) and remembered. With «Una sección abierta a la
// vez» (Vista → Densidad, on by default) opening one folds the others, except the pinned ones,
// so a panel reads as a list of its titles; the first time a panel opens, its first section is
// the open one. Outside a panel (a dialog, a window apart) a card is simply open.

interface Saved {
  /** Accordion: the open section (undefined: never chosen, the first one is open). */
  open?: string | null;
  pinned?: string[];
  /** Each on its own: the folded sections. */
  folded?: string[];
}

interface Fold {
  isOpen(key: string): boolean;
  toggle(key: string): void;
  pinned(key: string): boolean;
  togglePin(key: string): void;
  accordion: boolean;
  /** Called while rendering, in the panel's order, so the first section is known. */
  register(key: string): void;
}

const FoldContext = createContext<Fold | null>(null);

export function FoldScope({ scope, accordion, children }: { scope: string; accordion: boolean; children: ReactNode }) {
  const prefKey = `cells:fold:${scope}`;
  const [saved, setSaved] = useState<Saved>(() => readPref<Saved>(prefKey, {}));
  const order = useRef<string[]>([]);
  // A section opened from elsewhere (openSection) while this panel is on screen.
  useEffect(() => {
    const reload = (e: Event) => {
      if ((e as CustomEvent<string>).detail === scope) setSaved(readPref<Saved>(prefKey, {}));
    };
    window.addEventListener(OPEN_EVENT, reload);
    return () => window.removeEventListener(OPEN_EVENT, reload);
  }, [scope, prefKey]);
  const save = useCallback(
    (next: Saved) => {
      setSaved(next);
      writePref(prefKey, next);
    },
    [prefKey],
  );
  const fold = useMemo<Fold>(() => {
    const pins = new Set(saved.pinned ?? []);
    const folded = new Set(saved.folded ?? []);
    const isOpen = (key: string) => {
      if (!accordion) return !folded.has(key);
      if (pins.has(key)) return true;
      return saved.open === undefined ? order.current[0] === key : saved.open === key;
    };
    return {
      accordion,
      isOpen,
      pinned: (key) => pins.has(key),
      register: (key) => {
        if (!order.current.includes(key)) order.current.push(key);
      },
      toggle: (key) => {
        if (!accordion) {
          const next = new Set(folded);
          if (next.has(key)) next.delete(key);
          else next.add(key);
          return save({ ...saved, folded: [...next] });
        }
        if (pins.has(key)) {
          // A pinned section folds by unpinning it.
          pins.delete(key);
          return save({ ...saved, pinned: [...pins], open: saved.open === key ? null : saved.open });
        }
        save({ ...saved, open: isOpen(key) ? null : key });
      },
      togglePin: (key) => {
        const next = new Set(pins);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        save({ ...saved, pinned: [...next] });
      },
    };
  }, [saved, accordion, save]);
  return <FoldContext.Provider value={fold}>{children}</FoldContext.Provider>;
}

export const useFold = () => useContext(FoldContext);

const OPEN_EVENT = 'cells:open-section';

/**
 * Opens one section of a panel from outside it (a button elsewhere that says «edit this here»),
 * whether the panel is on screen or opens a moment later: what is saved is what the panel reads.
 */
export function openSection(scope: string, key: string) {
  const prefKey = `cells:fold:${scope}`;
  const saved = readPref<Saved>(prefKey, {});
  writePref(prefKey, { ...saved, open: key, folded: (saved.folded ?? []).filter((k) => k !== key) });
  window.dispatchEvent(new CustomEvent(OPEN_EVENT, { detail: scope }));
}

/** A section's key: its title without the cell it names («Validación de B1» → «Validación»). */
export const foldKey = (title: string) => title.replace(/\s+(?:(?:de|en|·)\s+)?(\S+!)?\$?[A-Z]{1,3}\$?\d+(:\$?[A-Z]{1,3}\$?\d+)?\b.*$/, '').trim();

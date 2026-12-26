import { createContext, useContext } from 'react';

// The document a panel is drawn in: the app's own, or that of a window apart (see PopoutWindow).
// Menus and tips that float over everything go in that document's body, and listen to its window,
// so they show and close where the panel is.

export const HostDoc = createContext<Document | null>(null);

export function useHostDoc(): Document {
  return useContext(HostDoc) ?? document;
}

/** What the app lends to its windows apart and its panels, for the keys that act on the whole book. */
export const popoutKeys: {
  undo?(): void;
  redo?(): void;
  /** A press or a key starts a new undo step, as in the app's own window. */
  step?(): void;
} = {};

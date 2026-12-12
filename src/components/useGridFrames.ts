// What the sheet frames while a tool is at work (see GridFrames.tsx): the block copied or cut,
// the brush's source, the references of the formula being written and the matches of Buscar.
import { useEffect, useMemo, useState } from 'react';
import type { Rect } from '../model/address';
import { parseKey } from '../model/address';
import type { Clip } from '../state/clipboard';
import { formulaRefs, onSheet } from './formulaRefs';
import type { GridFrame } from './GridFrames';

/** The block copied or cut in this window: framed until Esc, a cut is pasted, or the cells change. */
export function useClipMark() {
  const [mark, setMark] = useState<Pick<Clip, 'sheetId' | 'rect' | 'cut'> | null>(null);
  useEffect(() => {
    if (!mark) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !(e.target as Element | null)?.closest?.('input, textarea, select, [contenteditable]')) setMark(null);
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [mark]);
  return [mark, setMark] as const;
}

interface Inputs {
  sheetId: string;
  sheetName: string;
  clip: Pick<Clip, 'sheetId' | 'rect' | 'cut'> | null;
  painter: { sheetId: string; src: Rect } | null;
  /** The formula being written (in the cell or the formula bar), if one is. */
  formula: string | null;
  /** Where the address being pointed starts in it. */
  pointFrom: number | null;
  names?: Record<string, string>;
  find: { hits: string[]; current: number } | null;
}

export function useGridFrames({ sheetId, sheetName, clip, painter, formula, pointFrom, names, find }: Inputs): GridFrame[] {
  const refs = useMemo(() => (formula ? onSheet(formulaRefs(formula, names), sheetName, true) : []), [formula, names, sheetName]);
  return useMemo(() => {
    const out: GridFrame[] = [];
    if (find) find.hits.forEach((k, i) => {
      const p = parseKey(k);
      out.push({ rect: { r0: p.r, c0: p.c, r1: p.r, c1: p.c }, kind: i === find.current ? 'find-current' : 'find' });
    });
    if (clip && clip.sheetId === sheetId) out.push({ rect: clip.rect, kind: clip.cut ? 'cut' : 'copy' });
    if (painter && painter.sheetId === sheetId) out.push({ rect: painter.src, kind: 'paint' });
    for (const r of refs) out.push({ rect: r.rect, kind: r.from === pointFrom ? 'point' : 'ref', color: r.color });
    return out;
  }, [refs, pointFrom, clip, painter, find, sheetId]);
}
